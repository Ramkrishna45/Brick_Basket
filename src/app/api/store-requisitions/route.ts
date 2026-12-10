import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createStoreRequisition, listStoreRequisitions } from "@/lib/services/store-requisitions.service";
import type { StockMaterial } from "@/types/domain/stock-entry";
import type { StoreRequisitionStatus } from "@/types/domain/store-requisition";

const STOCK_MATERIALS = [
  "cement",
  "sand",
  "aggregate",
  "tmt_steel",
  "bricks",
  "tiles",
  "pipes",
  "electrical_cable",
  "paint",
  "sanitary_fixtures",
  "other",
] as const;

const createMRSchema = z.object({
  projectId: z.string().trim().min(1),
  requestDate: z.string().trim().min(1),
  material: z.enum(STOCK_MATERIALS),
  otherMaterialName: z.string().trim().optional(),
  uom: z.string().trim().min(1),
  requestedQuantity: z.number().positive(),
  remarks: z.string().trim().optional(),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "store_requisitions:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listStoreRequisitions({
      search,
      status: (searchParams.get("status") as StoreRequisitionStatus) || undefined,
      projectId: searchParams.get("projectId") || undefined,
      requestedBy: searchParams.get("requestedBy") || undefined,
      sortBy:
        (sortBy as "createdAt" | "updatedAt" | "status" | "requisitionNumber" | "requestDate") ||
        "createdAt",
      sortDir,
      page,
      pageSize,
    });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requirePermission(req, "store_requisitions:create");
    const body = await parseJsonBody(req, createMRSchema);
    const created = await createStoreRequisition(
      { ...body, material: body.material as StockMaterial },
      { id: ctx.user.id, name: ctx.user.name }
    );
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
