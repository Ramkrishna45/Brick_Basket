import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError } from "@/lib/server/http";
import { computeCostToComplete } from "@/lib/services/aggregates.service";

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId")?.trim();
    if (!projectId) {
      throw new HttpServiceError("VALIDATION_ERROR", "projectId query parameter is required.", 422);
    }
    const summary = await computeCostToComplete(projectId);
    return apiOk(summary);
  } catch (err) {
    return handleRouteError(err);
  }
}
