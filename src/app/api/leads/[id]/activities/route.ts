import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { addLeadActivity, listLeadActivities } from "@/lib/services/leads.service";

const activitySchema = z.object({
  message: z.string().trim().min(1, "Note cannot be empty."),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "leads:read");
    const { id } = await context.params;
    const activities = await listLeadActivities(id);
    return apiOk(activities);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "leads:write");
    const { id } = await context.params;
    const { message } = await parseJsonBody(req, activitySchema);
    const created = await addLeadActivity(id, message, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
