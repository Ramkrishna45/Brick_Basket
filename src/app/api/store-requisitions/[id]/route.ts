import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getStoreRequisitionById, updateStoreRequisition } from "@/lib/services/store-requisitions.service";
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

const updateMRSchema = z.object({
  requestDate: z.string().trim().optional(),
  material: z.enum(STOCK_MATERIALS).optional(),
  otherMaterialName: z.string().trim().optional(),
  uom: z.string().trim().min(1).optional(),
  requestedQuantity: z.number().positive().optional(),
  remarks: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "store_requisitions:read");
    const { id } = await context.params;
    const item = await getStoreRequisitionById(id);
    if (!item) return apiError("NOT_FOUND", "Store requisition not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "store_requisitions:create");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateMRSchema);
    const updated = await updateStoreRequisition(id, {
      ...patch,
      material: patch.material as StockMaterial | undefined,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
