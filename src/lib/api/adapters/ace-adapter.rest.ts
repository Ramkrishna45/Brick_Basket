import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  ACEActor,
  ACEAdapter,
  ACEListParams,
  ACEListResult,
} from "@/lib/api/adapters/ace-adapter";
import type { ACEItem, CreateACEItemInput, UpdateACEItemInput } from "@/types/domain/ace-item";

export class RestACEAdapter implements ACEAdapter {
  async list(params: ACEListParams = {}): Promise<ACEListResult> {
    return httpClient.get<ACEListResult>("/api/ace-items", { ...params });
  }

  async get(id: string): Promise<ACEItem | null> {
    return getOrNull(() => httpClient.get<ACEItem>(`/api/ace-items/${id}`));
  }

  async create(input: CreateACEItemInput, _actor: ACEActor): Promise<ACEItem> {
    return httpClient.post<ACEItem>("/api/ace-items", input);
  }

  async update(id: string, patch: UpdateACEItemInput, _actor: ACEActor): Promise<ACEItem> {
    return httpClient.patch<ACEItem>(`/api/ace-items/${id}`, patch);
  }
}
