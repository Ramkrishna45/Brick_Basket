import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  StoreRequisitionActor,
  StoreRequisitionListParams,
  StoreRequisitionListResult,
  StoreRequisitionsAdapter,
} from "@/lib/api/adapters/store-requisitions-adapter";
import type {
  CreateStoreRequisitionInput,
  StoreRequisition,
  StoreRequisitionDecisionInput,
  UpdateStoreRequisitionInput,
} from "@/types/domain/store-requisition";

export class RestStoreRequisitionsAdapter implements StoreRequisitionsAdapter {
  async list(params: StoreRequisitionListParams = {}): Promise<StoreRequisitionListResult> {
    return httpClient.get<StoreRequisitionListResult>("/api/store-requisitions", { ...params });
  }

  async get(id: string): Promise<StoreRequisition | null> {
    return getOrNull(() => httpClient.get<StoreRequisition>(`/api/store-requisitions/${id}`));
  }

  async create(
    input: CreateStoreRequisitionInput,
    _actor: StoreRequisitionActor,
  ): Promise<StoreRequisition> {
    return httpClient.post<StoreRequisition>("/api/store-requisitions", input);
  }

  async update(
    id: string,
    patch: UpdateStoreRequisitionInput,
    _actor: StoreRequisitionActor,
  ): Promise<StoreRequisition> {
    return httpClient.patch<StoreRequisition>(`/api/store-requisitions/${id}`, patch);
  }

  async submit(id: string, _actor: StoreRequisitionActor): Promise<StoreRequisition> {
    return httpClient.post<StoreRequisition>(`/api/store-requisitions/${id}/submit`);
  }

  async decide(
    id: string,
    decision: "approved" | "rejected",
    input: StoreRequisitionDecisionInput,
    _actor: StoreRequisitionActor,
  ): Promise<StoreRequisition> {
    return httpClient.post<StoreRequisition>(`/api/store-requisitions/${id}/decide`, {
      decision,
      approvedIssuedQuantity: input.approvedIssuedQuantity,
      storeRemarks: input.storeRemarks,
    });
  }

  async issue(id: string, _actor: StoreRequisitionActor): Promise<StoreRequisition> {
    return httpClient.post<StoreRequisition>(`/api/store-requisitions/${id}/issue`);
  }
}
