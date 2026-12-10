import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { submitStoreRequisition } from "@/lib/services/store-requisitions.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "store_requisitions:create");
    const { id } = await context.params;
    const updated = await submitStoreRequisition(id);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
