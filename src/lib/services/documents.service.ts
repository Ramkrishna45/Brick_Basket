import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type {
  CreateDocumentInput,
  Document,
  DocumentCategory,
  DocumentVersion,
  UpdateDocumentInput,
  UploadNewVersionInput,
} from "@/types/domain/document";
import type { DocumentListParams } from "@/lib/api/adapters/documents-adapter";

const WARRANTY_CATEGORIES: DocumentCategory[] = [
  "warranty_tax_invoice",
  "warranted_goods_certificate",
];

function mapDocument(row: {
  id: string;
  title: string;
  category: string;
  contractId: string;
  projectId: string | null;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  version: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: Date;
  updatedAt: Date;
  visibleToCustomer: boolean;
  warrantyItem: string | null;
  warrantyExpiresAt: string | null;
}): Document {
  return {
    id: row.id,
    title: row.title,
    category: row.category as DocumentCategory,
    contractId: row.contractId,
    ...(row.projectId ? { projectId: row.projectId } : {}),
    fileName: row.fileName,
    fileType: row.fileType,
    fileSizeBytes: row.fileSizeBytes,
    version: row.version,
    uploadedBy: row.uploadedBy,
    uploadedByName: row.uploadedByName,
    uploadedAt: row.uploadedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    visibleToCustomer: row.visibleToCustomer,
    ...(row.warrantyItem ? { warrantyItem: row.warrantyItem } : {}),
    ...(row.warrantyExpiresAt ? { warrantyExpiresAt: row.warrantyExpiresAt } : {}),
  };
}

function mapVersion(row: {
  id: string;
  documentId: string;
  version: number;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: Date;
  note: string | null;
}): DocumentVersion {
  return {
    id: row.id,
    documentId: row.documentId,
    version: row.version,
    fileName: row.fileName,
    fileType: row.fileType,
    fileSizeBytes: row.fileSizeBytes,
    uploadedBy: row.uploadedBy,
    uploadedByName: row.uploadedByName,
    uploadedAt: row.uploadedAt.toISOString(),
    ...(row.note ? { note: row.note } : {}),
  };
}

export async function listDocuments(
  params: DocumentListParams = {},
  scopedCustomerId?: string
) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "uploadedAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.contractId) where.contractId = params.contractId;
  if (params.projectId) where.projectId = params.projectId;
  if (params.category) where.category = params.category;
  if (params.warrantyOnly) where.category = { in: WARRANTY_CATEGORIES };

  const contractWhere: Record<string, unknown> = {};
  if (params.city) contractWhere.city = { equals: params.city, mode: "insensitive" };
  if (params.contractCategory) contractWhere.contractCategory = params.contractCategory;
  if (scopedCustomerId) {
    contractWhere.customerId = scopedCustomerId;
    where.visibleToCustomer = true;
  } else if (params.visibleToCustomer !== undefined) {
    where.visibleToCustomer = params.visibleToCustomer;
  }
  if (Object.keys(contractWhere).length > 0) {
    where.contract = contractWhere;
  }

  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { fileName: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.document.count({ where }),
    prisma.document.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(mapDocument),
    total,
    page,
    pageSize,
  };
}

export async function getDocumentById(id: string) {
  return prisma.document.findUnique({
    where: { id },
    include: { contract: { select: { customerId: true } } },
  });
}

export async function createDocument(
  input: CreateDocumentInput & { storageKey?: string },
  actor: { id: string; name: string }
): Promise<Document> {
  const contract = await prisma.contract.findUnique({
    where: { id: input.contractId },
    select: { id: true, projectId: true },
  });
  if (!contract) throw new HttpServiceError("VALIDATION_ERROR", "Contract not found.", 422);

  const created = await prisma.$transaction(async (tx) => {
    const doc = await tx.document.create({
      data: {
        title: input.title.trim(),
        category: input.category,
        contractId: input.contractId,
        projectId: input.projectId ?? contract.projectId ?? null,
        fileName: input.fileName,
        fileType: input.fileType,
        fileSizeBytes: input.fileSizeBytes,
        storageKey: input.storageKey ?? null,
        version: 1,
        uploadedBy: actor.id,
        uploadedByName: actor.name,
        visibleToCustomer: input.visibleToCustomer,
        warrantyItem: input.warrantyItem?.trim() || null,
        warrantyExpiresAt: input.warrantyExpiresAt?.trim() || null,
      },
    });

    await tx.documentVersion.create({
      data: {
        documentId: doc.id,
        version: 1,
        fileName: input.fileName,
        fileType: input.fileType,
        fileSizeBytes: input.fileSizeBytes,
        storageKey: input.storageKey ?? null,
        uploadedBy: actor.id,
        uploadedByName: actor.name,
        note: "Initial upload",
      },
    });

    return doc;
  });

  return mapDocument(created);
}

export async function updateDocument(
  id: string,
  patch: UpdateDocumentInput
): Promise<Document> {
  const existing = await prisma.document.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Document not found.", 404);

  const row = await prisma.document.update({
    where: { id },
    data: {
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.visibleToCustomer !== undefined
        ? { visibleToCustomer: patch.visibleToCustomer }
        : {}),
      ...(patch.warrantyItem !== undefined
        ? { warrantyItem: patch.warrantyItem?.trim() || null }
        : {}),
      ...(patch.warrantyExpiresAt !== undefined
        ? { warrantyExpiresAt: patch.warrantyExpiresAt?.trim() || null }
        : {}),
    },
  });
  return mapDocument(row);
}

export async function uploadDocumentVersion(
  id: string,
  input: UploadNewVersionInput & { storageKey?: string },
  actor: { id: string; name: string }
): Promise<Document> {
  const existing = await prisma.document.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Document not found.", 404);

  const updated = await prisma.$transaction(async (tx) => {
    const nextVer = existing.version + 1;
    await tx.documentVersion.create({
      data: {
        documentId: id,
        version: nextVer,
        fileName: input.fileName,
        fileType: input.fileType,
        fileSizeBytes: input.fileSizeBytes,
        storageKey: input.storageKey ?? null,
        uploadedBy: actor.id,
        uploadedByName: actor.name,
        note: input.note?.trim() || null,
      },
    });

    return tx.document.update({
      where: { id },
      data: {
        version: nextVer,
        fileName: input.fileName,
        fileType: input.fileType,
        fileSizeBytes: input.fileSizeBytes,
        storageKey: input.storageKey ?? existing.storageKey,
      },
    });
  });

  return mapDocument(updated);
}

export async function listDocumentVersions(documentId: string): Promise<DocumentVersion[]> {
  const rows = await prisma.documentVersion.findMany({
    where: { documentId },
    orderBy: { version: "desc" },
  });
  return rows.map(mapVersion);
}

export { mapDocument };
