import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type { CreateCustomerInput, Customer, UpdateCustomerInput } from "@/types/domain/customer";

function mapCustomer(row: {
  id: string;
  name: string;
  email: string;
  phone: string;
  alternatePhone: string | null;
  address: string | null;
  notes: string | null;
  leadId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Customer {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    ...(row.alternatePhone ? { alternatePhone: row.alternatePhone } : {}),
    ...(row.address ? { address: row.address } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    ...(row.leadId ? { leadId: row.leadId } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listCustomers(): Promise<Customer[]> {
  const rows = await prisma.customer.findMany({ orderBy: { createdAt: "desc" } });
  return rows.map(mapCustomer);
}

export async function getCustomerById(id: string): Promise<Customer | null> {
  const row = await prisma.customer.findUnique({ where: { id } });
  return row ? mapCustomer(row) : null;
}

export async function createCustomer(input: CreateCustomerInput): Promise<Customer> {
  const row = await prisma.customer.create({
    data: {
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      alternatePhone: input.alternatePhone?.trim() || null,
      address: input.address?.trim() || null,
      notes: input.notes?.trim() || null,
      leadId: input.leadId || null,
    },
  });
  return mapCustomer(row);
}

export async function updateCustomer(id: string, patch: UpdateCustomerInput): Promise<Customer> {
  const existing = await prisma.customer.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Customer not found.", 404);

  const row = await prisma.customer.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.email !== undefined ? { email: patch.email.trim() } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone.trim() } : {}),
      ...(patch.alternatePhone !== undefined ? { alternatePhone: patch.alternatePhone?.trim() || null } : {}),
      ...(patch.address !== undefined ? { address: patch.address?.trim() || null } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
      ...(patch.leadId !== undefined ? { leadId: patch.leadId || null } : {}),
    },
  });
  return mapCustomer(row);
}
