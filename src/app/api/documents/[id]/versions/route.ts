import { z } from "zod";
import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiCreated, apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import {
  getDocumentById,
  listDocumentVersions,
  uploadDocumentVersion,
} from "@/lib/services/documents.service";

const newVersionSchema = z.object({
  fileName: z.string().trim().min(1),
  fileType: z.string().trim().min(1),
  fileSizeBytes: z.number().int().nonnegative(),
  storageKey: z.string().trim().optional(),
  note: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "documents:read");
    const { id } = await context.params;
    const doc = await getDocumentById(id);
    if (!doc) return apiError("NOT_FOUND", "Document not found.", 404);
    if (isCustomerOnly(ctx)) {
      if (!doc.visibleToCustomer) return apiError("NOT_FOUND", "Document not found.", 404);
      assertCustomerOwnsResource(ctx, doc.contract.customerId);
    }
    const versions = await listDocumentVersions(id);
    return apiOk(versions);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "documents:write");
    const { id } = await context.params;
    const body = await parseJsonBody(req, newVersionSchema);
    const updated = await uploadDocumentVersion(id, body, {
      id: ctx.user.id,
      name: ctx.user.name,
    });
    return apiCreated(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
