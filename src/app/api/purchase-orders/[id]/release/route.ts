import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { releasePurchaseOrder } from "@/lib/services/purchase-orders.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "po:release");
    const { id } = await context.params;
    const updated = await releasePurchaseOrder(id, { id: ctx.user.id, name: ctx.user.name });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
