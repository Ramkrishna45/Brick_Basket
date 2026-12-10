import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError, parseJsonBody } from "@/lib/server/http";
import { getFixedAssetById, updateFixedAsset } from "@/lib/services/finance.service";
import type { FixedAssetCategory, FixedAssetStatus } from "@/types/domain/fixed-asset";

const updateFixedAssetSchema = z.object({
  assetName: z.string().min(1).max(200).optional(),
  category: z.enum(["machinery", "equipment", "vehicles", "it", "furniture", "other"]).optional(),
  value: z.number().finite().positive().optional(),
  purchaseDate: z.string().min(1).optional(),
  vendorId: z.string().optional(),
  projectId: z.string().optional(),
  serialNumber: z.string().max(120).optional(),
  status: z.enum(["active", "disposed"]).optional(),
  disposedAt: z.string().optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { id } = await context.params;
    const item = await getFixedAssetById(id);
    if (!item) throw new HttpServiceError("NOT_FOUND", "Fixed asset not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateFixedAssetSchema);
    const updated = await updateFixedAsset(id, {
      ...patch,
      category: patch.category as FixedAssetCategory | undefined,
      status: patch.status as FixedAssetStatus | undefined,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
