import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listRFQVendorQuotes } from "@/lib/services/rfq.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "rfq:read");
    const { id } = await context.params;
    const quotes = await listRFQVendorQuotes(id);
    return apiOk(quotes);
  } catch (err) {
    return handleRouteError(err);
  }
}
