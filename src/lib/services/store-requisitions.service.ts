import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextPrefixedNumber } from "@/lib/server/sequences";
import type {
  CreateStoreRequisitionInput,
  StoreRequisition,
  StoreRequisitionDecisionInput,
  StoreRequisitionStatus,
  UpdateStoreRequisitionInput,
} from "@/types/domain/store-requisition";
import type { StockMaterial } from "@/types/domain/stock-entry";
import type { StoreRequisitionListParams } from "@/lib/api/adapters/store-requisitions-adapter";

function mapStoreReq(row: {
  id: string;
  projectId: string;
  requisitionNumber: string;
  requestedBy: string;
  requestedByName: string;
  requestDate: string;
  material: string;
  otherMaterialName: string | null;
  uom: string;
  requestedQuantity: number;
  approvedIssuedQuantity: number | null;
  status: string;
  remarks: string | null;
  storeRemarks: string | null;
  issueDate: string | null;
  createdAt: Date;
  updatedAt: Date;
}): StoreRequisition {
  return {
    id: row.id,
    projectId: row.projectId,
    requisitionNumber: row.requisitionNumber,
    requestedBy: row.requestedBy,
    requestedByName: row.requestedByName,
    requestDate: row.requestDate,
    material: row.material as StockMaterial,
    ...(row.otherMaterialName ? { otherMaterialName: row.otherMaterialName } : {}),
    uom: row.uom,
    requestedQuantity: row.requestedQuantity,
    ...(row.approvedIssuedQuantity !== null
      ? { approvedIssuedQuantity: row.approvedIssuedQuantity }
      : {}),
    status: row.status as StoreRequisitionStatus,
    ...(row.remarks ? { remarks: row.remarks } : {}),
    ...(row.storeRemarks ? { storeRemarks: row.storeRemarks } : {}),
    ...(row.issueDate ? { issueDate: row.issueDate } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listStoreRequisitions(params: StoreRequisitionListParams = {}) {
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
      { material: { contains: q, mode: "insensitive" } },
      { otherMaterialName: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.storeRequisition.count({ where }),
    prisma.storeRequisition.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapStoreReq), total, page, pageSize };
}

export async function getStoreRequisitionById(id: string): Promise<StoreRequisition | null> {
  const row = await prisma.storeRequisition.findUnique({ where: { id } });
  return row ? mapStoreReq(row) : null;
}

export async function createStoreRequisition(
  input: CreateStoreRequisitionInput,
  actor: { id: string; name: string }
): Promise<StoreRequisition> {
  if (input.material === "other" && !input.otherMaterialName?.trim()) {
    throw new HttpServiceError("VALIDATION_ERROR", 'Material name is required when "Other" is selected.', 422);
  }
  if (input.requestedQuantity <= 0) {
    throw new HttpServiceError("VALIDATION_ERROR", "Requested quantity must be positive.", 422);
  }

  const row = await prisma.$transaction(async (tx) => {
    const requisitionNumber = await nextPrefixedNumber("MR", 4, tx);
    return tx.storeRequisition.create({
      data: {
        projectId: input.projectId,
        requisitionNumber,
        requestedBy: actor.id,
        requestedByName: actor.name,
        requestDate: input.requestDate,
        material: input.material,
        otherMaterialName: input.otherMaterialName?.trim() || null,
        uom: input.uom.trim(),
        requestedQuantity: input.requestedQuantity,
        status: "draft",
        remarks: input.remarks?.trim() || null,
      },
    });
  });

  return mapStoreReq(row);
}

export async function updateStoreRequisition(
  id: string,
  patch: UpdateStoreRequisitionInput
): Promise<StoreRequisition> {
  const existing = await prisma.storeRequisition.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Store requisition not found.", 404);
  if (existing.status !== "draft" && existing.status !== "rejected") {
    throw new HttpServiceError(
      "CONFLICT",
      "Only draft or rejected store requisitions can be edited.",
      409
    );
  }

  const nextMat = patch.material ?? existing.material;
  const nextOtherName =
    patch.otherMaterialName !== undefined ? patch.otherMaterialName : existing.otherMaterialName;
  if (nextMat === "other" && !nextOtherName?.trim()) {
    throw new HttpServiceError("VALIDATION_ERROR", 'Material name is required when "Other" is selected.', 422);
  }

  const wasRejected = existing.status === "rejected";
  const row = await prisma.storeRequisition.update({
    where: { id },
    data: {
      ...(patch.requestDate !== undefined ? { requestDate: patch.requestDate } : {}),
      ...(patch.material !== undefined ? { material: patch.material } : {}),
      ...(patch.otherMaterialName !== undefined
        ? { otherMaterialName: patch.otherMaterialName?.trim() || null }
        : {}),
      ...(patch.uom !== undefined ? { uom: patch.uom.trim() } : {}),
      ...(patch.requestedQuantity !== undefined
        ? { requestedQuantity: patch.requestedQuantity }
        : {}),
      ...(patch.remarks !== undefined ? { remarks: patch.remarks?.trim() || null } : {}),
      ...(wasRejected ? { status: "draft", storeRemarks: null } : {}),
    },
  });
  return mapStoreReq(row);
}

export async function submitStoreRequisition(id: string): Promise<StoreRequisition> {
  const existing = await prisma.storeRequisition.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Store requisition not found.", 404);
  if (existing.status !== "draft") {
    throw new HttpServiceError("CONFLICT", "Only a draft store requisition can be submitted.", 409);
  }

  const row = await prisma.storeRequisition.update({
    where: { id },
    data: { status: "submitted" },
  });
  return mapStoreReq(row);
}

export async function decideStoreRequisition(
  id: string,
  decision: "approved" | "rejected",
  input: StoreRequisitionDecisionInput
): Promise<StoreRequisition> {
  const existing = await prisma.storeRequisition.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Store requisition not found.", 404);
  if (existing.status !== "submitted") {
    throw new HttpServiceError("CONFLICT", "Request is not awaiting a Stores decision.", 409);
  }
  if (
    decision === "approved" &&
    (input.approvedIssuedQuantity === undefined || input.approvedIssuedQuantity <= 0)
  ) {
    throw new HttpServiceError(
      "VALIDATION_ERROR",
      "Approving requires a positive approvedIssuedQuantity.",
      422
    );
  }

  const row = await prisma.storeRequisition.update({
    where: { id },
    data: {
      status: decision,
      approvedIssuedQuantity: decision === "approved" ? input.approvedIssuedQuantity! : null,
      storeRemarks: input.storeRemarks?.trim() || null,
    },
  });
  return mapStoreReq(row);
}

/**
 * Atomic 8-step issuance transaction per docs/API_CONTRACTS.md:
 * Verifies status === "approved", validates positive quantity, checks stock if ledger/GRN rows exist,
 * appends consumption ledger row, marks issued with server-stamped issueDate.
 */
export async function issueStoreRequisition(
  id: string,
  actor: { id: string; name: string }
): Promise<StoreRequisition> {
  const today = new Date().toISOString().slice(0, 10);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.storeRequisition.findUnique({ where: { id } });
    if (!existing) throw new HttpServiceError("NOT_FOUND", "Store requisition not found.", 404);
    if (existing.status !== "approved") {
      throw new HttpServiceError("CONFLICT", "Only an approved request can be issued.", 409);
    }
    const issueQty = existing.approvedIssuedQuantity;
    if (!issueQty || issueQty <= 0) {
      throw new HttpServiceError("CONFLICT", "Approved issued quantity is missing or invalid.", 409);
    }

    // Check latest StockEntry closing stock for this project & material if tracked
    const latestStock = await tx.stockEntry.findFirst({
      where: { projectId: existing.projectId, material: existing.material },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    });

    if (latestStock) {
      const currentBalance =
        latestStock.openingStock + latestStock.receivedToday - latestStock.consumedToday;
      if (currentBalance < issueQty) {
        throw new HttpServiceError(
          "CONFLICT",
          `Insufficient stock for ${existing.material}: available ${currentBalance} ${existing.uom}, requested ${issueQty} ${existing.uom}.`,
          409
        );
      }

      if (latestStock.date === today) {
        await tx.stockEntry.update({
          where: { id: latestStock.id },
          data: {
            consumedToday: latestStock.consumedToday + issueQty,
            remarks: `Issued via ${existing.requisitionNumber} by ${actor.name}`,
          },
        });
      } else {
        await tx.stockEntry.create({
          data: {
            projectId: existing.projectId,
            material: existing.material,
            otherMaterialName: existing.otherMaterialName,
            uom: existing.uom,
            date: today,
            openingStock: currentBalance,
            receivedToday: 0,
            consumedToday: issueQty,
            remarks: `Auto-logged issuance via ${existing.requisitionNumber} by ${actor.name}`,
          },
        });
      }
    }

    return tx.storeRequisition.update({
      where: { id },
      data: {
        status: "issued",
        issueDate: today,
      },
    });
  });

  return mapStoreReq(updated);
}
