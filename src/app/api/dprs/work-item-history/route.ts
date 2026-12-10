import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";
import { listDPRWorkItemHistory } from "@/lib/services/dpr.service";

export async function GET(req: Request) {
  try {
    await requirePermission(req, "dpr:read");
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    if (!projectId) {
      return apiError("BAD_REQUEST", "projectId is required.", 400);
    }
    const items = await listDPRWorkItemHistory(projectId);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
