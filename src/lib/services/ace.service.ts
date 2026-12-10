import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type { ACEItem, ACEUnitOfMeasure, CreateACEItemInput, UpdateACEItemInput } from "@/types/domain/ace-item";
import type { ContractCategory } from "@/types/domain/contract";
import type { ACEListParams } from "@/lib/api/adapters/ace-adapter";

function mapACEItem(row: {
  id: string;
  projectId: string;
  category: string;
  itemDescription: string;
  uom: string;
  rate: number;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ACEItem {
  return {
    id: row.id,
    projectId: row.projectId,
    category: row.category as ContractCategory,
    itemDescription: row.itemDescription,
    uom: row.uom as ACEUnitOfMeasure,
    rate: row.rate,
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listACEItems(params: ACEListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "itemDescription";
  const sortDir = params.sortDir === "desc" ? "desc" : "asc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.category) where.category = params.category;
  if (params.search) {
    where.itemDescription = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.aCEItem.count({ where }),
    prisma.aCEItem.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapACEItem), total, page, pageSize };
}

export async function getACEItemById(id: string): Promise<ACEItem | null> {
  const row = await prisma.aCEItem.findUnique({ where: { id } });
  return row ? mapACEItem(row) : null;
}

export async function createACEItem(input: CreateACEItemInput): Promise<ACEItem> {
  const project = await prisma.project.findUnique({ where: { id: input.projectId }, select: { id: true } });
  if (!project) throw new HttpServiceError("VALIDATION_ERROR", "Project not found.", 422);

  const row = await prisma.aCEItem.create({
    data: {
      projectId: input.projectId,
      category: input.category,
      itemDescription: input.itemDescription.trim(),
      uom: input.uom,
      rate: input.rate,
      notes: input.notes?.trim() || null,
    },
  });
  return mapACEItem(row);
}

export async function updateACEItem(id: string, patch: UpdateACEItemInput): Promise<ACEItem> {
  const existing = await prisma.aCEItem.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "ACE item not found.", 404);

  const row = await prisma.aCEItem.update({
    where: { id },
    data: {
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.itemDescription !== undefined ? { itemDescription: patch.itemDescription.trim() } : {}),
      ...(patch.uom !== undefined ? { uom: patch.uom } : {}),
      ...(patch.rate !== undefined ? { rate: patch.rate } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapACEItem(row);
}
