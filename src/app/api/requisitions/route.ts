import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createRequisition, listRequisitions } from "@/lib/services/requisitions.service";
import type { PurchaseRequisitionStatus } from "@/types/domain/requisition";

const lineSchema = z.object({
  source: z.enum(["predefined", "additional"]),
  aceItemId: z.string().trim().optional(),
  description: z.string().trim().min(1),
  uom: z.string().trim().min(1),
  quantity: z.number().positive(),
  brand: z.string().trim().optional(),
});

const createReqSchema = z.object({
  projectId: z.string().trim().min(1),
  notes: z.string().trim().optional(),
  lines: z.array(lineSchema).min(1),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "requisitions:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listRequisitions({
      search,
      status: (searchParams.get("status") as PurchaseRequisitionStatus) || undefined,
      projectId: searchParams.get("projectId") || undefined,
      requestedBy: searchParams.get("requestedBy") || undefined,
      sortBy: (sortBy as "createdAt" | "updatedAt" | "status" | "requisitionNumber") || "createdAt",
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
    const ctx = await requirePermission(req, "requisitions:create");
    const body = await parseJsonBody(req, createReqSchema);
    const created = await createRequisition(body, { id: ctx.user.id, name: ctx.user.name });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
