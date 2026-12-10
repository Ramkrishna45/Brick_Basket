import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listRequisitionAudit } from "@/lib/services/requisitions.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "requisitions:read");
    const { id } = await context.params;
    const audit = await listRequisitionAudit(id);
    return apiOk(audit);
  } catch (err) {
    return handleRouteError(err);
  }
}
