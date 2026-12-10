import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiCreated, apiList, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createInvoice, listInvoices } from "@/lib/services/finance.service";
import type { InvoiceListParams } from "@/lib/api/adapters/invoices-adapter";

const createInvoiceSchema = z.object({
  purchaseOrderId: z.string().min(1),
  invoiceNumber: z.string().min(1).max(120),
  invoiceDate: z.string().min(1),
  invoiceAmount: z.number().finite().positive(),
  invoiceCopyFileName: z.string().max(260).optional(),
  invoiceCopyFileSizeBytes: z.number().int().nonnegative().optional(),
  invoiceCopyStorageKey: z.string().max(500).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);
    const rawSortDir = searchParams.get("sortDir");
    const sortDir = rawSortDir === "asc" || rawSortDir === "desc" ? rawSortDir : undefined;

    const result = await listInvoices({
      page,
      pageSize,
      search,
      projectId: searchParams.get("projectId") || undefined,
      vendorId: searchParams.get("vendorId") || undefined,
      purchaseOrderId: searchParams.get("purchaseOrderId") || undefined,
      sortBy: (sortBy as InvoiceListParams["sortBy"]) || undefined,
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
    const body = await parseJsonBody(req, createInvoiceSchema);
    const created = await createInvoice(body);
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
