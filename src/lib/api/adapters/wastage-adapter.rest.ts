import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  WastageActor,
  WastageAdapter,
  WastageListParams,
  WastageListResult,
} from "@/lib/api/adapters/wastage-adapter";
import type {
  CreateWastageEntryInput,
  UpdateWastageEntryInput,
  WastageEntry,
} from "@/types/domain/wastage-entry";

export class RestWastageAdapter implements WastageAdapter {
  async list(params: WastageListParams = {}): Promise<WastageListResult> {
    return httpClient.get<WastageListResult>("/api/wastage-entries", { ...params });
  }

  async get(id: string): Promise<WastageEntry | null> {
    return getOrNull(() => httpClient.get<WastageEntry>(`/api/wastage-entries/${id}`));
  }

  async create(input: CreateWastageEntryInput, _actor: WastageActor): Promise<WastageEntry> {
    return httpClient.post<WastageEntry>("/api/wastage-entries", input);
  }

  async update(
    id: string,
    patch: UpdateWastageEntryInput,
    _actor: WastageActor,
  ): Promise<WastageEntry> {
    return httpClient.patch<WastageEntry>(`/api/wastage-entries/${id}`, patch);
  }
}
