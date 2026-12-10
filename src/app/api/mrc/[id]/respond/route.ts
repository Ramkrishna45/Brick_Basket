import { z } from "zod";
import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getMRCById, respondToMRC } from "@/lib/services/mrc.service";

const respondSchema = z.object({
  decision: z.enum(["accepted", "declined"]),
  declineReason: z.string().trim().optional(),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "mrc:accept");
    const { id } = await context.params;
    const existing = await getMRCById(id, { excludeDrafts: isCustomerOnly(ctx) });
    if (!existing) return apiError("NOT_FOUND", "MRC not found.", 404);
    assertCustomerOwnsResource(ctx, existing.customerId);

    const { decision, declineReason } = await parseJsonBody(req, respondSchema);
    const updated = await respondToMRC(id, decision, declineReason);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
