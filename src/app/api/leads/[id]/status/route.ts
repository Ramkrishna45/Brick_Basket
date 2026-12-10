import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { transitionLeadStatus } from "@/lib/services/leads.service";

const statusSchema = z.object({
  status: z.enum(["new", "contacted", "qualified", "converted", "lost"]),
});

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "leads:write");
    const { id } = await context.params;
    const { status } = await parseJsonBody(req, statusSchema);
    const updated = await transitionLeadStatus(id, status, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
