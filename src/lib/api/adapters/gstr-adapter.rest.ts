import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  GSTRActor,
  GSTRAdapter,
  GSTRListParams,
  GSTRListResult,
} from "@/lib/api/adapters/gstr-adapter";
import type {
  CreateGSTRRecordInput,
  GSTRRecord,
  UpdateGSTRRecordInput,
} from "@/types/domain/gstr-record";

export class RestGSTRAdapter implements GSTRAdapter {
  async list(params: GSTRListParams = {}): Promise<GSTRListResult> {
    return httpClient.get<GSTRListResult>("/api/gstr-records", { ...params });
  }

  async get(id: string): Promise<GSTRRecord | null> {
    return getOrNull(() => httpClient.get<GSTRRecord>(`/api/gstr-records/${id}`));
  }

  async create(input: CreateGSTRRecordInput, _actor: GSTRActor): Promise<GSTRRecord> {
    return httpClient.post<GSTRRecord>("/api/gstr-records", input);
  }

  async update(
    id: string,
    patch: UpdateGSTRRecordInput,
    _actor: GSTRActor,
  ): Promise<GSTRRecord> {
    return httpClient.patch<GSTRRecord>(`/api/gstr-records/${id}`, patch);
  }
}
