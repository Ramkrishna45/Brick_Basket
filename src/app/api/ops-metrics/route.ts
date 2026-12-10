import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { getOpsMetricsForContext } from "@/lib/services/aggregates.service";

export async function GET(req: Request) {
  try {
    const ctx = await requirePermission(req, "admin:access");
    const metrics = await getOpsMetricsForContext(ctx);
    return apiOk(metrics);
  } catch (err) {
    return handleRouteError(err);
  }
}
