import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getRequisitionById, updateRequisition } from "@/lib/services/requisitions.service";

const lineSchema = z.object({
  source: z.enum(["predefined", "additional"]),
  aceItemId: z.string().trim().optional(),
  description: z.string().trim().min(1),
  uom: z.string().trim().min(1),
  quantity: z.number().positive(),
  brand: z.string().trim().optional(),
});

const updateReqSchema = z.object({
  notes: z.string().trim().optional(),
  lines: z.array(lineSchema).min(1).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "requisitions:read");
    const { id } = await context.params;
    const item = await getRequisitionById(id);
    if (!item) return apiError("NOT_FOUND", "Requisition not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "requisitions:create");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateReqSchema);
    const updated = await updateRequisition(id, patch, { id: ctx.user.id, name: ctx.user.name });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
