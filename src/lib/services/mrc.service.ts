import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextPrefixedNumber } from "@/lib/server/sequences";
import type { CreateMRCInput, MRC, MRCLineItem, MRCStatus, UpdateMRCInput } from "@/types/domain/mrc";
import type { MRCListParams } from "@/lib/api/adapters/mrc-adapter";

function mapMRC(row: {
  id: string;
  mrcNumber: string;
  customerId: string;
  projectId: string | null;
  status: string;
  notes: string | null;
  issuedAt: Date | null;
  respondedAt: Date | null;
  declineReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}): MRC {
  return {
    id: row.id,
    mrcNumber: row.mrcNumber,
    customerId: row.customerId,
    ...(row.projectId ? { projectId: row.projectId } : {}),
    status: row.status as MRCStatus,
    ...(row.notes ? { notes: row.notes } : {}),
    issuedAt: row.issuedAt ? row.issuedAt.toISOString() : null,
    respondedAt: row.respondedAt ? row.respondedAt.toISOString() : null,
    declineReason: row.declineReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapMRCLine(row: {
  id: string;
  mrcId: string;
  source: string;
  grnLineItemId: string | null;
  description: string;
  uom: string;
  quantity: number;
  make: string;
  warrantyTerms: string | null;
}): MRCLineItem {
  return {
    id: row.id,
    mrcId: row.mrcId,
    source: row.source as MRCLineItem["source"],
    ...(row.grnLineItemId ? { grnLineItemId: row.grnLineItemId } : {}),
    description: row.description,
    uom: row.uom,
    quantity: row.quantity,
    make: row.make,
    ...(row.warrantyTerms ? { warrantyTerms: row.warrantyTerms } : {}),
  };
}

export async function listMRCs(
  params: MRCListParams = {},
  options: { excludeDrafts?: boolean } = {}
) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "createdAt";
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
    where.mrcNumber = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.mRC.count({ where }),
    prisma.mRC.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapMRC), total, page, pageSize };
}

export async function getMRCById(
  id: string,
  options: { excludeDrafts?: boolean } = {}
): Promise<MRC | null> {
  const row = await prisma.mRC.findUnique({ where: { id } });
  if (!row) return null;
  if (options.excludeDrafts && row.status === "draft") return null;
  return mapMRC(row);
}

export async function listMRCLineItems(mrcId: string): Promise<MRCLineItem[]> {
  const rows = await prisma.mRCLineItem.findMany({ where: { mrcId } });
  return rows.map(mapMRCLine);
}

async function resolveMRCLines(lines: CreateMRCInput["lines"]) {
  if (!lines || lines.length === 0) {
    throw new HttpServiceError("VALIDATION_ERROR", "At least one MRC line item is required.", 422);
  }

  const resolved: {
    source: string;
    grnLineItemId: string | null;
    description: string;
    uom: string;
    quantity: number;
    make: string;
    warrantyTerms: string | null;
  }[] = [];

  for (const line of lines) {
    if (line.quantity <= 0) {
      throw new HttpServiceError("VALIDATION_ERROR", "MRC line quantity must be greater than 0.", 422);
    }

    if (line.source === "grn") {
      const grnLine = await prisma.gRNLineItem.findUnique({ where: { id: line.grnLineItemId } });
      if (!grnLine) {
        throw new HttpServiceError("VALIDATION_ERROR", "Referenced GRN line item not found.", 422);
      }
      if (line.quantity > grnLine.receivedQuantity) {
        throw new HttpServiceError(
          "CONFLICT",
          `Certified quantity (${line.quantity}) cannot exceed GRN received quantity (${grnLine.receivedQuantity}).`,
          409
        );
      }
      resolved.push({
        source: "grn",
        grnLineItemId: grnLine.id,
        description: grnLine.description,
        uom: grnLine.uom,
        quantity: line.quantity,
        make: grnLine.brand ?? "Standard",
        warrantyTerms:
          line.warrantyTerms?.trim() || grnLine.warrantyCertificateNumber || null,
      });
    } else {
      resolved.push({
        source: "manual",
        grnLineItemId: null,
        description: line.description.trim(),
        uom: line.uom.trim(),
        quantity: line.quantity,
        make: line.make.trim(),
        warrantyTerms: line.warrantyTerms?.trim() || null,
      });
    }
  }

  return resolved;
}

export async function createMRC(input: CreateMRCInput): Promise<MRC> {
  const customer = await prisma.customer.findUnique({
    where: { id: input.customerId },
    select: { id: true },
  });
  if (!customer) throw new HttpServiceError("VALIDATION_ERROR", "Customer not found.", 422);

  const resolvedLines = await resolveMRCLines(input.lines);

  const created = await prisma.$transaction(async (tx) => {
    const mrcNumber = await nextPrefixedNumber("MRC", 4, tx);
    return tx.mRC.create({
      data: {
        mrcNumber,
        customerId: input.customerId,
        projectId: input.projectId || null,
        status: "draft",
        notes: input.notes?.trim() || null,
        lineItems: { create: resolvedLines },
      },
    });
  });

  return mapMRC(created);
}

export async function updateMRC(id: string, patch: UpdateMRCInput): Promise<MRC> {
  const existing = await prisma.mRC.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "MRC not found.", 404);
  if (existing.status !== "draft" && existing.status !== "declined") {
    throw new HttpServiceError("CONFLICT", "Only draft or declined MRCs can be edited.", 409);
  }

  const resolvedLines = patch.lines ? await resolveMRCLines(patch.lines) : null;
  const wasDeclined = existing.status === "declined";

  const row = await prisma.$transaction(async (tx) => {
    if (resolvedLines) {
      await tx.mRCLineItem.deleteMany({ where: { mrcId: id } });
    }
    return tx.mRC.update({
      where: { id },
      data: {
        ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
        ...(wasDeclined ? { status: "draft", declineReason: null, respondedAt: null } : {}),
        ...(resolvedLines ? { lineItems: { create: resolvedLines } } : {}),
      },
    });
  });

  return mapMRC(row);
}

export async function issueMRC(id: string): Promise<MRC> {
  const existing = await prisma.mRC.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "MRC not found.", 404);
  if (existing.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Only a draft MRC can be issued.", 409);
  }
  const row = await prisma.mRC.update({
    where: { id },
    data: { status: "issued", issuedAt: new Date(), declineReason: null },
  });
  return mapMRC(row);
}

export async function withdrawMRC(id: string): Promise<MRC> {
  const existing = await prisma.mRC.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "MRC not found.", 404);
  if (existing.status !== "issued") {
    throw new HttpServiceError("CONFLICT", "Only an issued MRC can be withdrawn.", 409);
  }
  const row = await prisma.mRC.update({
    where: { id },
    data: { status: "draft", issuedAt: null },
  });
  return mapMRC(row);
}

export async function respondToMRC(
  id: string,
  decision: "accepted" | "declined",
  declineReason?: string
): Promise<MRC> {
  const existing = await prisma.mRC.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "MRC not found.", 404);
  if (existing.status !== "issued") {
    throw new HttpServiceError("CONFLICT", "MRC is not currently awaiting acceptance.", 409);
  }
  if (decision === "declined" && !declineReason?.trim()) {
    throw new HttpServiceError("VALIDATION_ERROR", "Provide a reason when declining an MRC.", 422);
  }

  const row = await prisma.mRC.update({
    where: { id },
    data: {
      status: decision,
      respondedAt: new Date(),
      declineReason: decision === "declined" ? declineReason!.trim() : null,
    },
  });
  return mapMRC(row);
}
