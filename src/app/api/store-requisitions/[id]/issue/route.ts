import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { issueStoreRequisition } from "@/lib/services/store-requisitions.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "store_requisitions:action");
    const { id } = await context.params;
    const updated = await issueStoreRequisition(id, { id: ctx.user.id, name: ctx.user.name });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
