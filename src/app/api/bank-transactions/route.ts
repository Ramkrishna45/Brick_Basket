import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiCreated, apiList, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createBankTransaction, listBankTransactions } from "@/lib/services/finance.service";
import type { BankTransactionListParams } from "@/lib/api/adapters/bank-adapter";

const createBankTxSchema = z.object({
  paymentId: z.string().min(1).optional(),
  partyOrVendorCode: z.string().min(1).max(120),
  paymentAmount: z.number().finite().positive(),
  invoiceNumber: z.string().min(1).max(120),
  accountNumber: z.string().max(80).optional(),
  utrNumber: z.string().max(120).optional(),
  projectId: z.string().min(1),
  yearOfExecution: z.number().int().min(2000).max(2100),
  state: z.string().min(1).max(100),
  city: z.string().min(1).max(100),
  taxAmount: z.number().finite().nonnegative(),
  tdsDetails: z.string().max(240).optional(),
  gstin: z.string().max(30).optional(),
  taxComponent: z.string().max(120).optional(),
  itcApplicable: z.boolean(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);
    const rawSortDir = searchParams.get("sortDir");
    const sortDir = rawSortDir === "asc" || rawSortDir === "desc" ? rawSortDir : undefined;
    const rawYear = searchParams.get("yearOfExecution");
    const yearOfExecution = rawYear && Number.isFinite(Number(rawYear)) ? Number(rawYear) : undefined;

    const result = await listBankTransactions({
      page,
      pageSize,
      search,
      projectId: searchParams.get("projectId") || undefined,
      yearOfExecution,
      sortBy: (sortBy as BankTransactionListParams["sortBy"]) || undefined,
      sortDir,
    });
    return apiList(result.items, result.total, result.page, result.pageSize);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireStaffPermission(req, "finance:write");
    const body = await parseJsonBody(req, createBankTxSchema);
    const created = await createBankTransaction(body);
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
