import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createStockEntry, listStockEntries } from "@/lib/services/stock.service";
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

const createStockSchema = z.object({
  projectId: z.string().trim().min(1),
  material: z.enum(STOCK_MATERIALS),
  otherMaterialName: z.string().trim().optional(),
  uom: z.string().trim().min(1),
  date: z.string().trim().min(1),
  openingStock: z.number().nonnegative(),
  receivedToday: z.number().nonnegative(),
  consumedToday: z.number().nonnegative(),
  supplierName: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "stock:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listStockEntries({
      search,
      projectId: searchParams.get("projectId") || undefined,
      material: (searchParams.get("material") as StockMaterial) || undefined,
      dateFrom: searchParams.get("dateFrom") || undefined,
      dateTo: searchParams.get("dateTo") || undefined,
      sortBy: (sortBy as "date" | "createdAt" | "material") || "date",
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
    await requirePermission(req, "stock:write");
    const body = await parseJsonBody(req, createStockSchema);
    const created = await createStockEntry({
      ...body,
      material: body.material as StockMaterial,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
