import { requireAnyPermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";
import { getMaterialReceiptSummary } from "@/lib/services/stock.service";
import type { StockMaterial } from "@/types/domain/stock-entry";

export async function GET(req: Request) {
  try {
    await requireAnyPermission(req, ["stock:read", "store_requisitions:read"]);
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const material = searchParams.get("material") as StockMaterial | null;

    if (!projectId || !material) {
      return apiError("BAD_REQUEST", "projectId and material are required.", 400);
    }

    const summary = await getMaterialReceiptSummary(projectId, material);
    return apiOk(summary);
  } catch (err) {
    return handleRouteError(err);
  }
}
