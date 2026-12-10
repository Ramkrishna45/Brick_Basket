import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  DPRActor,
  DPRAdapter,
  DPRListParams,
  DPRListResult,
  DPRWorkItemHistoryEntry,
} from "@/lib/api/adapters/dpr-adapter";
import type {
  CreateDPRInput,
  DPR,
  DPRManpowerEntry,
  DPRWorkItemEntry,
  UpdateDPRInput,
} from "@/types/domain/dpr";

export class RestDPRAdapter implements DPRAdapter {
  async list(params: DPRListParams = {}): Promise<DPRListResult> {
    return httpClient.get<DPRListResult>("/api/dprs", { ...params });
  }

  async get(id: string): Promise<DPR | null> {
    return getOrNull(() => httpClient.get<DPR>(`/api/dprs/${id}`));
  }

  async listManpowerEntries(dprId: string): Promise<DPRManpowerEntry[]> {
    return httpClient.get<DPRManpowerEntry[]>(`/api/dprs/${dprId}/manpower`);
  }

  async listWorkItemLines(dprId: string): Promise<DPRWorkItemEntry[]> {
    return httpClient.get<DPRWorkItemEntry[]>(`/api/dprs/${dprId}/work-items`);
  }

  async listWorkItemHistory(projectId: string): Promise<DPRWorkItemHistoryEntry[]> {
    return httpClient.get<DPRWorkItemHistoryEntry[]>("/api/dprs/work-item-history", {
      projectId,
    });
  }

  async create(input: CreateDPRInput, _actor: DPRActor): Promise<DPR> {
    return httpClient.post<DPR>("/api/dprs", input);
  }

  async update(id: string, patch: UpdateDPRInput, _actor: DPRActor): Promise<DPR> {
    return httpClient.patch<DPR>(`/api/dprs/${id}`, patch);
  }
}
