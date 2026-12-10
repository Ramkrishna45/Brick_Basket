import { apiOk, handleRouteError } from "@/lib/server/http";
import { listBoqRateItems } from "@/lib/services/boq-rates.service";

export async function GET() {
  try {
    const items = await listBoqRateItems();
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
