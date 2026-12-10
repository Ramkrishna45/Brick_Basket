import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiNoContent, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { removeRFQVendorQuote, setRFQVendorQuote } from "@/lib/services/rfq.service";

const quoteSchema = z.object({
  rate: z.number().nonnegative(),
  freight: z.number().nonnegative().optional(),
  loadingCharges: z.number().nonnegative().optional(),
  otherCharges: z.number().nonnegative().optional(),
  attachmentFileName: z.string().trim().optional(),
  attachmentFileType: z.string().trim().optional(),
  attachmentFileSizeBytes: z.number().int().nonnegative().optional(),
  attachmentStorageKey: z.string().trim().optional(),
});

export async function PUT(
  req: Request,
  context: { params: Promise<{ id: string; lineId: string; vendorId: string }> }
) {
  try {
    await requirePermission(req, "rfq:compare");
    const { id, lineId, vendorId } = await context.params;
    const body = await parseJsonBody(req, quoteSchema);
    const quote = await setRFQVendorQuote(id, lineId, vendorId, body);
    return apiOk(quote);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; lineId: string; vendorId: string }> }
) {
  try {
    await requirePermission(req, "rfq:compare");
    const { id, lineId, vendorId } = await context.params;
    await removeRFQVendorQuote(id, lineId, vendorId);
    return apiNoContent();
  } catch (err) {
    return handleRouteError(err);
  }
}
