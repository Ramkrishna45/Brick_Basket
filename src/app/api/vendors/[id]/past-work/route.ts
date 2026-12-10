import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { addVendorPastWork, listVendorPastWork } from "@/lib/services/vendors.service";

const pastWorkSchema = z.object({
  projectId: z.string().trim().optional(),
  description: z.string().trim().min(1),
  value: z.number().nonnegative(),
  status: z.enum(["completed", "in_progress"]),
  completedAt: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "vendors:read");
    const { id } = await context.params;
    const items = await listVendorPastWork(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "vendors:write");
    const { id } = await context.params;
    const body = await parseJsonBody(req, pastWorkSchema);
    const created = await addVendorPastWork(id, body);
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
