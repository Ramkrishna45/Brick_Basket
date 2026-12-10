import { z } from "zod";
import {
  assertCustomerOwnsResource,
  requireAuth,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getProjectById, updateProjectProgress } from "@/lib/services/projects.service";

const updateProjectSchema = z.object({
  progressPercentage: z.number().min(0).max(100).optional(),
  source: z.enum(["manual", "schedule_computed"]).optional(),
  reason: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requireAuth(req);
    const { id } = await context.params;
    const project = await getProjectById(id);
    if (!project) return apiError("NOT_FOUND", "Project not found.", 404);
    assertCustomerOwnsResource(ctx, project.customerId);
    return apiOk(project);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "customers:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateProjectSchema);
    const updated = await updateProjectProgress(id, patch, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
