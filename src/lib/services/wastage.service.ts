import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type { CreateWastageEntryInput, UpdateWastageEntryInput, WastageEntry } from "@/types/domain/wastage-entry";
import type { StockMaterial } from "@/types/domain/stock-entry";
import type { WastageListParams } from "@/lib/api/adapters/wastage-adapter";

function mapWastage(row: {
  id: string;
  projectId: string;
  material: string;
  otherMaterialName: string | null;
  uom: string;
  quantity: number;
  value: number;
  reason: string | null;
  recordedBy: string;
  recordedByName: string;
  recordedAt: string;
  createdAt: Date;
  updatedAt: Date;
}): WastageEntry {
  return {
    id: row.id,
    projectId: row.projectId,
    material: row.material as StockMaterial,
    ...(row.otherMaterialName ? { otherMaterialName: row.otherMaterialName } : {}),
    uom: row.uom,
    quantity: row.quantity,
    value: row.value,
    ...(row.reason ? { reason: row.reason } : {}),
    recordedBy: row.recordedBy,
    recordedByName: row.recordedByName,
    recordedAt: row.recordedAt,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listWastageEntries(params: WastageListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "recordedAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.material) where.material = params.material;
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { material: { contains: q, mode: "insensitive" } },
      { otherMaterialName: { contains: q, mode: "insensitive" } },
      { reason: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.wastageEntry.count({ where }),
    prisma.wastageEntry.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapWastage), total, page, pageSize };
}

export async function getWastageEntryById(id: string): Promise<WastageEntry | null> {
  const row = await prisma.wastageEntry.findUnique({ where: { id } });
  return row ? mapWastage(row) : null;
}

export async function createWastageEntry(
  input: CreateWastageEntryInput,
  actor: { id: string; name: string }
): Promise<WastageEntry> {
  if (input.material === "other" && !input.otherMaterialName?.trim()) {
    throw new HttpServiceError("VALIDATION_ERROR", 'Material name is required when "Other" is selected.', 422);
  }

  const row = await prisma.wastageEntry.create({
    data: {
      projectId: input.projectId,
      material: input.material,
      otherMaterialName: input.otherMaterialName?.trim() || null,
      uom: input.uom.trim(),
      quantity: input.quantity,
      value: input.value,
      reason: input.reason?.trim() || null,
      recordedBy: actor.id,
      recordedByName: actor.name,
      recordedAt: input.recordedAt,
    },
  });
  return mapWastage(row);
}

export async function updateWastageEntry(
  id: string,
  patch: UpdateWastageEntryInput
): Promise<WastageEntry> {
  const existing = await prisma.wastageEntry.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Wastage entry not found.", 404);

  const row = await prisma.wastageEntry.update({
    where: { id },
    data: {
      ...(patch.material !== undefined ? { material: patch.material } : {}),
      ...(patch.otherMaterialName !== undefined
        ? { otherMaterialName: patch.otherMaterialName?.trim() || null }
        : {}),
      ...(patch.uom !== undefined ? { uom: patch.uom.trim() } : {}),
      ...(patch.quantity !== undefined ? { quantity: patch.quantity } : {}),
      ...(patch.value !== undefined ? { value: patch.value } : {}),
      ...(patch.reason !== undefined ? { reason: patch.reason?.trim() || null } : {}),
      ...(patch.recordedAt !== undefined ? { recordedAt: patch.recordedAt } : {}),
    },
  });
  return mapWastage(row);
}
