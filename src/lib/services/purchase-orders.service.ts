import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextPrefixedNumber } from "@/lib/server/sequences";
import type { Approval, ApprovalDecision, ApprovalLevel } from "@/types/domain/approval";
import type {
  CreatePurchaseOrderInput,
  EmailDispatchStatus,
  PurchaseOrder,
  PurchaseOrderLineItem,
  PurchaseOrderStatus,
  UpdatePurchaseOrderInput,
} from "@/types/domain/purchase-order";
import type { PurchaseOrderAuditAction, PurchaseOrderAuditEntry } from "@/types/domain/purchase-order-audit";
import type { PurchaseOrderListParams } from "@/lib/api/adapters/purchase-orders-adapter";

function mapPO(row: {
  id: string;
  poNumber: string;
  rfqId: string;
  requisitionId: string;
  projectId: string;
  vendorId: string;
  status: string;
  rejectedAtLevel: number | null;
  termsAndConditions: string;
  taxPercent: number;
  preparedBy: string;
  preparedByName: string;
  submittedAt: Date | null;
  releasedAt: Date | null;
  issuedAt: Date | null;
  emailDispatchStatus: string;
  emailDispatchedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): PurchaseOrder {
  return {
    id: row.id,
    poNumber: row.poNumber,
    rfqId: row.rfqId,
    requisitionId: row.requisitionId,
    projectId: row.projectId,
    vendorId: row.vendorId,
    status: row.status as PurchaseOrderStatus,
    rejectedAtLevel: row.rejectedAtLevel as 1 | 2 | null,
    termsAndConditions: row.termsAndConditions,
    taxPercent: row.taxPercent,
    preparedBy: row.preparedBy,
    preparedByName: row.preparedByName,
    submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
    releasedAt: row.releasedAt ? row.releasedAt.toISOString() : null,
    issuedAt: row.issuedAt ? row.issuedAt.toISOString() : null,
    emailDispatchStatus: row.emailDispatchStatus as EmailDispatchStatus,
    emailDispatchedAt: row.emailDispatchedAt ? row.emailDispatchedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listPurchaseOrders(params: PurchaseOrderListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "createdAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.vendorId) where.vendorId = params.vendorId;
  if (params.rfqId) where.rfqId = params.rfqId;
  if (params.status) where.status = params.status;
  if (params.search) {
    where.poNumber = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.purchaseOrder.count({ where }),
    prisma.purchaseOrder.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapPO), total, page, pageSize };
}

export async function getPurchaseOrderById(id: string): Promise<PurchaseOrder | null> {
  const row = await prisma.purchaseOrder.findUnique({ where: { id } });
  return row ? mapPO(row) : null;
}

export async function listPOLineItems(purchaseOrderId: string): Promise<PurchaseOrderLineItem[]> {
  return prisma.purchaseOrderLineItem.findMany({ where: { purchaseOrderId } });
}

export async function listPOApprovals(purchaseOrderId: string): Promise<Approval[]> {
  const rows = await prisma.purchaseOrderApproval.findMany({
    where: { purchaseOrderId },
    orderBy: { decidedAt: "asc" },
  });
  return rows.map((a) => ({
    id: a.id,
    purchaseOrderId: a.purchaseOrderId,
    level: a.level as ApprovalLevel,
    decision: a.decision as ApprovalDecision,
    decidedBy: a.decidedBy,
    decidedByName: a.decidedByName,
    ...(a.comment ? { comment: a.comment } : {}),
    decidedAt: a.decidedAt.toISOString(),
  }));
}

export async function listPOAudit(purchaseOrderId: string): Promise<PurchaseOrderAuditEntry[]> {
  const rows = await prisma.purchaseOrderAuditEntry.findMany({
    where: { purchaseOrderId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => ({
    id: r.id,
    purchaseOrderId: r.purchaseOrderId,
    action: r.action as PurchaseOrderAuditAction,
    message: r.message,
    actorId: r.actorId,
    actorName: r.actorName,
    createdAt: r.createdAt.toISOString(),
  }));
}

export async function createPurchaseOrder(
  input: CreatePurchaseOrderInput,
  actor: { id: string; name: string }
): Promise<PurchaseOrder> {
  const rfq = await prisma.rFQ.findUnique({
    where: { id: input.rfqId },
    include: {
      lines: {
        include: {
          quotes: true,
          poLineItem: { select: { id: true } },
        },
      },
    },
  });
  if (!rfq) throw new HttpServiceError("NOT_FOUND", "RFQ not found.", 404);
  if (rfq.status !== "finalized") {
    throw new HttpServiceError("CONFLICT", "Only a finalized RFQ can generate Purchase Orders.", 409);
  }

  const vendorLines = rfq.lines.filter(
    (l) => l.selectedVendorId === input.vendorId && !l.poLineItem
  );
  if (vendorLines.length === 0) {
    throw new HttpServiceError(
      "CONFLICT",
      "No unclaimed RFQ lines found for this vendor.",
      409
    );
  }

  const created = await prisma.$transaction(async (tx) => {
    const poNumber = await nextPrefixedNumber("PO", 4, tx);
    const po = await tx.purchaseOrder.create({
      data: {
        poNumber,
        rfqId: rfq.id,
        requisitionId: rfq.requisitionId,
        projectId: rfq.projectId,
        vendorId: input.vendorId,
        status: "draft",
        rejectedAtLevel: null,
        termsAndConditions: input.termsAndConditions ?? "",
        taxPercent: rfq.taxPercent,
        preparedBy: actor.id,
        preparedByName: actor.name,
        emailDispatchStatus: "not_sent",
        lineItems: {
          create: vendorLines.map((line) => {
            const quote = line.quotes.find((q) => q.vendorId === input.vendorId);
            return {
              rfqLineId: line.id,
              description: line.description,
              uom: line.uom,
              quantity: line.quantity,
              rate: quote?.rate ?? 0,
            };
          }),
        },
      },
    });

    await tx.purchaseOrderAuditEntry.create({
      data: {
        purchaseOrderId: po.id,
        action: "created",
        message: `Purchase Order ${poNumber} created from finalized RFQ.`,
        actorId: actor.id,
        actorName: actor.name,
      },
    });

    return po;
  });

  return mapPO(created);
}

export async function updatePurchaseOrder(
  id: string,
  patch: UpdatePurchaseOrderInput,
  actor: { id: string; name: string }
): Promise<PurchaseOrder> {
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Purchase Order not found.", 404);
  if (existing.status !== "draft" && existing.status !== "rejected") {
    throw new HttpServiceError(
      "CONFLICT",
      "Only draft or rejected Purchase Orders can be edited.",
      409
    );
  }

  const wasRejected = existing.status === "rejected";
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: {
        ...(patch.termsAndConditions !== undefined
          ? { termsAndConditions: patch.termsAndConditions }
          : {}),
        ...(patch.taxPercent !== undefined ? { taxPercent: patch.taxPercent } : {}),
        ...(wasRejected ? { status: "draft", rejectedAtLevel: null } : {}),
      },
    });

    await tx.purchaseOrderAuditEntry.create({
      data: {
        purchaseOrderId: id,
        action: "updated",
        message: wasRejected
          ? "Revised after rejection — reset to draft, ready to submit again."
          : "Terms/tax updated.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });

    return updated;
  });

  return mapPO(row);
}

export async function submitPurchaseOrder(
  id: string,
  actor: { id: string; name: string }
): Promise<PurchaseOrder> {
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Purchase Order not found.", 404);
  if (existing.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Only a draft Purchase Order can be submitted.", 409);
  }

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: { status: "pending_approval_l1", submittedAt: new Date() },
    });
    await tx.purchaseOrderAuditEntry.create({
      data: {
        purchaseOrderId: id,
        action: "submitted",
        message: "Submitted for level 1 approval.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return updated;
  });
  return mapPO(row);
}

export async function decidePurchaseOrderLevel(
  id: string,
  level: 1 | 2,
  decision: ApprovalDecision,
  comment: string | undefined,
  actor: { id: string; name: string }
): Promise<PurchaseOrder> {
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Purchase Order not found.", 404);

  const expectedStatus = level === 1 ? "pending_approval_l1" : "pending_approval_l2";
  if (existing.status !== expectedStatus) {
    throw new HttpServiceError(
      "CONFLICT",
      `This Purchase Order is not currently awaiting level ${level} approval.`,
      409
    );
  }

  const nextStatus =
    decision === "approved" ? (level === 1 ? "pending_approval_l2" : "approved") : "rejected";
  const auditAction: PurchaseOrderAuditAction =
    decision === "approved"
      ? level === 1
        ? "approved_level1"
        : "approved_level2"
      : "rejected";

  const row = await prisma.$transaction(async (tx) => {
    await tx.purchaseOrderApproval.create({
      data: {
        purchaseOrderId: id,
        level,
        decision,
        decidedBy: actor.id,
        decidedByName: actor.name,
        comment: comment?.trim() || null,
      },
    });

    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: {
        status: nextStatus,
        rejectedAtLevel: decision === "rejected" ? level : null,
      },
    });

    await tx.purchaseOrderAuditEntry.create({
      data: {
        purchaseOrderId: id,
        action: auditAction,
        message:
          decision === "approved"
            ? `Approved at level ${level} by ${actor.name}.`
            : `Rejected at level ${level} by ${actor.name}${comment ? `: ${comment}` : "."}`,
        actorId: actor.id,
        actorName: actor.name,
      },
    });

    return updated;
  });

  return mapPO(row);
}

