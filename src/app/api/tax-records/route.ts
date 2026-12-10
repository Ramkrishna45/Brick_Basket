import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiCreated, apiList, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createTaxRecord, listTaxRecords } from "@/lib/services/finance.service";
import type { TaxRecordType } from "@/types/domain/tax-record";
import type { TaxRecordListParams } from "@/lib/api/adapters/tax-records-adapter";

const createTaxRecordSchema = z.object({
  type: z.enum(["gst", "tds", "property", "cess", "other"]),
  name: z.string().min(1).max(200),
  authority: z.string().min(1).max(200),
  projectId: z.string().min(1).optional(),
  amount: z.number().finite().positive(),
  dueDate: z.string().min(1),
  paidDate: z.string().optional(),
  referenceNumber: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);
    const rawSortDir = searchParams.get("sortDir");
    const sortDir = rawSortDir === "asc" || rawSortDir === "desc" ? rawSortDir : undefined;

    const result = await listTaxRecords({
      page,
      pageSize,
      search,
      type: (searchParams.get("type") as TaxRecordType) || undefined,
      projectId: searchParams.get("projectId") || undefined,
      sortBy: (sortBy as TaxRecordListParams["sortBy"]) || undefined,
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
    const body = await parseJsonBody(req, createTaxRecordSchema);
    const created = await createTaxRecord({
      ...body,
      type: body.type as TaxRecordType,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
