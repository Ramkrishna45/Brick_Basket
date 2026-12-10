import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getScheduleActivityById, updateScheduleActivity } from "@/lib/services/schedule.service";

const monthlyPlanSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  plannedQuantity: z.number().nonnegative(),
});

const updateActivitySchema = z.object({
  activity: z.string().trim().min(1).optional(),
  uom: z.string().trim().min(1).optional(),
  quantity: z.number().positive().optional(),
  plannedStart: z.string().trim().optional(),
  plannedEnd: z.string().trim().optional(),
  sequence: z.number().int().positive().optional(),
  monthlyPlan: z.array(monthlyPlanSchema).optional(),
  notes: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "schedule:read");
    const { id } = await context.params;
    const item = await getScheduleActivityById(id);
    if (!item) return apiError("NOT_FOUND", "Schedule activity not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "schedule:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateActivitySchema);
    const updated = await updateScheduleActivity(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
