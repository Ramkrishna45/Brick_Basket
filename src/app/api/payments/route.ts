import { z } from "zod";
import {
  isCustomerOnly,
  requirePermission,
  resolveScopedCustomerFilter,
} from "@/lib/server/auth";
import { apiCreated, apiList, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createPayment, listPayments } from "@/lib/services/finance.service";
import type { PaymentDirection, PaymentMode } from "@/types/domain/payment";
import type { PaymentListParams } from "@/lib/api/adapters/payments-adapter";

const createPaymentSchema = z.object({
  direction: z.enum(["payment", "receipt"]),
  projectId: z.string().min(1),
  invoiceId: z.string().min(1).optional(),
  contractId: z.string().min(1).optional(),
  amount: z.number().finite().positive(),
  paymentDate: z.string().min(1),
  mode: z.enum(["bank_transfer", "cheque", "upi", "cash"]),
  referenceNumber: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request) {
  try {
    const ctx = await requirePermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);
    const rawSortDir = searchParams.get("sortDir");
    const sortDir = rawSortDir === "asc" || rawSortDir === "desc" ? rawSortDir : undefined;

    const scopedCustomerId = resolveScopedCustomerFilter(ctx, searchParams.get("customerId"));
    const requestedDirection = searchParams.get("direction") as PaymentDirection | null;
    const direction: PaymentDirection | undefined = isCustomerOnly(ctx)
      ? "receipt"
      : requestedDirection || undefined;

    const result = await listPayments({
      page,
      pageSize,
      search,
      direction,
      projectId: searchParams.get("projectId") || undefined,
      invoiceId: searchParams.get("invoiceId") || undefined,
      contractId: searchParams.get("contractId") || undefined,
      customerId: scopedCustomerId,
      sortBy: (sortBy as PaymentListParams["sortBy"]) || undefined,
      sortDir,
    });
    return apiList(result.items, result.total, result.page, result.pageSize);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requirePermission(req, "finance:write");
    const body = await parseJsonBody(req, createPaymentSchema);
    const idempotencyKey = req.headers.get("Idempotency-Key")?.trim() || undefined;
    const created = await createPayment({
      ...body,
      mode: body.mode as PaymentMode,
      idempotencyKey,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
