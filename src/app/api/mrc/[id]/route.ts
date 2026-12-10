import { z } from "zod";
import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getMRCById, updateMRC } from "@/lib/services/mrc.service";

const mrcLineSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("grn"),
    grnLineItemId: z.string().trim().min(1),
    quantity: z.number().positive(),
    warrantyTerms: z.string().trim().optional(),
  }),
  z.object({
    source: z.literal("manual"),
    description: z.string().trim().min(1),
    uom: z.string().trim().min(1),
    quantity: z.number().positive(),
    make: z.string().trim().min(1),
    warrantyTerms: z.string().trim().optional(),
  }),
]);

const updateMRCSchema = z.object({
  notes: z.string().trim().optional(),
  lines: z.array(mrcLineSchema).min(1).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "mrc:read");
    const { id } = await context.params;
    const mrc = await getMRCById(id, { excludeDrafts: isCustomerOnly(ctx) });
    if (!mrc) return apiError("NOT_FOUND", "MRC not found.", 404);
    assertCustomerOwnsResource(ctx, mrc.customerId);
    return apiOk(mrc);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "mrc:issue");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateMRCSchema);
    const updated = await updateMRC(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
