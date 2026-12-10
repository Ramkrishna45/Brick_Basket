import { getAuthenticatedContext, toSessionResponse } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";

export async function GET(req: Request) {
  try {
    const ctx = await getAuthenticatedContext(req);
    if (!ctx) {
      return apiError("UNAUTHORIZED", "Not authenticated.", 401);
    }
    return apiOk(toSessionResponse(ctx));
  } catch (err) {
    return handleRouteError(err);
  }
}
