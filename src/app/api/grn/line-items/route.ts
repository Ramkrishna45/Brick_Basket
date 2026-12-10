import { requireAnyPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listAllGRNLineItems } from "@/lib/services/grn.service";

export async function GET(req: Request) {
  try {
    await requireAnyPermission(req, ["grn:read", "mrc:issue"]);
    const items = await listAllGRNLineItems();
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}
