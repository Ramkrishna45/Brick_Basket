import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { updateBoqRateItem } from "@/lib/services/boq-rates.service";

const updateBoqSchema = z.object({
  qtyPerSqft: z.number().finite().positive().optional(),
  rationale: z.string().max(1000).optional(),
  ratePerUnit: z
    .object({
      essential: z.number().finite().nonnegative().optional(),
      smart: z.number().finite().nonnegative().optional(),
      premium: z.number().finite().nonnegative().optional(),
      signature: z.number().finite().nonnegative().optional(),
    })
    .optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "pricing_content:manage");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateBoqSchema);
    const updated = await updateBoqRateItem(id, patch, { name: ctx.user.name });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
