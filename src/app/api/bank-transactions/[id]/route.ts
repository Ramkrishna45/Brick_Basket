import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError, parseJsonBody } from "@/lib/server/http";
import { getBankTransactionById, updateBankTransaction } from "@/lib/services/finance.service";

const updateBankTxSchema = z.object({
  paymentId: z.string().min(1).optional(),
  partyOrVendorCode: z.string().min(1).max(120).optional(),
  paymentAmount: z.number().finite().positive().optional(),
  invoiceNumber: z.string().min(1).max(120).optional(),
  accountNumber: z.string().max(80).optional(),
  utrNumber: z.string().max(120).optional(),
  projectId: z.string().min(1).optional(),
  yearOfExecution: z.number().int().min(2000).max(2100).optional(),
  state: z.string().min(1).max(100).optional(),
  city: z.string().min(1).max(100).optional(),
  taxAmount: z.number().finite().nonnegative().optional(),
  tdsDetails: z.string().max(240).optional(),
  gstin: z.string().max(30).optional(),
  taxComponent: z.string().max(120).optional(),
  itcApplicable: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { id } = await context.params;
    const item = await getBankTransactionById(id);
    if (!item) throw new HttpServiceError("NOT_FOUND", "Bank transaction not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateBankTxSchema);
    const updated = await updateBankTransaction(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
