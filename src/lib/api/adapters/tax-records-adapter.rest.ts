import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  TaxRecordActor,
  TaxRecordListParams,
  TaxRecordListResult,
  TaxRecordsAdapter,
} from "@/lib/api/adapters/tax-records-adapter";
import type {
  CreateTaxRecordInput,
  TaxRecord,
  UpdateTaxRecordInput,
} from "@/types/domain/tax-record";

export class RestTaxRecordsAdapter implements TaxRecordsAdapter {
  async list(params: TaxRecordListParams = {}): Promise<TaxRecordListResult> {
    return httpClient.get<TaxRecordListResult>("/api/tax-records", { ...params });
  }

  async get(id: string): Promise<TaxRecord | null> {
    return getOrNull(() => httpClient.get<TaxRecord>(`/api/tax-records/${id}`));
  }

  async create(input: CreateTaxRecordInput, _actor: TaxRecordActor): Promise<TaxRecord> {
    return httpClient.post<TaxRecord>("/api/tax-records", input);
  }

  async update(
    id: string,
    patch: UpdateTaxRecordInput,
    _actor: TaxRecordActor,
  ): Promise<TaxRecord> {
    return httpClient.patch<TaxRecord>(`/api/tax-records/${id}`, patch);
  }
}
