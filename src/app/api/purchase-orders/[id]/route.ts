import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getPurchaseOrderById, updatePurchaseOrder } from "@/lib/services/purchase-orders.service";

const updatePOSchema = z.object({
  termsAndConditions: z.string().trim().optional(),
  taxPercent: z.number().min(0).max(100).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "po:read");
    const { id } = await context.params;
    const item = await getPurchaseOrderById(id);
    if (!item) return apiError("NOT_FOUND", "Purchase Order not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "po:create");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updatePOSchema);
    const updated = await updatePurchaseOrder(id, patch, { id: ctx.user.id, name: ctx.user.name });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
