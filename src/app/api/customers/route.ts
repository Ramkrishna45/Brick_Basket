import { z } from "zod";
import { requireStaffPermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { createCustomer, listCustomers } from "@/lib/services/customers.service";

const createCustomerSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().min(5, "Phone is required"),
  alternatePhone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  notes: z.string().trim().optional(),
  leadId: z.string().trim().optional(),
});

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "admin:access");
    const items = await listCustomers();
    return apiOk(items);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(req: Request) {
  try {
    await requireStaffPermission(req, "customers:write");
    const body = await parseJsonBody(req, createCustomerSchema);
    const created = await createCustomer(body);
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}
