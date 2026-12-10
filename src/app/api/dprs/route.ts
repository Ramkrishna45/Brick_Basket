import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createDPR, listDPRs } from "@/lib/services/dpr.service";

const manpowerSchema = z.object({
  category: z.enum([
    "civil_mason",
    "carpenter",
    "bar_bender",
    "plumber",
    "electrician",
    "painter",
    "tile_masonry_finishing",
    "other",
  ]),
  skilled: z.number().int().nonnegative(),
  unskilled: z.number().int().nonnegative(),
  agency: z.string().trim().optional(),
});

const workItemSchema = z.object({
  workItemMasterId: z.string().trim().min(1),
  otherDescription: z.string().trim().optional(),
  otherUom: z.string().trim().optional(),
  location: z.string().trim().optional(),
  plannedQty: z.number().nonnegative(),
  todayQty: z.number().nonnegative(),
  remarks: z.string().trim().optional(),
  scheduleActivityId: z.string().trim().nullable().optional(),
});

const createDPRSchema = z.object({
  projectId: z.string().trim().min(1),
  reportDate: z.string().trim().min(1),
  notes: z.string().trim().optional(),
  manpower: z.array(manpowerSchema),
  workItems: z.array(workItemSchema),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "dpr:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listDPRs({
      search,
      projectId: searchParams.get("projectId") || undefined,
      dateFrom: searchParams.get("dateFrom") || undefined,
      dateTo: searchParams.get("dateTo") || undefined,
      sortBy: (sortBy as "reportDate" | "createdAt" | "dprNumber") || "reportDate",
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
    const ctx = await requirePermission(req, "dpr:write");
    const body = await parseJsonBody(req, createDPRSchema);
    const created = await createDPR(body, { id: ctx.user.id, name: ctx.user.name });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
