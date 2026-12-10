import { z } from "zod";
import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import {
  getDocumentById,
  mapDocument,
  updateDocument,
} from "@/lib/services/documents.service";

const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).optional(),
  visibleToCustomer: z.boolean().optional(),
  warrantyItem: z.string().trim().optional(),
  warrantyExpiresAt: z.string().trim().optional(),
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
    return apiOk(mapDocument(doc));
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "documents:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateDocumentSchema);
    const updated = await updateDocument(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
