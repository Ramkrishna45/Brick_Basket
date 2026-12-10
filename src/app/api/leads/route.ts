import { z } from "zod";
import { requirePermission } from "@/lib/server/auth";
import { apiCreated, apiOk, handleRouteError, parseJsonBody, parsePagination } from "@/lib/server/http";
import { createLead, listLeads } from "@/lib/services/leads.service";
import type { LeadSource } from "@/types/domain/lead";

const createLeadSchema = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().email("Enter a valid email address"),
  phone: z.string().trim().min(5, "Phone number is required"),
  source: z.enum(["website", "social_media", "call_whatsapp", "personal_reference"]).default("website"),
  subject: z.string().trim().min(1, "Subject is required"),
  message: z.string().trim().min(1, "Message is required"),
  city: z.string().trim().optional(),
  receivedDate: z.string().trim().optional(),
});

// Public endpoint (rate-limited in middleware.ts)
export async function POST(req: Request) {
  try {
    const body = await parseJsonBody(req, createLeadSchema);
    const created = await createLead({
      ...body,
      source: body.source as LeadSource,
    });
    return apiCreated(created);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function GET(req: Request) {
  try {
    await requirePermission(req, "leads:read");
    const { searchParams } = new URL(req.url);
    const { page, pageSize, sortBy, sortDir, search } = parsePagination(searchParams);

    const result = await listLeads({
      search,
      source: searchParams.get("source") || undefined,
      status: searchParams.get("status") || undefined,
      assignedTo: searchParams.get("assignedTo") || undefined,
      city: searchParams.get("city") || undefined,
      sortBy: (sortBy as "createdAt" | "updatedAt" | "name" | "status") || "createdAt",
      sortDir,
      page,
      pageSize,
    });
    return apiOk(result);
  } catch (err) {
    return handleRouteError(err);
  }
}
