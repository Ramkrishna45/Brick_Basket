import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getVendorById, updateVendor } from "@/lib/services/vendors.service";

const updateVendorSchema = z.object({
  tradeName: z.string().trim().min(1).optional(),
  gstCategory: z.enum(["registered", "non_registered"]).optional(),
  gstin: z.string().trim().optional(),
  panNumber: z.string().trim().optional(),
  address: z.string().trim().min(1).optional(),
  msmeUdyamNumber: z.string().trim().optional(),
  contactPerson: z.string().trim().min(1).optional(),
  contactPersonDesignation: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  contactNumber: z.string().trim().min(5).optional(),
  nature: z.enum(["supply", "service", "service_and_supply"]).optional(),
  turnover: z.number().nonnegative().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "vendors:read");
    const { id } = await context.params;
    const vendor = await getVendorById(id);
    if (!vendor) return apiError("NOT_FOUND", "Vendor not found.", 404);
    return apiOk(vendor);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requirePermission(req, "vendors:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateVendorSchema);
    const updated = await updateVendor(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
