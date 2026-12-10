import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getStockEntryById, updateStockEntry } from "@/lib/services/stock.service";

const updateStockSchema = z.object({
  otherMaterialName: z.string().trim().optional(),
  uom: z.string().trim().min(1).optional(),
  date: z.string().trim().optional(),
  openingStock: z.number().nonnegative().optional(),
  receivedToday: z.number().nonnegative().optional(),
  consumedToday: z.number().nonnegative().optional(),
  supplierName: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "stock:read");
    const { id } = await context.params;
    const item = await getStockEntryById(id);
    if (!item) return apiError("NOT_FOUND", "Stock entry not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "stock:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateStockSchema);
    const updated = await updateStockEntry(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
