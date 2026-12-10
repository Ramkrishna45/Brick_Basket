import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getWastageEntryById, updateWastageEntry } from "@/lib/services/wastage.service";

const STOCK_MATERIALS = [
  "cement",
  "sand",
  "aggregate",
  "tmt_steel",
  "bricks",
  "tiles",
  "pipes",
  "electrical_cable",
  "paint",
  "sanitary_fixtures",
  "other",
] as const;

const updateWastageSchema = z.object({
  material: z.enum(STOCK_MATERIALS).optional(),
  otherMaterialName: z.string().trim().optional(),
  uom: z.string().trim().min(1).optional(),
  quantity: z.number().positive().optional(),
  value: z.number().nonnegative().optional(),
  reason: z.string().trim().optional(),
  recordedAt: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "wastage:read");
    const { id } = await context.params;
    const item = await getWastageEntryById(id);
    if (!item) return apiError("NOT_FOUND", "Wastage entry not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "wastage:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateWastageSchema);
    const updated = await updateWastageEntry(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
