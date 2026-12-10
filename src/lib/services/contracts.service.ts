import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextContractNumber } from "@/lib/server/sequences";
import type {
  Contract,
  ContractCategory,
  ContractCategoryType,
  ContractStatus,
  CreateContractInput,
  UpdateContractInput,
} from "@/types/domain/contract";
import type { ContractAuditAction, ContractAuditEntry } from "@/types/domain/contract-audit";
import type { ContractListParams } from "@/lib/api/adapters/contracts-adapter";

export interface ContractAttachmentMeta {
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  storageKey?: string;
}

function mapContract(row: {
  id: string;
  contractNumber: string;
  title: string;
  customerId: string;
  leadId: string | null;
  projectId: string | null;
  city: string;
  state: string;
  contractCategory: string;
  servicesDescription: string | null;
  packageCriteria: string | null;
  attachmentFileName: string | null;
  attachmentFileType: string | null;
  attachmentFileSizeBytes: number | null;
  contractDate: string;
  status: string;
  notes: string | null;
  sentAt: Date | null;
  respondedAt: Date | null;
  declineReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  lineItems: {
    id: string;
    category: string;
    description: string;
    uom: string;
    quantity: number;
    rate: number;
  }[];
}): Contract {
  return {
    id: row.id,
    contractNumber: row.contractNumber,
    title: row.title,
    customerId: row.customerId,
    ...(row.leadId ? { leadId: row.leadId } : {}),
    ...(row.projectId ? { projectId: row.projectId } : {}),
    city: row.city,
    state: row.state,
    contractCategory: row.contractCategory as ContractCategoryType,
    ...(row.servicesDescription ? { servicesDescription: row.servicesDescription } : {}),
    ...(row.packageCriteria ? { packageCriteria: row.packageCriteria } : {}),
    ...(row.attachmentFileName
      ? {
          attachment: {
            fileName: row.attachmentFileName,
            fileType: row.attachmentFileType ?? "application/octet-stream",
            fileSizeBytes: row.attachmentFileSizeBytes ?? 0,
          },
        }
      : {}),
    contractDate: row.contractDate,
    status: row.status as ContractStatus,
    lineItems: row.lineItems.map((li) => ({
      id: li.id,
      category: li.category as ContractCategory,
      description: li.description,
      uom: li.uom,
      quantity: li.quantity,
      rate: li.rate,
    })),
    ...(row.notes ? { notes: row.notes } : {}),
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    declineReason: row.declineReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAudit(row: {
  id: string;
  contractId: string;
  action: string;
  message: string;
  actorId: string;
  actorName: string;
  createdAt: Date;
}): ContractAuditEntry {
  return {
    id: row.id,
    contractId: row.contractId,
    action: row.action as ContractAuditAction,
    message: row.message,
    actorId: row.actorId,
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listContracts(
  params: ContractListParams = {},
  options: { excludeDrafts?: boolean } = {}
) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "updatedAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.customerId) where.customerId = params.customerId;
  if (params.projectId) where.projectId = params.projectId;
  if (params.status) {
    where.status = options.excludeDrafts && params.status === "draft" ? "__none__" : params.status;
  } else if (options.excludeDrafts) {
    where.status = { not: "draft" };
  }
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { contractNumber: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
      { state: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.contract.count({ where }),
    prisma.contract.findMany({
      where,
      include: { lineItems: true },
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(mapContract),
    total,
    page,
    pageSize,
  };
}

export async function getContractById(
  id: string,
  options: { excludeDrafts?: boolean } = {}
): Promise<Contract | null> {
  const row = await prisma.contract.findUnique({
    where: { id },
    include: { lineItems: true },
  });
  if (!row) return null;
  if (options.excludeDrafts && row.status === "draft") return null;
  return mapContract(row);
}

export async function createContract(
  input: CreateContractInput,
  attachment: ContractAttachmentMeta | null,
  actor: { id: string; name: string }
): Promise<Contract> {
  if (!input.lineItems || input.lineItems.length === 0) {
    throw new HttpServiceError("VALIDATION_ERROR", "At least one contract line item is required.", 422);
  }

  const customer = await prisma.customer.findUnique({
    where: { id: input.customerId },
    select: { id: true },
  });
  if (!customer) throw new HttpServiceError("VALIDATION_ERROR", "Customer not found.", 422);

  const created = await prisma.$transaction(async (tx) => {
    const contractNumber = await nextContractNumber(input.state, input.city, tx);
    const row = await tx.contract.create({
      data: {
        contractNumber,
        title: input.title.trim(),
        customerId: input.customerId,
        leadId: input.leadId || null,
        projectId: input.projectId || null,
        city: input.city.trim(),
        state: input.state.trim(),
        contractCategory: input.contractCategory,
        servicesDescription: input.servicesDescription?.trim() || null,
        packageCriteria: input.packageCriteria?.trim() || null,
        attachmentFileName: attachment?.fileName ?? null,
        attachmentFileType: attachment?.fileType ?? null,
        attachmentFileSizeBytes: attachment?.fileSizeBytes ?? null,
        attachmentStorageKey: attachment?.storageKey ?? null,
        contractDate: input.contractDate,
        status: "draft",
        notes: input.notes?.trim() || null,
        lineItems: {
          create: input.lineItems.map((li) => ({
            category: li.category,
            description: li.description.trim(),
            uom: li.uom.trim(),
            quantity: li.quantity,
            rate: li.rate,
          })),
        },
      },
      include: { lineItems: true },
    });

    await tx.contractAuditEntry.create({
      data: {
        contractId: row.id,
        action: "created",
        message: `Contract ${row.contractNumber} created as draft.`,
        actorId: actor.id,
        actorName: actor.name,
      },
    });

    return row;
  });

  return mapContract(created);
}

export async function updateContract(
  id: string,
  patch: UpdateContractInput,
  attachment: ContractAttachmentMeta | null | undefined,
  actor: { id: string; name: string }
): Promise<Contract> {
  const existing = await prisma.contract.findUnique({
    where: { id },
    include: { lineItems: true },
  });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Contract not found.", 404);
  if (existing.status !== "draft" && existing.status !== "declined") {
    throw new HttpServiceError(
      "CONFLICT",
      "Only draft or declined contracts can be edited.",
      409
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (patch.lineItems) {
      await tx.contractLineItem.deleteMany({ where: { contractId: id } });
    }

    const attachmentUpdate =
      attachment === undefined
        ? {}
        : attachment === null
          ? {
              attachmentFileName: null,
              attachmentFileType: null,
              attachmentFileSizeBytes: null,
              attachmentStorageKey: null,
            }
          : {
              attachmentFileName: attachment.fileName,
              attachmentFileType: attachment.fileType,
              attachmentFileSizeBytes: attachment.fileSizeBytes,
              attachmentStorageKey: attachment.storageKey ?? null,
            };

    const row = await tx.contract.update({
      where: { id },
      data: {
        ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
        ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
        ...(patch.state !== undefined ? { state: patch.state.trim() } : {}),
        ...(patch.contractCategory !== undefined ? { contractCategory: patch.contractCategory } : {}),
        ...(patch.servicesDescription !== undefined
          ? { servicesDescription: patch.servicesDescription?.trim() || null }
          : {}),
        ...(patch.packageCriteria !== undefined
          ? { packageCriteria: patch.packageCriteria?.trim() || null }
          : {}),
        ...(patch.contractDate !== undefined ? { contractDate: patch.contractDate } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
        ...(existing.status === "declined" ? { status: "draft", declineReason: null } : {}),
        ...attachmentUpdate,
        ...(patch.lineItems
          ? {
              lineItems: {
                create: patch.lineItems.map((li) => ({
                  category: li.category,
                  description: li.description.trim(),
                  uom: li.uom.trim(),
                  quantity: li.quantity,
                  rate: li.rate,
                })),
              },
            }
          : {}),
      },
      include: { lineItems: true },
    });

    await tx.contractAuditEntry.create({
      data: {
        contractId: id,
        action: "updated",
        message: "Contract details updated.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });

    return row;
  });

  return mapContract(updated);
}

export async function sendContractForAcceptance(
  id: string,
  actor: { id: string; name: string }
): Promise<Contract> {
  const existing = await prisma.contract.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Contract not found.", 404);
  if (existing.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Only draft contracts can be sent for acceptance.", 409);
  }

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.contract.update({
      where: { id },
      data: { status: "sent_for_acceptance", sentAt: new Date(), declineReason: null },
      include: { lineItems: true },
    });
    await tx.contractAuditEntry.create({
      data: {
        contractId: id,
        action: "sent_for_acceptance",
        message: "Sent to customer for review and acceptance.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return updated;
  });

  return mapContract(row);
}

export async function withdrawContract(
  id: string,
  actor: { id: string; name: string }
): Promise<Contract> {
  const existing = await prisma.contract.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Contract not found.", 404);
  if (existing.status !== "sent_for_acceptance") {
    throw new HttpServiceError("CONFLICT", "Only sent contracts can be withdrawn to draft.", 409);
  }

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.contract.update({
      where: { id },
      data: { status: "draft", sentAt: null },
      include: { lineItems: true },
    });
    await tx.contractAuditEntry.create({
      data: {
        contractId: id,
        action: "withdrawn",
        message: "Withdrawn back to draft for revision.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return updated;
  });

  return mapContract(row);
}

export async function respondToContract(
  id: string,
  decision: "accepted" | "declined",
  declineReason: string | undefined,
  actor: { id: string; name: string }
): Promise<Contract> {
  const existing = await prisma.contract.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Contract not found.", 404);
  if (existing.status !== "sent_for_acceptance") {
    throw new HttpServiceError(
      "CONFLICT",
      "Contract is not currently awaiting acceptance.",
      409
    );
  }
  if (decision === "declined" && !declineReason?.trim()) {
    throw new HttpServiceError("VALIDATION_ERROR", "Provide a reason when declining a contract.", 422);
  }

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.contract.update({
      where: { id },
      data: {
        status: decision,
        respondedAt: new Date(),
        declineReason: decision === "declined" ? declineReason!.trim() : null,
      },
      include: { lineItems: true },
    });
    await tx.contractAuditEntry.create({
      data: {
        contractId: id,
        action: decision,
        message:
          decision === "accepted"
            ? "Contract accepted by customer."
            : `Contract declined: ${declineReason!.trim()}`,
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return updated;
  });

  return mapContract(row);
}

export async function listContractAudit(contractId: string): Promise<ContractAuditEntry[]> {
  const rows = await prisma.contractAuditEntry.findMany({
    where: { contractId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapAudit);
}
