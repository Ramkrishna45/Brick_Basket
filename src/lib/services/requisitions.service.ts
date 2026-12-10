import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextPrefixedNumber } from "@/lib/server/sequences";
import type {
  CreatePurchaseRequisitionInput,
  MaterialRequirement,
  PurchaseRequisition,
  PurchaseRequisitionStatus,
  UpdatePurchaseRequisitionInput,
} from "@/types/domain/requisition";
import type { RequisitionAuditAction, RequisitionAuditEntry } from "@/types/domain/requisition-audit";
import type { RequisitionListParams } from "@/lib/api/adapters/requisitions-adapter";

function mapRequisition(row: {
  id: string;
  requisitionNumber: string;
  projectId: string;
  requestedBy: string;
  requestedByName: string;
  status: string;
  notes: string | null;
  submittedAt: Date | null;
  decidedAt: Date | null;
  rejectReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}): PurchaseRequisition {
  return {
    id: row.id,
    requisitionNumber: row.requisitionNumber,
    projectId: row.projectId,
    requestedBy: row.requestedBy,
    requestedByName: row.requestedByName,
    status: row.status as PurchaseRequisitionStatus,
    ...(row.notes ? { notes: row.notes } : {}),
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    rejectReason: row.rejectReason,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapLine(row: {
  id: string;
  requisitionId: string;
  source: string;
  aceItemId: string | null;
  description: string;
  uom: string;
  quantity: number;
  brand: string | null;
}): MaterialRequirement {
  return {
    id: row.id,
    requisitionId: row.requisitionId,
    source: row.source as MaterialRequirement["source"],
    ...(row.aceItemId ? { aceItemId: row.aceItemId } : {}),
    description: row.description,
    uom: row.uom,
    quantity: row.quantity,
    ...(row.brand ? { brand: row.brand } : {}),
  };
}

function mapAudit(row: {
  id: string;
  requisitionId: string;
  action: string;
  message: string;
  actorId: string;
  actorName: string;
  createdAt: Date;
}): RequisitionAuditEntry {
  return {
    id: row.id,
    requisitionId: row.requisitionId,
    action: row.action as RequisitionAuditAction,
    message: row.message,
    actorId: row.actorId,
    actorName: row.actorName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listRequisitions(params: RequisitionListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "createdAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.status) where.status = params.status;
  if (params.requestedBy) where.requestedBy = params.requestedBy;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { requisitionNumber: { contains: q, mode: "insensitive" } },
      { notes: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.purchaseRequisition.count({ where }),
    prisma.purchaseRequisition.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapRequisition), total, page, pageSize };
}

export async function getRequisitionById(id: string): Promise<PurchaseRequisition | null> {
  const row = await prisma.purchaseRequisition.findUnique({ where: { id } });
  return row ? mapRequisition(row) : null;
}

export async function listRequisitionLines(requisitionId: string): Promise<MaterialRequirement[]> {
  const rows = await prisma.materialRequirement.findMany({ where: { requisitionId } });
  return rows.map(mapLine);
}

export async function createRequisition(
  input: CreatePurchaseRequisitionInput,
  actor: { id: string; name: string }
): Promise<PurchaseRequisition> {
  if (!input.lines || input.lines.length === 0) {
    throw new HttpServiceError("VALIDATION_ERROR", "At least one material requirement line is required.", 422);
  }

  for (const line of input.lines) {
    if (line.source === "predefined" && !line.aceItemId) {
      throw new HttpServiceError("VALIDATION_ERROR", "Predefined material lines require an aceItemId.", 422);
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    const requisitionNumber = await nextPrefixedNumber("REQ", 4, tx);
    const reqRow = await tx.purchaseRequisition.create({
      data: {
        requisitionNumber,
        projectId: input.projectId,
        requestedBy: actor.id,
        requestedByName: actor.name,
        status: "draft",
        notes: input.notes?.trim() || null,
        lines: {
          create: input.lines.map((l) => ({
            source: l.source,
            aceItemId: l.source === "predefined" ? (l.aceItemId ?? null) : null,
            description: l.description.trim(),
            uom: l.uom.trim(),
            quantity: l.quantity,
            brand: l.brand?.trim() || null,
          })),
        },
      },
    });

    await tx.requisitionAuditEntry.create({
      data: {
        requisitionId: reqRow.id,
        action: "created",
        message: `Requisition ${requisitionNumber} created.`,
        actorId: actor.id,
        actorName: actor.name,
      },
    });

    return reqRow;
  });

  return mapRequisition(created);
}

export async function updateRequisition(
  id: string,
  patch: UpdatePurchaseRequisitionInput,
  actor: { id: string; name: string }
): Promise<PurchaseRequisition> {
  const existing = await prisma.purchaseRequisition.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Requisition not found.", 404);
  if (existing.status !== "draft" && existing.status !== "rejected") {
    throw new HttpServiceError("CONFLICT", "Only draft or rejected requisitions can be edited.", 409);
  }

  const wasRejected = existing.status === "rejected";
  const updated = await prisma.$transaction(async (tx) => {
    if (patch.lines) {
      if (patch.lines.length === 0) {
        throw new HttpServiceError("VALIDATION_ERROR", "At least one material requirement line is required.", 422);
      }
      await tx.materialRequirement.deleteMany({ where: { requisitionId: id } });
    }

    const row = await tx.purchaseRequisition.update({
      where: { id },
      data: {
        ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
        ...(wasRejected ? { status: "draft", rejectReason: null, decidedAt: null } : {}),
        ...(patch.lines
          ? {
              lines: {
                create: patch.lines.map((l) => ({
                  source: l.source,
                  aceItemId: l.source === "predefined" ? (l.aceItemId ?? null) : null,
                  description: l.description.trim(),
                  uom: l.uom.trim(),
                  quantity: l.quantity,
                  brand: l.brand?.trim() || null,
                })),
              },
            }
          : {}),
      },
    });

    await tx.requisitionAuditEntry.create({
      data: {
        requisitionId: id,
        action: "updated",
        message: wasRejected ? "Revised after rejection — reset to draft." : "Requisition updated.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });

    return row;
  });

  return mapRequisition(updated);
}

export async function submitRequisition(
  id: string,
  actor: { id: string; name: string }
): Promise<PurchaseRequisition> {
  const existing = await prisma.purchaseRequisition.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Requisition not found.", 404);
  if (existing.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Only a draft requisition can be submitted.", 409);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.purchaseRequisition.update({
      where: { id },
      data: { status: "submitted", submittedAt: new Date() },
    });
    await tx.requisitionAuditEntry.create({
      data: {
        requisitionId: id,
        action: "submitted",
        message: "Submitted for approval.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return row;
  });

  return mapRequisition(updated);
}

export async function decideRequisition(
  id: string,
  decision: "approved" | "rejected",
  rejectReason: string | undefined,
  actor: { id: string; name: string }
): Promise<PurchaseRequisition> {
  const existing = await prisma.purchaseRequisition.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Requisition not found.", 404);
  if (existing.status !== "submitted") {
    throw new HttpServiceError("CONFLICT", "Requisition is not awaiting review.", 409);
  }
  if (decision === "rejected" && !rejectReason?.trim()) {
    throw new HttpServiceError("VALIDATION_ERROR", "Rejection reason is required.", 422);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.purchaseRequisition.update({
      where: { id },
      data: {
        status: decision,
        decidedAt: new Date(),
        rejectReason: decision === "rejected" ? rejectReason!.trim() : null,
      },
    });
    await tx.requisitionAuditEntry.create({
      data: {
        requisitionId: id,
        action: decision,
        message:
          decision === "approved"
            ? "Requisition approved."
            : `Requisition rejected: ${rejectReason!.trim()}`,
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return row;
  });

  return mapRequisition(updated);
}

export async function listRequisitionAudit(requisitionId: string): Promise<RequisitionAuditEntry[]> {
  const rows = await prisma.requisitionAuditEntry.findMany({
    where: { requisitionId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapAudit);
}
