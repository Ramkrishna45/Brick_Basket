import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { withdrawMRC } from "@/lib/services/mrc.service";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "mrc:issue");
    const { id } = await context.params;
    const updated = await withdrawMRC(id);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
