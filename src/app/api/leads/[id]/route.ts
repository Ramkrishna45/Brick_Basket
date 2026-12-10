import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getLeadById, updateLead } from "@/lib/services/leads.service";

const updateLeadSchema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(5).optional(),
  subject: z.string().trim().min(1).optional(),
  message: z.string().trim().min(1).optional(),
  city: z.string().trim().optional(),
  receivedDate: z.string().trim().optional(),
  assignedTo: z.string().nullable().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "leads:read");
    const { id } = await context.params;
    const lead = await getLeadById(id);
    if (!lead) return apiError("NOT_FOUND", "Lead not found.", 404);
    return apiOk(lead);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "leads:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateLeadSchema);
    const updated = await updateLead(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
