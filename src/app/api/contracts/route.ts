import { z } from "zod";
import {
  isCustomerOnly,
  requirePermission,
  resolveScopedCustomerFilter,
} from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createContract, listContracts } from "@/lib/services/contracts.service";
import type { ContractCategory, ContractCategoryType, ContractStatus } from "@/types/domain/contract";

const contractLineItemSchema = z.object({
  category: z.enum([
    "civil",
    "electrical",
    "plumbing_sanitary",
    "mechanical",
    "finishing",
    "labour",
    "design_consultancy",
    "other",
  ]),
  description: z.string().trim().min(1),
  uom: z.string().trim().min(1),
  quantity: z.number().positive(),
  rate: z.number().nonnegative(),
});

const attachmentSchema = z
  .object({
    fileName: z.string().trim().min(1),
    fileType: z.string().trim().min(1),
    fileSizeBytes: z.number().int().nonnegative(),
    storageKey: z.string().trim().optional(),
  })
  .nullable()
  .optional();

const createContractSchema = z.object({
  title: z.string().trim().min(1, "Contract title is required"),
  customerId: z.string().trim().min(1, "Customer is required"),
  leadId: z.string().trim().optional(),
  projectId: z.string().trim().optional(),
  city: z.string().trim().min(1, "City is required"),
  state: z.string().trim().min(1, "State is required"),
  contractCategory: z.enum(["ihb", "large_construction", "special_services"]),
  servicesDescription: z.string().trim().optional(),
  packageCriteria: z.string().trim().optional(),
  contractDate: z.string().trim().min(1, "Contract date is required"),
  notes: z.string().trim().optional(),
  lineItems: z.array(contractLineItemSchema).min(1, "At least one line item is required"),
  attachment: attachmentSchema,
});

export async function GET(req: Request) {
  try {
    const ctx = await requirePermission(req, "contracts:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const customerOnly = isCustomerOnly(ctx);
    const customerId = resolveScopedCustomerFilter(ctx, searchParams.get("customerId"));

    const result = await listContracts(
      {
        search,
        status: (searchParams.get("status") as ContractStatus) || undefined,
        customerId,
        projectId: searchParams.get("projectId") || undefined,
        sortBy: (sortBy as "createdAt" | "updatedAt" | "status" | "title") || "updatedAt",
        sortDir,
        page,
        pageSize,
      },
      { excludeDrafts: customerOnly }
    );
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await requirePermission(req, "contracts:write");
    const body = await parseJsonBody(req, createContractSchema);

    const created = await createContract(
      {
        title: body.title,
        customerId: body.customerId,
        leadId: body.leadId,
        projectId: body.projectId,
        city: body.city,
        state: body.state,
        contractCategory: body.contractCategory as ContractCategoryType,
        servicesDescription: body.servicesDescription,
        packageCriteria: body.packageCriteria,
        contractDate: body.contractDate,
        notes: body.notes,
        lineItems: body.lineItems.map((li) => ({
          ...li,
          category: li.category as ContractCategory,
        })),
      },
      body.attachment ?? null,
      { id: ctx.user.id, name: ctx.user.name }
    );
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
