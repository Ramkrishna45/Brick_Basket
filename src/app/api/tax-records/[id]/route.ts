import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError, HttpServiceError, parseJsonBody } from "@/lib/server/http";
import { getTaxRecordById, updateTaxRecord } from "@/lib/services/finance.service";
import type { TaxRecordType } from "@/types/domain/tax-record";

const updateTaxRecordSchema = z.object({
  type: z.enum(["gst", "tds", "property", "cess", "other"]).optional(),
  name: z.string().min(1).max(200).optional(),
  authority: z.string().min(1).max(200).optional(),
  projectId: z.string().optional(),
  amount: z.number().finite().positive().optional(),
  dueDate: z.string().min(1).optional(),
  paidDate: z.string().optional(),
  referenceNumber: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:read");
    const { id } = await context.params;
    const item = await getTaxRecordById(id);
    if (!item) throw new HttpServiceError("NOT_FOUND", "Tax record not found.", 404);
    return apiOk(item);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "finance:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateTaxRecordSchema);
    const updated = await updateTaxRecord(id, {
      ...patch,
      type: patch.type as TaxRecordType | undefined,
    });
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
