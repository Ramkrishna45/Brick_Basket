import { requireAuth, resolveScopedCustomerFilter } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listProjects } from "@/lib/services/projects.service";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const requestedCustomerId = searchParams.get("customerId");
    const customerId = resolveScopedCustomerFilter(ctx, requestedCustomerId);

    const projects = await listProjects(customerId);
    return apiOk(projects);
  } catch (err) {
    return handleRouteError(err);
  }
}
