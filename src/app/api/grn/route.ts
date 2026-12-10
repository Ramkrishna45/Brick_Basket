import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createGRN, listGRNs } from "@/lib/services/grn.service";
import type { StockMaterial } from "@/types/domain/stock-entry";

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

const lineSchema = z.object({
  purchaseOrderLineItemId: z.string().trim().min(1),
  receivedQuantity: z.number().positive(),
  brand: z.string().trim().optional(),
  warrantyCertificateNumber: z.string().trim().optional(),
  stockMaterial: z.enum(STOCK_MATERIALS).optional(),
});

const createGRNSchema = z.object({
  purchaseOrderId: z.string().trim().min(1),
  receivedAt: z.string().trim().min(1),
  notes: z.string().trim().optional(),
  lines: z.array(lineSchema).min(1),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "grn:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listGRNs({
      search,
      projectId: searchParams.get("projectId") || undefined,
      vendorId: searchParams.get("vendorId") || undefined,
      purchaseOrderId: searchParams.get("purchaseOrderId") || undefined,
      sortBy: (sortBy as "createdAt" | "updatedAt" | "receivedAt" | "grnNumber") || "createdAt",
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
    const ctx = await requirePermission(req, "grn:create");
    const body = await parseJsonBody(req, createGRNSchema);
    const created = await createGRN(
      {
        ...body,
        lines: body.lines.map((l) => ({
          ...l,
          stockMaterial: l.stockMaterial as StockMaterial | undefined,
        })),
      },
      { id: ctx.user.id, name: ctx.user.name }
    );
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
