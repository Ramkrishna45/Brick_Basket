import { requireAuth } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { getNotificationsForContext } from "@/lib/services/aggregates.service";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const items = await getNotificationsForContext(ctx);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
