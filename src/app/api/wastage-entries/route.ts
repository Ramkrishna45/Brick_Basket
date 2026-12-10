import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createWastageEntry, listWastageEntries } from "@/lib/services/wastage.service";
import type { StockMaterial } from "@/types/domain/stock-entry";

const STOCK_MATERIALS = [
  "cement",
  "sand",
  "aggregate",
  "tmt_steel",
  "bricks",
  "tiles",
  "pipes",
  "electrical_cable",
  "paint",
  "sanitary_fixtures",
  "other",
] as const;

const createWastageSchema = z.object({
  projectId: z.string().trim().min(1),
  material: z.enum(STOCK_MATERIALS),
  otherMaterialName: z.string().trim().optional(),
  uom: z.string().trim().min(1),
  quantity: z.number().positive(),
  value: z.number().nonnegative(),
  reason: z.string().trim().optional(),
  recordedAt: z.string().trim().min(1),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "wastage:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listWastageEntries({
      search,
      projectId: searchParams.get("projectId") || undefined,
      material: (searchParams.get("material") as StockMaterial) || undefined,
      sortBy: (sortBy as "recordedAt" | "createdAt" | "value" | "quantity") || "recordedAt",
      sortDir,
      page,
      pageSize,
    });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requirePermission(req, "wastage:write");
    const body = await parseJsonBody(req, createWastageSchema);
    const created = await createWastageEntry(
      { ...body, material: body.material as StockMaterial },
      { id: ctx.user.id, name: ctx.user.name }
    );
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
