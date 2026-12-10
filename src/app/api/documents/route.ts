import { z } from "zod";
import {
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createDocument, listDocuments } from "@/lib/services/documents.service";
import type { ContractCategoryType } from "@/types/domain/contract";
import type { DocumentCategory } from "@/types/domain/document";

const createDocumentSchema = z.object({
  title: z.string().trim().min(1, "Document title is required"),
  category: z.enum([
    "finalized_drawing",
    "layout_2d",
    "layout_3d",
    "material_test_certificate",
    "warranty_tax_invoice",
    "warranted_goods_certificate",
  ]),
  contractId: z.string().trim().min(1, "Contract is required"),
  projectId: z.string().trim().optional(),
  fileName: z.string().trim().min(1),
  fileType: z.string().trim().min(1),
  fileSizeBytes: z.number().int().nonnegative(),
  storageKey: z.string().trim().optional(),
  visibleToCustomer: z.boolean().default(true),
  warrantyItem: z.string().trim().optional(),
  warrantyExpiresAt: z.string().trim().optional(),
});

export async function GET(req: Request) {
  try {
    const ctx = await requirePermission(req, "documents:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const visibleParam = searchParams.get("visibleToCustomer");
    const visibleToCustomer =
      visibleParam === "true" ? true : visibleParam === "false" ? false : undefined;

    const scopedCustomerId = isCustomerOnly(ctx) ? (ctx.customerId ?? ctx.user.id) : undefined;

    const result = await listDocuments(
      {
        search,
        category: (searchParams.get("category") as DocumentCategory) || undefined,
        contractId: searchParams.get("contractId") || undefined,
        projectId: searchParams.get("projectId") || undefined,
        city: searchParams.get("city") || undefined,
        contractCategory: (searchParams.get("contractCategory") as ContractCategoryType) || undefined,
        visibleToCustomer,
        warrantyOnly: searchParams.get("warrantyOnly") === "true" ? true : undefined,
        sortBy: (sortBy as "uploadedAt" | "updatedAt" | "title" | "category") || "uploadedAt",
        sortDir,
        page,
        pageSize,
      },
      scopedCustomerId
    );
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requirePermission(req, "documents:write");
    const body = await parseJsonBody(req, createDocumentSchema);
    const created = await createDocument(
      {
        ...body,
        category: body.category as DocumentCategory,
        visibleToCustomer: body.visibleToCustomer ?? false,
      },
      { id: ctx.user.id, name: ctx.user.name }
    );
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
