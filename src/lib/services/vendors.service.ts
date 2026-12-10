import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextVendorCode } from "@/lib/server/sequences";
import { computeAverageRating } from "@/components/vendors/vendor-rating";
import type {
  CreateVendorAssessmentInput,
  CreateVendorDocumentInput,
  CreateVendorInput,
  CreateVendorPastWorkInput,
  UpdateVendorInput,
  Vendor,
  VendorAssessment,
  VendorCodeSeriesCategory,
  VendorDocument,
  VendorDocumentType,
  VendorGSTCategory,
  VendorNature,
  VendorPastWorkEntry,
  VendorPastWorkStatus,
} from "@/types/domain/vendor";
import type { VendorListItem, VendorListParams } from "@/lib/api/adapters/vendors-adapter";

function mapVendor(row: {
  id: string;
  vendorCode: string;
  tradeName: string;
  gstCategory: string;
  gstin: string | null;
  panNumber: string | null;
  address: string;
  msmeUdyamNumber: string | null;
  contactPerson: string;
  contactPersonDesignation: string;
  email: string;
  contactNumber: string;
  nature: string;
  codeSeriesCategory: string;
  turnover: number;
  createdAt: Date;
  updatedAt: Date;
}): Vendor {
  return {
    id: row.id,
    vendorCode: row.vendorCode,
    tradeName: row.tradeName,
    gstCategory: row.gstCategory as VendorGSTCategory,
    ...(row.gstin ? { gstin: row.gstin } : {}),
    ...(row.panNumber ? { panNumber: row.panNumber } : {}),
    address: row.address,
    ...(row.msmeUdyamNumber ? { msmeUdyamNumber: row.msmeUdyamNumber } : {}),
    contactPerson: row.contactPerson,
    contactPersonDesignation: row.contactPersonDesignation,
    email: row.email,
    contactNumber: row.contactNumber,
    nature: row.nature as VendorNature,
    codeSeriesCategory: row.codeSeriesCategory as VendorCodeSeriesCategory,
    turnover: row.turnover,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapAssessment(row: {
  id: string;
  vendorId: string;
  quality: number;
  timelineAdherence: number;
  futureBusinessProbability: number;
  presentCapacity: number;
  notes: string | null;
  assessedBy: string;
  assessedByName: string;
  assessedAt: Date;
}): VendorAssessment {
  return {
    id: row.id,
    vendorId: row.vendorId,
    quality: row.quality,
    timelineAdherence: row.timelineAdherence,
    futureBusinessProbability: row.futureBusinessProbability,
    presentCapacity: row.presentCapacity,
    ...(row.notes ? { notes: row.notes } : {}),
    assessedBy: row.assessedBy,
    assessedByName: row.assessedByName,
    assessedAt: row.assessedAt.toISOString(),
  };
}

function mapPastWork(row: {
  id: string;
  vendorId: string;
  projectId: string | null;
  description: string;
  value: number;
  status: string;
  completedAt: string | null;
  createdAt: Date;
}): VendorPastWorkEntry {
  return {
    id: row.id,
    vendorId: row.vendorId,
    ...(row.projectId ? { projectId: row.projectId } : {}),
    description: row.description,
    value: row.value,
    status: row.status as VendorPastWorkStatus,
    ...(row.completedAt ? { completedAt: row.completedAt } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

function mapVendorDoc(row: {
  id: string;
  vendorId: string;
  documentType: string;
  label: string | null;
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  uploadedBy: string;
  uploadedByName: string;
  uploadedAt: Date;
}): VendorDocument {
  return {
    id: row.id,
    vendorId: row.vendorId,
    documentType: row.documentType as VendorDocumentType,
    ...(row.label ? { label: row.label } : {}),
    fileName: row.fileName,
    fileType: row.fileType,
    fileSizeBytes: row.fileSizeBytes,
    uploadedBy: row.uploadedBy,
    uploadedByName: row.uploadedByName,
    uploadedAt: row.uploadedAt.toISOString(),
  };
}

export async function listVendors(params: VendorListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "tradeName";
  const sortDir = params.sortDir === "desc" ? "desc" : "asc";

  const where: Record<string, unknown> = {};
  if (params.nature) where.nature = params.nature;
  if (params.codeSeriesCategory) where.codeSeriesCategory = params.codeSeriesCategory;
  if (params.gstCategory) where.gstCategory = params.gstCategory;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { tradeName: { contains: q, mode: "insensitive" } },
      { vendorCode: { contains: q, mode: "insensitive" } },
      { contactPerson: { contains: q, mode: "insensitive" } },
    ];
  }

  const rows = await prisma.vendor.findMany({
    where,
    include: { assessments: true },
    orderBy: sortBy === "averageRating" ? { tradeName: "asc" } : { [sortBy]: sortDir },
  });

  const enriched: VendorListItem[] = rows.map((row) => {
    const assessments = row.assessments.map(mapAssessment);
    return {
      ...mapVendor(row),
      averageRating: computeAverageRating(assessments),
      assessmentCount: assessments.length,
    };
  });

  if (sortBy === "averageRating") {
    enriched.sort((a, b) => {
      const av = a.averageRating ?? -1;
      const bv = b.averageRating ?? -1;
      return sortDir === "asc" ? av - bv : bv - av;
    });
  }

  const total = enriched.length;
  const start = (page - 1) * pageSize;
  return {
    items: enriched.slice(start, start + pageSize),
    total,
    page,
    pageSize,
  };
}

export async function getVendorById(id: string): Promise<Vendor | null> {
  const row = await prisma.vendor.findUnique({ where: { id } });
  return row ? mapVendor(row) : null;
}

export async function createVendor(input: CreateVendorInput): Promise<Vendor> {
  const created = await prisma.$transaction(async (tx) => {
    const vendorCode = await nextVendorCode(input.codeSeriesCategory, tx);
    return tx.vendor.create({
      data: {
        vendorCode,
        tradeName: input.tradeName.trim(),
        gstCategory: input.gstCategory,
        gstin: input.gstin?.trim() || null,
        panNumber: input.panNumber?.trim() || null,
        address: input.address.trim(),
        msmeUdyamNumber: input.msmeUdyamNumber?.trim() || null,
        contactPerson: input.contactPerson.trim(),
        contactPersonDesignation: input.contactPersonDesignation.trim(),
        email: input.email.trim(),
        contactNumber: input.contactNumber.trim(),
        nature: input.nature,
        codeSeriesCategory: input.codeSeriesCategory,
        turnover: input.turnover,
      },
    });
  });

  return mapVendor(created);
}

export async function updateVendor(id: string, patch: UpdateVendorInput): Promise<Vendor> {
  const existing = await prisma.vendor.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Vendor not found.", 404);

  const row = await prisma.vendor.update({
    where: { id },
    data: {
      ...(patch.tradeName !== undefined ? { tradeName: patch.tradeName.trim() } : {}),
      ...(patch.gstCategory !== undefined ? { gstCategory: patch.gstCategory } : {}),
      ...(patch.gstin !== undefined ? { gstin: patch.gstin?.trim() || null } : {}),
      ...(patch.panNumber !== undefined ? { panNumber: patch.panNumber?.trim() || null } : {}),
      ...(patch.address !== undefined ? { address: patch.address.trim() } : {}),
      ...(patch.msmeUdyamNumber !== undefined
        ? { msmeUdyamNumber: patch.msmeUdyamNumber?.trim() || null }
        : {}),
      ...(patch.contactPerson !== undefined ? { contactPerson: patch.contactPerson.trim() } : {}),
      ...(patch.contactPersonDesignation !== undefined
        ? { contactPersonDesignation: patch.contactPersonDesignation.trim() }
        : {}),
      ...(patch.email !== undefined ? { email: patch.email.trim() } : {}),
      ...(patch.contactNumber !== undefined ? { contactNumber: patch.contactNumber.trim() } : {}),
      ...(patch.nature !== undefined ? { nature: patch.nature } : {}),
      ...(patch.turnover !== undefined ? { turnover: patch.turnover } : {}),
    },
  });
  return mapVendor(row);
}

export async function listVendorAssessments(vendorId: string): Promise<VendorAssessment[]> {
  const rows = await prisma.vendorAssessment.findMany({
    where: { vendorId },
    orderBy: { assessedAt: "desc" },
  });
  return rows.map(mapAssessment);
}

export async function addVendorAssessment(
  vendorId: string,
  input: CreateVendorAssessmentInput,
  actor: { id: string; name: string }
): Promise<VendorAssessment> {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
  if (!vendor) throw new HttpServiceError("NOT_FOUND", "Vendor not found.", 404);

  const row = await prisma.vendorAssessment.create({
    data: {
      vendorId,
      quality: input.quality,
      timelineAdherence: input.timelineAdherence,
      futureBusinessProbability: input.futureBusinessProbability,
      presentCapacity: input.presentCapacity,
      notes: input.notes?.trim() || null,
      assessedBy: actor.id,
      assessedByName: actor.name,
    },
  });
  return mapAssessment(row);
}

export async function listVendorPastWork(vendorId: string): Promise<VendorPastWorkEntry[]> {
  const rows = await prisma.vendorPastWorkEntry.findMany({
    where: { vendorId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapPastWork);
}

export async function addVendorPastWork(
  vendorId: string,
  input: CreateVendorPastWorkInput
): Promise<VendorPastWorkEntry> {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
  if (!vendor) throw new HttpServiceError("NOT_FOUND", "Vendor not found.", 404);

  const row = await prisma.vendorPastWorkEntry.create({
    data: {
      vendorId,
      projectId: input.projectId || null,
      description: input.description.trim(),
      value: input.value,
      status: input.status,
      completedAt: input.status === "completed" ? input.completedAt || null : null,
    },
  });
  return mapPastWork(row);
}

export async function listVendorDocuments(vendorId: string): Promise<VendorDocument[]> {
  const rows = await prisma.vendorDocument.findMany({
    where: { vendorId },
    orderBy: { uploadedAt: "desc" },
  });
  return rows.map(mapVendorDoc);
}

export async function addVendorDocument(
  vendorId: string,
  input: CreateVendorDocumentInput & { storageKey?: string },
  actor: { id: string; name: string }
): Promise<VendorDocument> {
  const vendor = await prisma.vendor.findUnique({ where: { id: vendorId }, select: { id: true } });
  if (!vendor) throw new HttpServiceError("NOT_FOUND", "Vendor not found.", 404);

  const row = await prisma.vendorDocument.create({
    data: {
      vendorId,
      documentType: input.documentType,
      label: input.label?.trim() || null,
      fileName: input.fileName,
      fileType: input.fileType,
      fileSizeBytes: input.fileSizeBytes,
      storageKey: input.storageKey ?? null,
      uploadedBy: actor.id,
      uploadedByName: actor.name,
    },
  });
  return mapVendorDoc(row);
}
