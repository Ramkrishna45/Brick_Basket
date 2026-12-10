import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError } from "@/lib/server/http";
import { getContractById, listContractAudit } from "@/lib/services/contracts.service";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "contracts:read");
    const { id } = await context.params;
    const existing = await getContractById(id, { excludeDrafts: isCustomerOnly(ctx) });
    if (!existing) return apiError("NOT_FOUND", "Contract not found.", 404);
    assertCustomerOwnsResource(ctx, existing.customerId);

    const audit = await listContractAudit(id);
    return apiOk(audit);
  } catch (err) {
    return handleRouteError(err);
  }
}
