import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  CostActor,
  CostAdapter,
  CostListParams,
  CostListResult,
} from "@/lib/api/adapters/cost-adapter";
import type { CostEntry, CreateCostEntryInput, UpdateCostEntryInput } from "@/types/domain/cost-entry";

export class RestCostAdapter implements CostAdapter {
  async list(params: CostListParams = {}): Promise<CostListResult> {
    return httpClient.get<CostListResult>("/api/cost-entries", { ...params });
  }

  async get(id: string): Promise<CostEntry | null> {
    return getOrNull(() => httpClient.get<CostEntry>(`/api/cost-entries/${id}`));
  }

  async create(input: CreateCostEntryInput, _actor: CostActor): Promise<CostEntry> {
    return httpClient.post<CostEntry>("/api/cost-entries", input);
  }

  async update(id: string, patch: UpdateCostEntryInput, _actor: CostActor): Promise<CostEntry> {
    return httpClient.patch<CostEntry>(`/api/cost-entries/${id}`, patch);
  }
}
