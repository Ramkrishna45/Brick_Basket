import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type { LeadListParams, LeadListResult, LeadsAdapter } from "@/lib/api/adapters/leads-adapter";
import type { CreateLeadInput, Lead, LeadStatus, UpdateLeadInput } from "@/types/domain/lead";
import type { LeadActivity } from "@/types/domain/lead-activity";

export class RestLeadsAdapter implements LeadsAdapter {
  async list(params: LeadListParams = {}): Promise<LeadListResult> {
    return httpClient.get<LeadListResult>("/api/leads", { ...params });
  }

  async get(id: string): Promise<Lead | null> {
    return getOrNull(() => httpClient.get<Lead>(`/api/leads/${id}`));
  }

  async create(input: CreateLeadInput): Promise<Lead> {
    return httpClient.post<Lead>("/api/leads", input);
  }

  async update(id: string, patch: UpdateLeadInput): Promise<Lead> {
    return httpClient.patch<Lead>(`/api/leads/${id}`, patch);
  }

  async transition(id: string, status: LeadStatus): Promise<Lead> {
    return httpClient.post<Lead>(`/api/leads/${id}/status`, { status });
  }

  async listActivities(leadId: string): Promise<LeadActivity[]> {
    return httpClient.get<LeadActivity[]>(`/api/leads/${leadId}/activities`);
  }

  async addActivity(
    leadId: string,
    message: string,
    _author: { id: string; name: string },
  ): Promise<LeadActivity> {
    return httpClient.post<LeadActivity>(`/api/leads/${leadId}/activities`, { message });
  }
}
