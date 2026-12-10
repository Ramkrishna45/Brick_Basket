import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { addScheduleProgress, listScheduleProgress } from "@/lib/services/schedule.service";

const addProgressSchema = z.object({
  recordedAt: z.string().trim().min(1),
  executedQuantity: z.number().nonnegative(),
  remarks: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "schedule:read");
    const { id } = await context.params;
    const items = await listScheduleProgress(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "schedule:write");
    const { id } = await context.params;
    const body = await parseJsonBody(req, addProgressSchema);
    const created = await addScheduleProgress(id, body, { id: ctx.user.id, name: ctx.user.name });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
