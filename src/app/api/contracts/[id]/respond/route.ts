import { z } from "zod";
import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getContractById, respondToContract } from "@/lib/services/contracts.service";

const respondSchema = z.object({
  decision: z.enum(["accepted", "declined"]),
  declineReason: z.string().trim().optional(),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "contracts:accept");
    const { id } = await context.params;
    const existing = await getContractById(id, { excludeDrafts: isCustomerOnly(ctx) });
    if (!existing) return apiError("NOT_FOUND", "Contract not found.", 404);
    assertCustomerOwnsResource(ctx, existing.customerId);

    const { decision, declineReason } = await parseJsonBody(req, respondSchema);
    const updated = await respondToContract(id, decision, declineReason, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
