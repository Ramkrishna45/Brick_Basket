import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { finalizeRFQ } from "@/lib/services/rfq.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "rfq:compare");
    const { id } = await context.params;
    const updated = await finalizeRFQ(id);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
