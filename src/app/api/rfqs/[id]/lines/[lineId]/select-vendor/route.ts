import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { selectRFQVendor } from "@/lib/services/rfq.service";

const selectVendorSchema = z.object({
  vendorId: z.string().trim().nullable(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; lineId: string }> }
) {
  try {
    await requirePermission(req, "rfq:compare");
    const { id, lineId } = await context.params;
    const { vendorId } = await parseJsonBody(req, selectVendorSchema);
    const line = await selectRFQVendor(id, lineId, vendorId);
    return apiOk(line);
  } catch (err) {
    return handleRouteError(err);
  }
}
