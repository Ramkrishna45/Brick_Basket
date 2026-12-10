import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { submitRequisition } from "@/lib/services/requisitions.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "requisitions:create");
    const { id } = await context.params;
    const updated = await submitRequisition(id, { id: ctx.user.id, name: ctx.user.name });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
