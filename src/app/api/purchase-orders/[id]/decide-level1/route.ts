import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { decidePurchaseOrderLevel } from "@/lib/services/purchase-orders.service";

const decideSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  comment: z.string().trim().optional(),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "po:approve:level1");
    const { id } = await context.params;
    const { decision, comment } = await parseJsonBody(req, decideSchema);
    const updated = await decidePurchaseOrderLevel(id, 1, decision, comment, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
