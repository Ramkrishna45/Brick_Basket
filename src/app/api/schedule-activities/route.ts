import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createScheduleActivity, listScheduleActivities } from "@/lib/services/schedule.service";

const monthlyPlanSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/),
  plannedQuantity: z.number().nonnegative(),
});

const createActivitySchema = z.object({
  projectId: z.string().trim().min(1),
  activity: z.string().trim().min(1),
  uom: z.string().trim().min(1),
  quantity: z.number().positive(),
  plannedStart: z.string().trim().min(1),
  plannedEnd: z.string().trim().min(1),
  sequence: z.number().int().positive().optional(),
  monthlyPlan: z.array(monthlyPlanSchema).optional(),
  notes: z.string().trim().optional(),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "schedule:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);

    const result = await listScheduleActivities({
      search,
      projectId: searchParams.get("projectId") || undefined,
      sortBy:
        (sortBy as "sequence" | "plannedStart" | "plannedEnd" | "activity" | "createdAt") ||
        "sequence",
      sortDir: searchParams.get("sortDir") === "desc" ? "desc" : "asc",
      page,
      pageSize,
    });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requirePermission(req, "schedule:write");
    const body = await parseJsonBody(req, createActivitySchema);
    const created = await createScheduleActivity(body);
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
