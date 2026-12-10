import { z } from "zod";
import { isCustomerOnly, requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createSiteUpdate, listSiteUpdates } from "@/lib/services/site-updates.service";

const mediaItemSchema = z.object({
  type: z.enum(["photo", "video"]),
  fileName: z.string().trim().min(1),
  fileType: z.string().trim().min(1),
  fileSizeBytes: z.number().int().nonnegative(),
  storageKey: z.string().trim().optional(),
  caption: z.string().trim().optional(),
});

const createSiteUpdateSchema = z.object({
  projectId: z.string().trim().min(1),
  updateDate: z.string().trim().min(1),
  remarks: z.string().trim().min(1),
  relatedWorkItem: z.string().trim().optional(),
  visibleToCustomer: z.boolean().default(true),
  media: z.array(mediaItemSchema),
});

export async function GET(req: Request) {
  try {
    const ctx = await requirePermission(req, "site_updates:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortDir } = parsePagination(searchParams);

    const visibleParam = searchParams.get("visibleToCustomer");
    const visibleToCustomer =
      visibleParam === "true" ? true : visibleParam === "false" ? false : undefined;
    const scopedCustomerId = isCustomerOnly(ctx) ? (ctx.customerId ?? ctx.user.id) : undefined;

    const result = await listSiteUpdates(
      {
        projectId: searchParams.get("projectId") || undefined,
        visibleToCustomer,
        dateFrom: searchParams.get("dateFrom") || undefined,
        dateTo: searchParams.get("dateTo") || undefined,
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
    const ctx = await requirePermission(req, "site_updates:write");
    const body = await parseJsonBody(req, createSiteUpdateSchema);
    const created = await createSiteUpdate(
      {
        projectId: body.projectId,
        updateDate: body.updateDate,
        remarks: body.remarks,
        relatedWorkItem: body.relatedWorkItem,
        visibleToCustomer: body.visibleToCustomer ?? false,
      },
      body.media,
      { id: ctx.user.id, name: ctx.user.name }
    );
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
