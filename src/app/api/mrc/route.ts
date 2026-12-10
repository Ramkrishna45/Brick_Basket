import { z } from "zod";
import {
  isCustomerOnly,
  requirePermission,
  resolveScopedCustomerFilter,
} from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createMRC, listMRCs } from "@/lib/services/mrc.service";
import type { MRCStatus } from "@/types/domain/mrc";

const mrcLineSchema = z.discriminatedUnion("source", [
  z.object({
    source: z.literal("grn"),
    grnLineItemId: z.string().trim().min(1),
    quantity: z.number().positive(),
    warrantyTerms: z.string().trim().optional(),
  }),
  z.object({
    source: z.literal("manual"),
    description: z.string().trim().min(1),
    uom: z.string().trim().min(1),
    quantity: z.number().positive(),
    make: z.string().trim().min(1),
    warrantyTerms: z.string().trim().optional(),
  }),
]);

const createMRCSchema = z.object({
  customerId: z.string().trim().min(1),
  projectId: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  lines: z.array(mrcLineSchema).min(1),
});

export async function GET(req: Request) {
  try {
    const ctx = await requirePermission(req, "mrc:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const customerOnly = isCustomerOnly(ctx);
    const customerId = resolveScopedCustomerFilter(ctx, searchParams.get("customerId"));

    const result = await listMRCs(
      {
        search,
        status: (searchParams.get("status") as MRCStatus) || undefined,
        customerId,
        projectId: searchParams.get("projectId") || undefined,
        sortBy: (sortBy as "createdAt" | "updatedAt" | "status" | "mrcNumber") || "createdAt",
        sortDir,
        page,
        pageSize,
      },
      { excludeDrafts: customerOnly }
    );
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requirePermission(req, "mrc:issue");
    const body = await parseJsonBody(req, createMRCSchema);
    const created = await createMRC(body);
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
