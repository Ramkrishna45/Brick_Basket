import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getCustomerById, updateCustomer } from "@/lib/services/customers.service";

const updateCustomerSchema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(5).optional(),
  alternatePhone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  leadId: z.string().trim().optional(),
});

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "admin:access");
    const { id } = await context.params;
    const customer = await getCustomerById(id);
    if (!customer) return apiError("NOT_FOUND", "Customer not found.", 404);
    return apiOk(customer);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireStaffPermission(req, "customers:write");
    const { id } = await context.params;
    const patch = await parseJsonBody(req, updateCustomerSchema);
    const updated = await updateCustomer(id, patch);
    return apiOk(updated);
  } catch (err) {
    return handleRouteError(err);
  }
}
