import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { addVendorDocument, listVendorDocuments } from "@/lib/services/vendors.service";

const vendorDocSchema = z.object({
  documentType: z.enum(["pan_card", "gstin_certificate", "msme_udyam_certificate", "other"]),
  label: z.string().trim().optional(),
  fileName: z.string().trim().min(1),
  fileType: z.string().trim().min(1),
  fileSizeBytes: z.number().int().nonnegative(),
  storageKey: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "vendors:read");
    const { id } = await context.params;
    const items = await listVendorDocuments(id);
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "vendors:write");
    const { id } = await context.params;
    const body = await parseJsonBody(req, vendorDocSchema);
    const created = await addVendorDocument(id, body, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
