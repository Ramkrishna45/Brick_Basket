import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { sendContractForAcceptance } from "@/lib/services/contracts.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "contracts:send_for_acceptance");
    const { id } = await context.params;
    const updated = await sendContractForAcceptance(id, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