export async function releasePurchaseOrder(
  id: string,
  actor: { id: string; name: string }
): Promise<PurchaseOrder> {
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Purchase Order not found.", 404);
  if (existing.status !== "approved") {
    throw new HttpServiceError("CONFLICT", "Only a fully-approved Purchase Order can be released.", 409);
  }

  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: { status: "released", releasedAt: new Date() },
    });
    await tx.purchaseOrderAuditEntry.create({
      data: {
        purchaseOrderId: id,
        action: "released",
        message: "Released.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return updated;
  });

  return mapPO(row);
}

export async function issuePurchaseOrder(
  id: string,
  actor: { id: string; name: string }
): Promise<PurchaseOrder> {
  const existing = await prisma.purchaseOrder.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Purchase Order not found.", 404);
  if (existing.status !== "released") {
    throw new HttpServiceError("CONFLICT", "Only a released Purchase Order can be issued.", 409);
  }

  const now = new Date();
  const row = await prisma.$transaction(async (tx) => {
    const updated = await tx.purchaseOrder.update({
      where: { id },
      data: {
        status: "issued",
        issuedAt: now,
        emailDispatchStatus: "sent",
        emailDispatchedAt: now,
      },
    });
    await tx.purchaseOrderAuditEntry.create({
      data: {
        purchaseOrderId: id,
        action: "issued",
        message: "Purchase Order issued to vendor.",
        actorId: actor.id,
        actorName: actor.name,
      },
    });
    return updated;
  });

  return mapPO(row);
}
