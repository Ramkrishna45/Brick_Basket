import {
  assertCustomerOwnsResource,
  requireAuth,
  requireAnyPermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";
import { getProjectById, listProjectProgressLog } from "@/lib/services/projects.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const project = await getProjectById(id);
    if (!project) return apiError("NOT_FOUND", "Project not found.", 404);

    if (ctx.user.roles.length === 1 && ctx.user.roles[0] === "customer") {
      assertCustomerOwnsResource(ctx, project.customerId);
    } else {
      await requireAnyPermission(req, ["customers:read", "schedule:read", "admin:access"]);
    }

    const log = await listProjectProgressLog(id);
    return apiOk(log);
  } catch (err) {
    return handleRouteError(err);
  }
}
