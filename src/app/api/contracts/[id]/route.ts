import { z } from "zod";
import {
  assertCustomerOwnsResource,
  isCustomerOnly,
  requirePermission,
} from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getContractById, updateContract } from "@/lib/services/contracts.service";
import type { ContractCategory, ContractCategoryType } from "@/types/domain/contract";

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

const updateContractSchema = z.object({
  title: z.string().trim().min(1).optional(),
  city: z.string().trim().min(1).optional(),
  state: z.string().trim().min(1).optional(),
  contractCategory: z.enum(["ihb", "large_construction", "special_services"]).optional(),
  servicesDescription: z.string().trim().optional(),
  packageCriteria: z.string().trim().optional(),
  contractDate: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  lineItems: z.array(contractLineItemSchema).min(1).optional(),
  attachment: z
    .object({
      fileName: z.string().trim().min(1),
      fileType: z.string().trim().min(1),
      fileSizeBytes: z.number().int().nonnegative(),
      storageKey: z.string().trim().optional(),
    })
    .nullable()
    .optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "contracts:read");
    const { id } = await context.params;
    const contract = await getContractById(id, { excludeDrafts: isCustomerOnly(ctx) });
    if (!contract) return apiError("NOT_FOUND", "Contract not found.", 404);
    assertCustomerOwnsResource(ctx, contract.customerId);
    return apiOk(contract);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const ctx = await requirePermission(req, "contracts:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateContractSchema);
    const updated = await updateContract(
      id,
      {
        ...patch,
        contractCategory: patch.contractCategory as ContractCategoryType | undefined,
        lineItems: patch.lineItems?.map((li) => ({
          ...li,
          category: li.category as ContractCategory,
        })),
        attachment: patch.attachment ?? undefined,
      },
      patch.attachment,
      { id: ctx.user.id, name: ctx.user.name }
    );
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
