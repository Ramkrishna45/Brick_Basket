import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getACEItemById, updateACEItem } from "@/lib/services/ace.service";

const updateACESchema = z.object({
  category: z
    .enum([
      "civil",
      "electrical",
      "plumbing_sanitary",
      "mechanical",
      "finishing",
      "labour",
      "design_consultancy",
      "other",
    ])
    .optional(),
  itemDescription: z.string().trim().min(1).optional(),
  uom: z
    .enum(["kg", "sq_ft", "nos", "meter", "mt", "sq_mt", "bag_50kg", "cu_ft", "litre", "nos_1000"])
    .optional(),
  rate: z.number().nonnegative().optional(),
  notes: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "ace:read");
    const { id } = await context.params;
    const item = await getACEItemById(id);
    if (!item) return apiError("NOT_FOUND", "ACE item not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "ace:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateACESchema);
    const updated = await updateACEItem(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
