import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type { CreateLeadInput, Lead, LeadSource, LeadStatus, UpdateLeadInput } from "@/types/domain/lead";
import type { LeadActivity } from "@/types/domain/lead-activity";
import type { LeadListParams } from "@/lib/api/adapters/leads-adapter";

function mapLead(row: {
  id: string;
  name: string;
  email: string;
  phone: string;
  source: string;
  subject: string;
  message: string;
  city: string;
  receivedDate: string;
  status: string;
  assignedTo: string | null;
  createdAt: Date;
  updatedAt: Date;
}): Lead {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    source: row.source as LeadSource,
    subject: row.subject,
    message: row.message,
    city: row.city,
    receivedDate: row.receivedDate,
    status: row.status as LeadStatus,
    assignedTo: row.assignedTo,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapActivity(row: {
  id: string;
  leadId: string;
  type: string;
  message: string;
  authorId: string;
  authorName: string;
  createdAt: Date;
}): LeadActivity {
  return {
    id: row.id,
    leadId: row.leadId,
    type: row.type as LeadActivity["type"],
    message: row.message,
    authorId: row.authorId,
    authorName: row.authorName,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listLeads(params: LeadListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "createdAt";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.source) where.source = params.source;
  if (params.status) where.status = params.status;
  if (params.assignedTo === "unassigned") {
    where.assignedTo = null;
  } else if (params.assignedTo) {
    where.assignedTo = params.assignedTo;
  }
  if (params.city) {
    where.city = { contains: params.city.trim(), mode: "insensitive" };
  }
  if (params.search) {
    const q = params.search.trim();
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { phone: { contains: q, mode: "insensitive" } },
      { subject: { contains: q, mode: "insensitive" } },
      { city: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows] = await prisma.$transaction([
    prisma.lead.count({ where }),
    prisma.lead.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: rows.map(mapLead),
    total,
    page,
    pageSize,
  };
}

export async function getLeadById(id: string): Promise<Lead | null> {
  const row = await prisma.lead.findUnique({ where: { id } });
  return row ? mapLead(row) : null;
}

export async function createLead(input: CreateLeadInput): Promise<Lead> {
  const receivedDate = input.receivedDate?.trim() || new Date().toISOString().slice(0, 10);
  const row = await prisma.lead.create({
    data: {
      name: input.name.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      source: input.source,
      subject: input.subject.trim(),
      message: input.message.trim(),
      city: input.city?.trim() ?? "",
      receivedDate,
      status: "new",
      assignedTo: null,
    },
  });
  return mapLead(row);
}

export async function updateLead(id: string, patch: UpdateLeadInput): Promise<Lead> {
  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Lead not found.", 404);

  if (patch.assignedTo) {
    const assignee = await prisma.user.findUnique({
      where: { id: patch.assignedTo },
      select: { id: true, isActive: true },
    });
    if (!assignee || !assignee.isActive) {
      throw new HttpServiceError("VALIDATION_ERROR", "Assigned staff user not found.", 422);
    }
  }

  const row = await prisma.lead.update({
    where: { id },
    data: {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.email !== undefined ? { email: patch.email.trim() } : {}),
      ...(patch.phone !== undefined ? { phone: patch.phone.trim() } : {}),
      ...(patch.subject !== undefined ? { subject: patch.subject.trim() } : {}),
      ...(patch.message !== undefined ? { message: patch.message.trim() } : {}),
      ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
      ...(patch.receivedDate !== undefined ? { receivedDate: patch.receivedDate } : {}),
      ...(patch.assignedTo !== undefined ? { assignedTo: patch.assignedTo } : {}),
    },
  });
  return mapLead(row);
}

export async function transitionLeadStatus(
  id: string,
  status: LeadStatus,
  actor: { id: string; name: string }
): Promise<Lead> {
  const existing = await prisma.lead.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Lead not found.", 404);

  if (existing.status === status) return mapLead(existing);

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.lead.update({
      where: { id },
      data: { status },
    });
    await tx.leadActivity.create({
      data: {
        leadId: id,
        type: "status_change",
        message: `Status changed from ${existing.status} to ${status}.`,
        authorId: actor.id,
        authorName: actor.name,
      },
    });
    return row;
  });

  return mapLead(updated);
}

export async function listLeadActivities(leadId: string): Promise<LeadActivity[]> {
  const rows = await prisma.leadActivity.findMany({
    where: { leadId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapActivity);
}

export async function addLeadActivity(
  leadId: string,
  message: string,
  actor: { id: string; name: string }
): Promise<LeadActivity> {
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { id: true } });
  if (!lead) throw new HttpServiceError("NOT_FOUND", "Lead not found.", 404);

  const row = await prisma.leadActivity.create({
    data: {
      leadId,
      type: "note",
      message: message.trim(),
      authorId: actor.id,
      authorName: actor.name,
    },
  });
  return mapActivity(row);
}
