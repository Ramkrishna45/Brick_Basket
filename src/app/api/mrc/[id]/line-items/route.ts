import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";
import { getMRCById, listMRCLineItems } from "@/lib/services/mrc.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "mrc:read");
    const { id } = await context.params;
    const mrc = await getMRCById(id, { excludeDrafts: isCustomerOnly(ctx) });
    if (!mrc) return apiError("NOT_FOUND", "MRC not found.", 404);
    assertCustomerOwnsResource(ctx, mrc.customerId);

    const items = await listMRCLineItems(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
