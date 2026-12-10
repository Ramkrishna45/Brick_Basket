import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listRequisitionLines } from "@/lib/services/requisitions.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "requisitions:read");
    const { id } = await context.params;
    const lines = await listRequisitionLines(id);
    return apiOk(lines);
  } catch (err) {
    return handleRouteError(err);
  }
}
