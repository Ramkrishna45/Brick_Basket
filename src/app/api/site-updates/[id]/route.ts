import { z } from "zod";
import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import {
  getSiteUpdateById,
  mapSiteUpdate,
  updateSiteUpdate,
} from "@/lib/services/site-updates.service";

const updateSiteUpdateSchema = z.object({
  updateDate: z.string().trim().optional(),
  remarks: z.string().trim().min(1).optional(),
  relatedWorkItem: z.string().trim().optional(),
  visibleToCustomer: z.boolean().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "site_updates:read");
    const { id } = await context.params;
    const item = await getSiteUpdateById(id);
    if (!item) return apiError("NOT_FOUND", "Site update not found.", 404);
    if (isCustomerOnly(ctx)) {
      if (!item.visibleToCustomer) return apiError("NOT_FOUND", "Site update not found.", 404);
      assertCustomerOwnsResource(ctx, item.project.customerId);
    }
    return apiOk(mapSiteUpdate(item));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "site_updates:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateSiteUpdateSchema);
    const updated = await updateSiteUpdate(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
