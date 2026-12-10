import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { addVendorAssessment, listVendorAssessments } from "@/lib/services/vendors.service";

const assessmentSchema = z.object({
  quality: z.number().min(0).max(10),
  timelineAdherence: z.number().min(0).max(10),
  futureBusinessProbability: z.number().min(0).max(10),
  presentCapacity: z.number().min(0).max(10),
  notes: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "vendors:read");
    const { id } = await context.params;
    const items = await listVendorAssessments(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "vendors:assess");
    const { id } = await context.params;
    const body = await parseJsonBody(req, assessmentSchema);
    const created = await addVendorAssessment(id, body, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
