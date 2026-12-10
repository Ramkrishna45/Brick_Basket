import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listRFQLines } from "@/lib/services/rfq.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "rfq:read");
    const { id } = await context.params;
    const lines = await listRFQLines(id);
    return apiOk(lines);
  } catch (err) {
    return handleRouteError(err);
  }
}
