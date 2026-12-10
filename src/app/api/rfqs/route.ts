import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createRFQ, listRFQs } from "@/lib/services/rfq.service";
import type { RFQStatus } from "@/types/domain/rfq";

const createRFQSchema = z.object({
  requisitionId: z.string().trim().min(1),
  taxPercent: z.number().min(0).max(100).optional(),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "rfq:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listRFQs({
      search,
      projectId: searchParams.get("projectId") || undefined,
      status: (searchParams.get("status") as RFQStatus) || undefined,
      requisitionId: searchParams.get("requisitionId") || undefined,
      sortBy: (sortBy as "createdAt" | "updatedAt" | "status" | "rfqNumber") || "createdAt",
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
    const ctx = await requirePermission(req, "rfq:compare");
    const body = await parseJsonBody(req, createRFQSchema);
    const created = await createRFQ(body, { id: ctx.user.id, name: ctx.user.name });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
