import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiCreated, apiList, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createCostEntry, listCostEntries } from "@/lib/services/finance.service";
import type { ContractCategory } from "@/types/domain/contract";
import type { CostListParams } from "@/lib/api/adapters/cost-adapter";

const createCostSchema = z.object({
  projectId: z.string().min(1),
  category: z.string().min(1),
  budgetAmount: z.number().finite().nonnegative(),
  actualAmount: z.number().finite().nonnegative(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);
    const rawSortDir = searchParams.get("sortDir");
    const sortDir = rawSortDir === "asc" || rawSortDir === "desc" ? rawSortDir : undefined;

    const result = await listCostEntries({
      page,
      pageSize,
      search,
      projectId: searchParams.get("projectId") || undefined,
      category: (searchParams.get("category") as ContractCategory) || undefined,
      sortBy: (sortBy as CostListParams["sortBy"]) || undefined,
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
    const body = await parseJsonBody(req, createCostSchema);
    const created = await createCostEntry({
      ...body,
      category: body.category as ContractCategory,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
