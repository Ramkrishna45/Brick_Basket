import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listPOApprovals } from "@/lib/services/purchase-orders.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "po:read");
    const { id } = await context.params;
    const items = await listPOApprovals(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
