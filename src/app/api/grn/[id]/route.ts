import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getGRNById, updateGRN } from "@/lib/services/grn.service";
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

const updateGRNSchema = z.object({
  receivedAt: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  lines: z.array(lineSchema).min(1).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "grn:read");
    const { id } = await context.params;
    const item = await getGRNById(id);
    if (!item) return apiError("NOT_FOUND", "GRN not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "grn:create");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateGRNSchema);
    const updated = await updateGRN(id, {
      ...patch,
      lines: patch.lines?.map((l) => ({
        ...l,
        stockMaterial: l.stockMaterial as StockMaterial | undefined,
      })),
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
