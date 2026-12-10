import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextPrefixedNumber } from "@/lib/server/sequences";
import type { CreateGRNInput, GRN, GRNLineItem, UpdateGRNInput } from "@/types/domain/grn";
import type { StockMaterial } from "@/types/domain/stock-entry";
import type { GRNListParams } from "@/lib/api/adapters/grn-adapter";

function mapGRN(row: {
  id: string;
  grnNumber: string;
  purchaseOrderId: string;
  projectId: string;
  vendorId: string;
  receivedBy: string;
  receivedByName: string;
  receivedAt: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): GRN {
  return {
    id: row.id,
    grnNumber: row.grnNumber,
    purchaseOrderId: row.purchaseOrderId,
    projectId: row.projectId,
    vendorId: row.vendorId,
    receivedBy: row.receivedBy,
    receivedByName: row.receivedByName,
    receivedAt: row.receivedAt,
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapGRNLine(row: {
  id: string;
  grnId: string;
  purchaseOrderLineItemId: string;
  description: string;
  uom: string;
  orderedQuantity: number;
  receivedQuantity: number;
  rate: number;
  brand: string | null;
  warrantyCertificateNumber: string | null;
  stockMaterial: string | null;
}): GRNLineItem {
  return {
    id: row.id,
    grnId: row.grnId,
    purchaseOrderLineItemId: row.purchaseOrderLineItemId,
    description: row.description,
    uom: row.uom,
    orderedQuantity: row.orderedQuantity,
    receivedQuantity: row.receivedQuantity,
    rate: row.rate,
    ...(row.brand ? { brand: row.brand } : {}),
    ...(row.warrantyCertificateNumber
      ? { warrantyCertificateNumber: row.warrantyCertificateNumber }
      : {}),
    ...(row.stockMaterial ? { stockMaterial: row.stockMaterial as StockMaterial } : {}),
  };
}

export async function listGRNs(params: GRNListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "createdAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.vendorId) where.vendorId = params.vendorId;
  if (params.purchaseOrderId) where.purchaseOrderId = params.purchaseOrderId;
  if (params.search) {
    where.grnNumber = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.gRN.count({ where }),
    prisma.gRN.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapGRN), total, page, pageSize };
}

export async function getGRNById(id: string): Promise<GRN | null> {
  const row = await prisma.gRN.findUnique({ where: { id } });
  return row ? mapGRN(row) : null;
}

export async function listGRNLineItems(grnId: string): Promise<GRNLineItem[]> {
  const rows = await prisma.gRNLineItem.findMany({ where: { grnId } });
  return rows.map(mapGRNLine);
}

export async function getGRNLineItemById(id: string): Promise<GRNLineItem | null> {
  const row = await prisma.gRNLineItem.findUnique({ where: { id } });
  return row ? mapGRNLine(row) : null;
}

export async function listAllGRNLineItems(): Promise<GRNLineItem[]> {
  const rows = await prisma.gRNLineItem.findMany();
  return rows.map(mapGRNLine);
}

export async function createGRN(
  input: CreateGRNInput,
  actor: { id: string; name: string }
): Promise<GRN> {
  if (!input.lines || input.lines.length === 0) {
    throw new HttpServiceError("VALIDATION_ERROR", "At least one received line is required.", 422);
  }

  const po = await prisma.purchaseOrder.findUnique({
    where: { id: input.purchaseOrderId },
    include: { lineItems: true },
  });
  if (!po) throw new HttpServiceError("NOT_FOUND", "Purchase Order not found.", 404);
  if (po.status !== "issued") {
    throw new HttpServiceError("CONFLICT", "GRN can only be recorded against an issued PO.", 409);
  }

  const created = await prisma.$transaction(async (tx) => {
    const existingLines = await tx.gRNLineItem.findMany({
      where: { purchaseOrderLineItemId: { in: po.lineItems.map((l) => l.id) } },
    });

    const linePayload = input.lines.map((line) => {
      const poLine = po.lineItems.find((p) => p.id === line.purchaseOrderLineItemId);
      if (!poLine) {
        throw new HttpServiceError(
          "VALIDATION_ERROR",
          `PO line item ${line.purchaseOrderLineItemId} does not belong to this PO.`,
          422
        );
      }
      if (line.receivedQuantity <= 0) {
        throw new HttpServiceError("VALIDATION_ERROR", "Received quantity must be greater than 0.", 422);
      }

      const alreadyReceived = existingLines
        .filter((e) => e.purchaseOrderLineItemId === poLine.id)
        .reduce((sum, e) => sum + e.receivedQuantity, 0);

      if (alreadyReceived + line.receivedQuantity > poLine.quantity) {
        throw new HttpServiceError(
          "CONFLICT",
          `Received quantity exceeds ordered quantity for "${poLine.description}".`,
          409
        );
      }

      return {
        purchaseOrderLineItemId: poLine.id,
        description: poLine.description,
        uom: poLine.uom,
        orderedQuantity: poLine.quantity,
        receivedQuantity: line.receivedQuantity,
        rate: poLine.rate,
        brand: line.brand?.trim() || null,
        warrantyCertificateNumber: line.warrantyCertificateNumber?.trim() || null,
        stockMaterial: line.stockMaterial ?? null,
      };
    });

    const grnNumber = await nextPrefixedNumber("GRN", 4, tx);
    return tx.gRN.create({
      data: {
        grnNumber,
        purchaseOrderId: po.id,
        projectId: po.projectId,
        vendorId: po.vendorId,
        receivedBy: actor.id,
        receivedByName: actor.name,
        receivedAt: input.receivedAt,
        notes: input.notes?.trim() || null,
        lineItems: { create: linePayload },
      },
    });
  });

  return mapGRN(created);
}

export async function updateGRN(id: string, patch: UpdateGRNInput): Promise<GRN> {
  const existing = await prisma.gRN.findUnique({
    where: { id },
    include: { purchaseOrder: { include: { lineItems: true } } },
  });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "GRN not found.", 404);

  const updated = await prisma.$transaction(async (tx) => {
    let lineUpdate = {};
    if (patch.lines) {
      if (patch.lines.length === 0) {
        throw new HttpServiceError("VALIDATION_ERROR", "At least one received line is required.", 422);
      }
      const otherGRNLines = await tx.gRNLineItem.findMany({
        where: {
          grnId: { not: id },
          purchaseOrderLineItemId: {
            in: existing.purchaseOrder.lineItems.map((l) => l.id),
          },
        },
      });

      const linePayload = patch.lines.map((line) => {
        const poLine = existing.purchaseOrder.lineItems.find(
          (p) => p.id === line.purchaseOrderLineItemId
        );
        if (!poLine) {
          throw new HttpServiceError("VALIDATION_ERROR", "Invalid PO line item.", 422);
        }
        const alreadyReceived = otherGRNLines
          .filter((e) => e.purchaseOrderLineItemId === poLine.id)
          .reduce((sum, e) => sum + e.receivedQuantity, 0);

        if (alreadyReceived + line.receivedQuantity > poLine.quantity) {
          throw new HttpServiceError(
            "CONFLICT",
            `Received quantity exceeds ordered quantity for "${poLine.description}".`,
            409
          );
        }

        return {
          purchaseOrderLineItemId: poLine.id,
          description: poLine.description,
          uom: poLine.uom,
          orderedQuantity: poLine.quantity,
          receivedQuantity: line.receivedQuantity,
          rate: poLine.rate,
          brand: line.brand?.trim() || null,
          warrantyCertificateNumber: line.warrantyCertificateNumber?.trim() || null,
          stockMaterial: line.stockMaterial ?? null,
        };
      });

      await tx.gRNLineItem.deleteMany({ where: { grnId: id } });
      lineUpdate = { lineItems: { create: linePayload } };
    }

    return tx.gRN.update({
      where: { id },
      data: {
        ...(patch.receivedAt !== undefined ? { receivedAt: patch.receivedAt } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
        ...lineUpdate,
      },
    });
  });

  return mapGRN(updated);
}
