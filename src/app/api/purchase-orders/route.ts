import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createPurchaseOrder, listPurchaseOrders } from "@/lib/services/purchase-orders.service";
import type { PurchaseOrderStatus } from "@/types/domain/purchase-order";

const createPOSchema = z.object({
  rfqId: z.string().trim().min(1),
  vendorId: z.string().trim().min(1),
  termsAndConditions: z.string().trim().optional(),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "po:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listPurchaseOrders({
      search,
      status: (searchParams.get("status") as PurchaseOrderStatus) || undefined,
      projectId: searchParams.get("projectId") || undefined,
      vendorId: searchParams.get("vendorId") || undefined,
      rfqId: searchParams.get("rfqId") || undefined,
      sortBy: (sortBy as "createdAt" | "updatedAt" | "status" | "poNumber") || "createdAt",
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
    const ctx = await requirePermission(req, "po:create");
    const body = await parseJsonBody(req, createPOSchema);
    const created = await createPurchaseOrder(body, { id: ctx.user.id, name: ctx.user.name });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
