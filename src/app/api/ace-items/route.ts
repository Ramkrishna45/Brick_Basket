import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createACEItem, listACEItems } from "@/lib/services/ace.service";
import type { ACEUnitOfMeasure } from "@/types/domain/ace-item";
import type { ContractCategory } from "@/types/domain/contract";

const createACESchema = z.object({
  projectId: z.string().trim().min(1),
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
  itemDescription: z.string().trim().min(1),
  uom: z.enum(["kg", "sq_ft", "nos", "meter", "mt", "sq_mt", "bag_50kg", "cu_ft", "litre", "nos_1000"]),
  rate: z.number().nonnegative(),
  notes: z.string().trim().optional(),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "ace:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listACEItems({
      search,
      category: (searchParams.get("category") as ContractCategory) || undefined,
      projectId: searchParams.get("projectId") || undefined,
      sortBy: (sortBy as "itemDescription" | "rate" | "createdAt") || "itemDescription",
      sortDir,
      page,
      pageSize,
    });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requirePermission(req, "ace:write");
    const body = await parseJsonBody(req, createACESchema);
    const created = await createACEItem({
      ...body,
      category: body.category as ContractCategory,
      uom: body.uom as ACEUnitOfMeasure,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
