import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextPrefixedNumber } from "@/lib/server/sequences";
import type {
  CreateRFQInput,
  RFQ,
  RFQLine,
  RFQStatus,
  RFQVendorQuote,
  UpdateRFQInput,
} from "@/types/domain/rfq";
import type { RFQListParams } from "@/lib/api/adapters/rfq-adapter";

function mapRFQ(row: {
  id: string;
  rfqNumber: string;
  requisitionId: string;
  projectId: string;
  status: string;
  taxPercent: number;
  preparedBy: string;
  preparedByName: string;
  finalizedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): RFQ {
  return {
    id: row.id,
    rfqNumber: row.rfqNumber,
    requisitionId: row.requisitionId,
    projectId: row.projectId,
    status: row.status as RFQStatus,
    taxPercent: row.taxPercent,
    preparedBy: row.preparedBy,
    preparedByName: row.preparedByName,
    finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapRFQLine(row: {
  id: string;
  rfqId: string;
  materialRequirementId: string;
  description: string;
  uom: string;
  quantity: number;
  aceItemId: string | null;
  aceRate: number | null;
  selectedVendorId: string | null;
}): RFQLine {
  return {
    id: row.id,
    rfqId: row.rfqId,
    materialRequirementId: row.materialRequirementId,
    description: row.description,
    uom: row.uom,
    quantity: row.quantity,
    ...(row.aceItemId ? { aceItemId: row.aceItemId } : {}),
    aceRate: row.aceRate,
    selectedVendorId: row.selectedVendorId,
  };
}

function mapQuote(row: {
  id: string;
  rfqLineId: string;
  vendorId: string;
  rate: number;
  freight: number | null;
  loadingCharges: number | null;
  otherCharges: number | null;
  quotedAt: Date;
  attachmentFileName: string | null;
  attachmentFileType: string | null;
  attachmentFileSizeBytes: number | null;
}): RFQVendorQuote {
  return {
    id: row.id,
    rfqLineId: row.rfqLineId,
    vendorId: row.vendorId,
    rate: row.rate,
    ...(row.freight !== null ? { freight: row.freight } : {}),
    ...(row.loadingCharges !== null ? { loadingCharges: row.loadingCharges } : {}),
    ...(row.otherCharges !== null ? { otherCharges: row.otherCharges } : {}),
    quotedAt: row.quotedAt.toISOString(),
    ...(row.attachmentFileName ? { attachmentFileName: row.attachmentFileName } : {}),
    ...(row.attachmentFileType ? { attachmentFileType: row.attachmentFileType } : {}),
    ...(row.attachmentFileSizeBytes !== null ? { attachmentFileSizeBytes: row.attachmentFileSizeBytes } : {}),
  };
}

export async function listRFQs(params: RFQListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "createdAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.status) where.status = params.status;
  if (params.requisitionId) where.requisitionId = params.requisitionId;
  if (params.search) {
    where.rfqNumber = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.rFQ.count({ where }),
    prisma.rFQ.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapRFQ), total, page, pageSize };
}

export async function getRFQById(id: string): Promise<RFQ | null> {
  const row = await prisma.rFQ.findUnique({ where: { id } });
  return row ? mapRFQ(row) : null;
}

export async function listRFQLines(rfqId: string): Promise<RFQLine[]> {
  const rows = await prisma.rFQLine.findMany({ where: { rfqId } });
  return rows.map(mapRFQLine);
}

export async function listRFQVendorQuotes(rfqId: string): Promise<RFQVendorQuote[]> {
  const rows = await prisma.rFQVendorQuote.findMany({
    where: { rfqLine: { rfqId } },
    orderBy: { quotedAt: "desc" },
  });
  return rows.map(mapQuote);
}

export async function createRFQ(
  input: CreateRFQInput,
  actor: { id: string; name: string }
): Promise<RFQ> {
  const req = await prisma.purchaseRequisition.findUnique({
    where: { id: input.requisitionId },
    include: { lines: { include: { aceItem: true } }, rfq: { select: { id: true } } },
  });
  if (!req) throw new HttpServiceError("NOT_FOUND", "Requisition not found.", 404);
  if (req.status !== "approved") {
    throw new HttpServiceError("CONFLICT", "Only an approved requisition can generate an RFQ.", 409);
  }
  if (req.rfq) {
    throw new HttpServiceError("CONFLICT", "An RFQ already exists for this requisition.", 409);
  }

  const created = await prisma.$transaction(async (tx) => {
    const rfqNumber = await nextPrefixedNumber("RFQ", 4, tx);
    return tx.rFQ.create({
      data: {
        rfqNumber,
        requisitionId: req.id,
        projectId: req.projectId,
        status: "draft",
        taxPercent: input.taxPercent ?? 18,
        preparedBy: actor.id,
        preparedByName: actor.name,
        lines: {
          create: req.lines.map((l) => ({
            materialRequirementId: l.id,
            description: l.description,
            uom: l.uom,
            quantity: l.quantity,
            aceItemId: l.aceItemId,
            aceRate: l.aceItem?.rate ?? null,
            selectedVendorId: null,
          })),
        },
      },
    });
  });

  return mapRFQ(created);
}

export async function updateRFQ(id: string, patch: UpdateRFQInput): Promise<RFQ> {
  const existing = await prisma.rFQ.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "RFQ not found.", 404);
  if (existing.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Finalized RFQs cannot be edited.", 409);
  }

  const row = await prisma.rFQ.update({
    where: { id },
    data: {
      ...(patch.taxPercent !== undefined ? { taxPercent: patch.taxPercent } : {}),
    },
  });
  return mapRFQ(row);
}

export async function setRFQVendorQuote(
  rfqId: string,
  lineId: string,
  vendorId: string,
  payload: {
    rate: number;
    freight?: number;
    loadingCharges?: number;
    otherCharges?: number;
    attachmentFileName?: string;
    attachmentFileType?: string;
    attachmentFileSizeBytes?: number;
    attachmentStorageKey?: string;
  }
): Promise<RFQVendorQuote> {
  const rfq = await prisma.rFQ.findUnique({ where: { id: rfqId } });
  if (!rfq) throw new HttpServiceError("NOT_FOUND", "RFQ not found.", 404);
  if (rfq.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Cannot modify quotes on a finalized RFQ.", 409);
  }

  const line = await prisma.rFQLine.findFirst({ where: { id: lineId, rfqId } });
  if (!line) throw new HttpServiceError("NOT_FOUND", "RFQ line not found.", 404);

  const existingQuote = await prisma.rFQVendorQuote.findUnique({
    where: { rfqLineId_vendorId: { rfqLineId: lineId, vendorId } },
  });

  if (!existingQuote) {
    const quoteCount = await prisma.rFQVendorQuote.count({ where: { rfqLineId: lineId } });
    if (quoteCount >= 3) {
      throw new HttpServiceError("CONFLICT", "Maximum 3 vendor quotes allowed per RFQ line.", 409);
    }
  }

  const row = await prisma.rFQVendorQuote.upsert({
    where: { rfqLineId_vendorId: { rfqLineId: lineId, vendorId } },
    update: {
      rate: payload.rate,
      freight: payload.freight ?? null,
      loadingCharges: payload.loadingCharges ?? null,
      otherCharges: payload.otherCharges ?? null,
      quotedAt: new Date(),
      ...(payload.attachmentFileName !== undefined
        ? {
            attachmentFileName: payload.attachmentFileName,
            attachmentFileType: payload.attachmentFileType ?? null,
            attachmentFileSizeBytes: payload.attachmentFileSizeBytes ?? null,
            attachmentStorageKey: payload.attachmentStorageKey ?? null,
          }
        : {}),
    },
    create: {
      rfqLineId: lineId,
      vendorId,
      rate: payload.rate,
      freight: payload.freight ?? null,
      loadingCharges: payload.loadingCharges ?? null,
      otherCharges: payload.otherCharges ?? null,
      attachmentFileName: payload.attachmentFileName ?? null,
      attachmentFileType: payload.attachmentFileType ?? null,
      attachmentFileSizeBytes: payload.attachmentFileSizeBytes ?? null,
      attachmentStorageKey: payload.attachmentStorageKey ?? null,
    },
  });

  return mapQuote(row);
}

export async function removeRFQVendorQuote(rfqId: string, lineId: string, vendorId: string) {
  const rfq = await prisma.rFQ.findUnique({ where: { id: rfqId } });
  if (!rfq) throw new HttpServiceError("NOT_FOUND", "RFQ not found.", 404);
  if (rfq.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Cannot modify quotes on a finalized RFQ.", 409);
  }

  await prisma.$transaction(async (tx) => {
    await tx.rFQVendorQuote.deleteMany({
      where: { rfqLineId: lineId, vendorId },
    });
    await tx.rFQLine.updateMany({
      where: { id: lineId, rfqId, selectedVendorId: vendorId },
      data: { selectedVendorId: null },
    });
  });
}

export async function selectRFQVendor(
  rfqId: string,
  lineId: string,
  vendorId: string | null
): Promise<RFQLine> {
  const rfq = await prisma.rFQ.findUnique({ where: { id: rfqId } });
  if (!rfq) throw new HttpServiceError("NOT_FOUND", "RFQ not found.", 404);
  if (rfq.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Cannot change vendor selection on a finalized RFQ.", 409);
  }

  const line = await prisma.rFQLine.findFirst({ where: { id: lineId, rfqId } });
  if (!line) throw new HttpServiceError("NOT_FOUND", "RFQ line not found.", 404);

  if (vendorId !== null) {
    const quote = await prisma.rFQVendorQuote.findUnique({
      where: { rfqLineId_vendorId: { rfqLineId: lineId, vendorId } },
    });
    if (!quote) {
      throw new HttpServiceError("VALIDATION_ERROR", "Vendor has not quoted for this line.", 422);
    }
  }

  const updated = await prisma.rFQLine.update({
    where: { id: lineId },
    data: { selectedVendorId: vendorId },
  });
  return mapRFQLine(updated);
}

export async function finalizeRFQ(id: string): Promise<RFQ> {
  const existing = await prisma.rFQ.findUnique({
    where: { id },
    include: { lines: true },
  });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "RFQ not found.", 404);
  if (existing.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "RFQ is already finalized.", 409);
  }
  const missingSelection = existing.lines.some((l) => !l.selectedVendorId);
  if (missingSelection) {
    throw new HttpServiceError(
      "CONFLICT",
      "Every RFQ line must have a selected vendor before finalizing.",
      409
    );
  }

  const row = await prisma.rFQ.update({
    where: { id },
    data: { status: "finalized", finalizedAt: new Date() },
  });
  return mapRFQ(row);
}
