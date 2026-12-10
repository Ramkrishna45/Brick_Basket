import { requireAnyPermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";
import { getGRNLineItemById } from "@/lib/services/grn.service";

export async function GET(req: Request, context: { params: Promise<{ lineItemId: string }> }) {
  try {
    await requireAnyPermission(req, ["grn:read", "mrc:issue"]);
    const { lineItemId } = await context.params;
    const item = await getGRNLineItemById(lineItemId);
    if (!item) return apiError("NOT_FOUND", "GRN line item not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}
