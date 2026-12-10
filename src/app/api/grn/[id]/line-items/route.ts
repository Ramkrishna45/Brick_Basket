import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listGRNLineItems } from "@/lib/services/grn.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "grn:read");
    const { id } = await context.params;
    const items = await listGRNLineItems(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
