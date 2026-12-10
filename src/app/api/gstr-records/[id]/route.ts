import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError, parseJsonBody } from "@/lib/server/http";
import { getGSTRRecordById, updateGSTRRecord } from "@/lib/services/finance.service";

const updateGstrSchema = z.object({
  period: z.string().min(1).max(32).optional(),
  taxableValue: z.number().finite().nonnegative().optional(),
  taxAmount: z.number().finite().nonnegative().optional(),
  gstin: z.string().max(30).optional(),
  invoiceReference: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { id } = await context.params;
    const item = await getGSTRRecordById(id);
    if (!item) throw new HttpServiceError("NOT_FOUND", "GSTR record not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateGstrSchema);
    const updated = await updateGSTRRecord(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
