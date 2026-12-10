import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { decideStoreRequisition } from "@/lib/services/store-requisitions.service";

const decideMRSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  approvedIssuedQuantity: z.number().positive().optional(),
  storeRemarks: z.string().trim().optional(),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "store_requisitions:action");
    const { id } = await context.params;
    const body = await parseJsonBody(req, decideMRSchema);
    const updated = await decideStoreRequisition(id, body.decision, {
      approvedIssuedQuantity: body.approvedIssuedQuantity,
      storeRemarks: body.storeRemarks,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
