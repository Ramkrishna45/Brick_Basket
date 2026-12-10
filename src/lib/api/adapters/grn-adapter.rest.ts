import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  GRNActor,
  GRNAdapter,
  GRNListParams,
  GRNListResult,
} from "@/lib/api/adapters/grn-adapter";
import type { CreateGRNInput, GRN, GRNLineItem, UpdateGRNInput } from "@/types/domain/grn";

export class RestGRNAdapter implements GRNAdapter {
  async list(params: GRNListParams = {}): Promise<GRNListResult> {
    return httpClient.get<GRNListResult>("/api/grn", { ...params });
  }

  async get(id: string): Promise<GRN | null> {
    return getOrNull(() => httpClient.get<GRN>(`/api/grn/${id}`));
  }

  async listLineItems(grnId: string): Promise<GRNLineItem[]> {
    return httpClient.get<GRNLineItem[]>(`/api/grn/${grnId}/line-items`);
  }

  async getLineItem(id: string): Promise<GRNLineItem | null> {
    return getOrNull(() => httpClient.get<GRNLineItem>(`/api/grn/line-items/${id}`));
  }

  async listAllLineItems(): Promise<GRNLineItem[]> {
    return httpClient.get<GRNLineItem[]>("/api/grn/line-items");
  }

  async create(input: CreateGRNInput, _actor: GRNActor): Promise<GRN> {
    return httpClient.post<GRN>("/api/grn", input);
  }

  async update(id: string, patch: UpdateGRNInput, _actor: GRNActor): Promise<GRN> {
    return httpClient.patch<GRN>(`/api/grn/${id}`, patch);
  }
}
