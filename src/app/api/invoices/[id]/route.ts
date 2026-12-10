import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError, parseJsonBody } from "@/lib/server/http";
import { getInvoiceById, updateInvoice } from "@/lib/services/finance.service";

const updateInvoiceSchema = z.object({
  invoiceNumber: z.string().min(1).max(120).optional(),
  invoiceDate: z.string().min(1).optional(),
  invoiceAmount: z.number().finite().positive().optional(),
  invoiceCopyFileName: z.string().max(260).optional(),
  invoiceCopyFileSizeBytes: z.number().int().nonnegative().optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { id } = await context.params;
    const item = await getInvoiceById(id);
    if (!item) throw new HttpServiceError("NOT_FOUND", "Invoice not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateInvoiceSchema);
    const updated = await updateInvoice(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
