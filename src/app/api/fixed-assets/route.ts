import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiCreated, apiList, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createFixedAsset, listFixedAssets } from "@/lib/services/finance.service";
import type { FixedAssetCategory, FixedAssetStatus } from "@/types/domain/fixed-asset";
import type { FixedAssetListParams } from "@/lib/api/adapters/fixed-assets-adapter";

const createFixedAssetSchema = z.object({
  assetName: z.string().min(1).max(200),
  category: z.enum(["machinery", "equipment", "vehicles", "it", "furniture", "other"]),
  value: z.number().finite().positive(),
  purchaseDate: z.string().min(1),
  vendorId: z.string().optional(),
  projectId: z.string().optional(),
  serialNumber: z.string().max(120).optional(),
  status: z.enum(["active", "disposed"]).optional(),
  disposedAt: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, search } = parsePagination(searchParams);
    const rawSortDir = searchParams.get("sortDir");
    const sortDir = rawSortDir === "asc" || rawSortDir === "desc" ? rawSortDir : undefined;

    const result = await listFixedAssets({
      page,
      pageSize,
      search,
      category: (searchParams.get("category") as FixedAssetCategory) || undefined,
      projectId: searchParams.get("projectId") || undefined,
      sortBy: (sortBy as FixedAssetListParams["sortBy"]) || undefined,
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
    const body = await parseJsonBody(req, createFixedAssetSchema);
    const created = await createFixedAsset({
      ...body,
      category: body.category as FixedAssetCategory,
      status: (body.status ?? "active") as FixedAssetStatus,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
