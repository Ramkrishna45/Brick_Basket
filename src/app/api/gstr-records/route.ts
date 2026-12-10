import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiCreated, apiList, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createGSTRRecord, listGSTRRecords } from "@/lib/services/finance.service";
import type { GSTRRecordType } from "@/types/domain/gstr-record";
import type { GSTRListParams } from "@/lib/api/adapters/gstr-adapter";

const createGstrSchema = z.object({
  type: z.enum(["purchase", "sales"]),
  period: z.string().min(1).max(32),
  projectId: z.string().optional(),
  grnId: z.string().optional(),
  contractId: z.string().optional(),
  saleDescription: z.string().max(500).optional(),
  gstin: z.string().max(30).optional(),
  taxableValue: z.number().finite().nonnegative(),
  taxAmount: z.number().finite().nonnegative(),
  invoiceReference: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);
    const rawSortDir = searchParams.get("sortDir");
    const sortDir = rawSortDir === "asc" || rawSortDir === "desc" ? rawSortDir : undefined;

    const result = await listGSTRRecords({
      page,
      pageSize,
      search,
      type: (searchParams.get("type") as GSTRRecordType) || undefined,
      projectId: searchParams.get("projectId") || undefined,
      period: searchParams.get("period") || undefined,
      sortBy: (sortBy as GSTRListParams["sortBy"]) || undefined,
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
    const body = await parseJsonBody(req, createGstrSchema);
    const created = await createGSTRRecord({
      ...body,
      type: body.type as GSTRRecordType,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
