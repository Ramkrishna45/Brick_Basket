import { requireAnyPermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";
import { getStockTrace } from "@/lib/services/stock.service";
import type { StockMaterial } from "@/types/domain/stock-entry";

export async function GET(req: Request) {
  try {
    await requireAnyPermission(req, ["stock:read", "store_requisitions:read"]);
    const { searchParams } = new URL(req.url);
    const projectId = searchParams.get("projectId");
    const material = searchParams.get("material") as StockMaterial | null;
    const date = searchParams.get("date");

    if (!projectId || !material || !date) {
      return apiError("BAD_REQUEST", "projectId, material, and date are required.", 400);
    }

    const trace = await getStockTrace(projectId, material, date);
    return apiOk(trace);
  } catch (err) {
    return handleRouteError(err);
  }
}
