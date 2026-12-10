import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getRFQById, updateRFQ } from "@/lib/services/rfq.service";

const updateRFQSchema = z.object({
  taxPercent: z.number().min(0).max(100).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "rfq:read");
    const { id } = await context.params;
    const item = await getRFQById(id);
    if (!item) return apiError("NOT_FOUND", "RFQ not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "rfq:compare");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateRFQSchema);
    const updated = await updateRFQ(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
