import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getDPRById, updateDPR } from "@/lib/services/dpr.service";

const manpowerSchema = z.object({
  category: z.enum([
    "civil_mason",
    "carpenter",
    "bar_bender",
    "plumber",
    "electrician",
    "painter",
    "tile_masonry_finishing",
    "other",
  ]),
  skilled: z.number().int().nonnegative(),
  unskilled: z.number().int().nonnegative(),
  agency: z.string().trim().optional(),
});

const workItemSchema = z.object({
  workItemMasterId: z.string().trim().min(1),
  otherDescription: z.string().trim().optional(),
  otherUom: z.string().trim().optional(),
  location: z.string().trim().optional(),
  plannedQty: z.number().nonnegative(),
  todayQty: z.number().nonnegative(),
  remarks: z.string().trim().optional(),
  scheduleActivityId: z.string().trim().nullable().optional(),
});

const updateDPRSchema = z.object({
  reportDate: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  manpower: z.array(manpowerSchema).optional(),
  workItems: z.array(workItemSchema).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "dpr:read");
    const { id } = await context.params;
    const item = await getDPRById(id);
    if (!item) return apiError("NOT_FOUND", "DPR not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "dpr:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateDPRSchema);
    const updated = await updateDPR(id, patch, { id: ctx.user.id, name: ctx.user.name });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
