import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type {
  CreateStockEntryInput,
  MaterialReceiptSummary,
  StockEntry,
  StockMaterial,
  StockTrace,
  UpdateStockEntryInput,
} from "@/types/domain/stock-entry";
import type { StockListParams } from "@/lib/api/adapters/stock-adapter";

function mapStock(row: {
  id: string;
  projectId: string;
  material: string;
  otherMaterialName: string | null;
  uom: string;
  date: string;
  openingStock: number;
  receivedToday: number;
  consumedToday: number;
  supplierName: string | null;
  remarks: string | null;
  createdAt: Date;
  updatedAt: Date;
}): StockEntry {
  return {
    id: row.id,
    projectId: row.projectId,
    material: row.material as StockMaterial,
    ...(row.otherMaterialName ? { otherMaterialName: row.otherMaterialName } : {}),
    uom: row.uom,
    date: row.date,
    openingStock: row.openingStock,
    receivedToday: row.receivedToday,
    consumedToday: row.consumedToday,
    ...(row.supplierName ? { supplierName: row.supplierName } : {}),
    ...(row.remarks ? { remarks: row.remarks } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listStockEntries(params: StockListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "date";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.material) where.material = params.material;
  if (params.dateFrom || params.dateTo) {
    where.date = {
      ...(params.dateFrom ? { gte: params.dateFrom } : {}),
      ...(params.dateTo ? { lte: params.dateTo } : {}),
    };
  }
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { material: { contains: q, mode: "insensitive" } },
      { otherMaterialName: { contains: q, mode: "insensitive" } },
      { supplierName: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.stockEntry.count({ where }),
    prisma.stockEntry.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapStock), total, page, pageSize };
}

export async function getStockEntryById(id: string): Promise<StockEntry | null> {
  const row = await prisma.stockEntry.findUnique({ where: { id } });
  return row ? mapStock(row) : null;
}

export async function createStockEntry(input: CreateStockEntryInput): Promise<StockEntry> {
  if (input.material === "other" && !input.otherMaterialName?.trim()) {
    throw new HttpServiceError("VALIDATION_ERROR", 'Material name is required when "Other" is selected.', 422);
  }

  const row = await prisma.stockEntry.create({
    data: {
      projectId: input.projectId,
      material: input.material,
      otherMaterialName: input.otherMaterialName?.trim() || null,
      uom: input.uom.trim(),
      date: input.date,
      openingStock: input.openingStock,
      receivedToday: input.receivedToday,
      consumedToday: input.consumedToday,
      supplierName: input.supplierName?.trim() || null,
      remarks: input.remarks?.trim() || null,
    },
  });
  return mapStock(row);
}

export async function updateStockEntry(id: string, patch: UpdateStockEntryInput): Promise<StockEntry> {
  const existing = await prisma.stockEntry.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Stock entry not found.", 404);

  const row = await prisma.stockEntry.update({
    where: { id },
    data: {
      ...(patch.otherMaterialName !== undefined
        ? { otherMaterialName: patch.otherMaterialName?.trim() || null }
        : {}),
      ...(patch.uom !== undefined ? { uom: patch.uom.trim() } : {}),
      ...(patch.date !== undefined ? { date: patch.date } : {}),
      ...(patch.openingStock !== undefined ? { openingStock: patch.openingStock } : {}),
      ...(patch.receivedToday !== undefined ? { receivedToday: patch.receivedToday } : {}),
      ...(patch.consumedToday !== undefined ? { consumedToday: patch.consumedToday } : {}),
      ...(patch.supplierName !== undefined ? { supplierName: patch.supplierName?.trim() || null } : {}),
      ...(patch.remarks !== undefined ? { remarks: patch.remarks?.trim() || null } : {}),
    },
  });
  return mapStock(row);
}

export async function getStockTrace(
  projectId: string,
  material: StockMaterial,
  date: string
): Promise<StockTrace> {
  const [grnLines, issuedMRs, wastage] = await Promise.all([
    prisma.gRNLineItem.findMany({
      where: {
        stockMaterial: material,
        grn: { projectId, receivedAt: date },
      },
      select: { receivedQuantity: true },
    }),
    prisma.storeRequisition.findMany({
      where: { projectId, material, status: "issued", issueDate: date },
      select: { approvedIssuedQuantity: true },
    }),
    prisma.wastageEntry.findMany({
      where: { projectId, material, recordedAt: date },
      select: { quantity: true },
    }),
  ]);

  return {
    projectId,
    material,
    date,
    tracedReceivedToday: grnLines.reduce((s, l) => s + l.receivedQuantity, 0),
    tracedReceivedLineCount: grnLines.length,
    tracedIssuedToday: issuedMRs.reduce((s, m) => s + (m.approvedIssuedQuantity ?? 0), 0),
    tracedWastedToday: wastage.reduce((s, w) => s + w.quantity, 0),
  };
}

export async function getMaterialReceiptSummary(
  projectId: string,
  material: StockMaterial
): Promise<MaterialReceiptSummary> {
  const [grnLines, issuedMRs, wastage] = await Promise.all([
    prisma.gRNLineItem.findMany({
      where: { stockMaterial: material, grn: { projectId } },
      include: { grn: { select: { grnNumber: true } } },
    }),
    prisma.storeRequisition.findMany({
      where: { projectId, material, status: "issued" },
      select: { approvedIssuedQuantity: true },
    }),
    prisma.wastageEntry.findMany({
      where: { projectId, material },
      select: { quantity: true },
    }),
  ]);

  const totalReceived = grnLines.reduce((s, l) => s + l.receivedQuantity, 0);
  const totalIssued = issuedMRs.reduce((s, m) => s + (m.approvedIssuedQuantity ?? 0), 0);
  const totalWasted = wastage.reduce((s, w) => s + w.quantity, 0);
  const grnNumbers = [...new Set(grnLines.map((l) => l.grn.grnNumber))];

  return {
    projectId,
    material,
    totalReceived,
    receivedLineCount: grnLines.length,
    grnNumbers,
    totalIssuedViaOtherRequisitions: totalIssued,
    totalWasted,
  };
}
