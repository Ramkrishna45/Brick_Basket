import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError, parseJsonBody } from "@/lib/server/http";
import { getCostEntryById, updateCostEntry } from "@/lib/services/finance.service";

const updateCostSchema = z.object({
  budgetAmount: z.number().finite().nonnegative().optional(),
  actualAmount: z.number().finite().nonnegative().optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { id } = await context.params;
    const item = await getCostEntryById(id);
    if (!item) throw new HttpServiceError("NOT_FOUND", "Cost entry not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateCostSchema);
    const updated = await updateCostEntry(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
