import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listDPRWorkItems } from "@/lib/services/dpr.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "dpr:read");
    const { id } = await context.params;
    const items = await listDPRWorkItems(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
