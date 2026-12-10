import { z } from "zod";
import { assertCustomerOwnsResource, requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError, parseJsonBody } from "@/lib/server/http";
import { getPaymentById, updatePayment } from "@/lib/services/finance.service";
import type { PaymentMode } from "@/types/domain/payment";

const updatePaymentSchema = z.object({
  amount: z.number().finite().positive().optional(),
  paymentDate: z.string().min(1).optional(),
  mode: z.enum(["bank_transfer", "cheque", "upi", "cash"]).optional(),
  referenceNumber: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "finance:read");
    const { id } = await context.params;
    const item = await getPaymentById(id);
    if (!item) throw new HttpServiceError("NOT_FOUND", "Payment not found.", 404);
    assertCustomerOwnsResource(ctx, item.customerId);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "finance:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updatePaymentSchema);
    const updated = await updatePayment(id, {
      ...patch,
      mode: patch.mode as PaymentMode | undefined,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
