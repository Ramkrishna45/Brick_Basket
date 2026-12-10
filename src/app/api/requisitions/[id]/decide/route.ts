import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { decideRequisition } from "@/lib/services/requisitions.service";

const decideSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  rejectReason: z.string().trim().optional(),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "requisitions:approve");
    const { id } = await context.params;
    const { decision, rejectReason } = await parseJsonBody(req, decideSchema);
    const updated = await decideRequisition(id, decision, rejectReason, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
