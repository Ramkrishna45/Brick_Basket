import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createVendor, listVendors } from "@/lib/services/vendors.service";
import type { VendorCodeSeriesCategory, VendorGSTCategory, VendorNature } from "@/types/domain/vendor";

const createVendorSchema = z.object({
  tradeName: z.string().trim().min(1, "Trade name is required"),
  gstCategory: z.enum(["registered", "non_registered"]),
  gstin: z.string().trim().optional(),
  panNumber: z.string().trim().optional(),
  address: z.string().trim().min(1, "Address is required"),
  msmeUdyamNumber: z.string().trim().optional(),
  contactPerson: z.string().trim().min(1, "Contact person is required"),
  contactPersonDesignation: z.string().trim().min(1, "Designation is required"),
  email: z.string().trim().email("Valid email required"),
  contactNumber: z.string().trim().min(5, "Contact number is required"),
  nature: z.enum(["supply", "service", "service_and_supply"]),
  codeSeriesCategory: z.enum([
    "service_and_supply",
    "service",
    "supply",
    "specialised_work",
    "machinery_hiring",
    "design_detailing_consultancy",
  ]),
  turnover: z.number().nonnegative(),
});

export async function GET(req: Request) {
  try {
    await requirePermission(req, "vendors:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listVendors({
      search,
      nature: (searchParams.get("nature") as VendorNature) || undefined,
      codeSeriesCategory: (searchParams.get("codeSeriesCategory") as VendorCodeSeriesCategory) || undefined,
      gstCategory: (searchParams.get("gstCategory") as VendorGSTCategory) || undefined,
      sortBy: (sortBy as "tradeName" | "vendorCode" | "createdAt" | "averageRating") || "tradeName",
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
    await requirePermission(req, "vendors:write");
    const body = await parseJsonBody(req, createVendorSchema);
    const created = await createVendor(body);
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
