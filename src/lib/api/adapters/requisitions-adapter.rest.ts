import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  RequisitionActor,
  RequisitionListParams,
  RequisitionListResult,
  RequisitionsAdapter,
} from "@/lib/api/adapters/requisitions-adapter";
import type {
  CreatePurchaseRequisitionInput,
  MaterialRequirement,
  PurchaseRequisition,
  UpdatePurchaseRequisitionInput,
} from "@/types/domain/requisition";
import type { RequisitionAuditEntry } from "@/types/domain/requisition-audit";

export class RestRequisitionsAdapter implements RequisitionsAdapter {
  async list(params: RequisitionListParams = {}): Promise<RequisitionListResult> {
    return httpClient.get<RequisitionListResult>("/api/requisitions", { ...params });
  }

  async get(id: string): Promise<PurchaseRequisition | null> {
    return getOrNull(() => httpClient.get<PurchaseRequisition>(`/api/requisitions/${id}`));
  }

  async listLines(requisitionId: string): Promise<MaterialRequirement[]> {
    return httpClient.get<MaterialRequirement[]>(`/api/requisitions/${requisitionId}/lines`);
  }

  async create(
    input: CreatePurchaseRequisitionInput,
    _actor: RequisitionActor,
  ): Promise<PurchaseRequisition> {
    return httpClient.post<PurchaseRequisition>("/api/requisitions", input);
  }

  async update(
    id: string,
    patch: UpdatePurchaseRequisitionInput,
    _actor: RequisitionActor,
  ): Promise<PurchaseRequisition> {
    return httpClient.patch<PurchaseRequisition>(`/api/requisitions/${id}`, patch);
  }

  async submit(id: string, _actor: RequisitionActor): Promise<PurchaseRequisition> {
    return httpClient.post<PurchaseRequisition>(`/api/requisitions/${id}/submit`);
  }

  async decide(
    id: string,
    decision: "approved" | "rejected",
    _actor: RequisitionActor,
    rejectReason?: string,
  ): Promise<PurchaseRequisition> {
    return httpClient.post<PurchaseRequisition>(`/api/requisitions/${id}/decide`, {
      decision,
      rejectReason,
    });
  }

  async listAuditHistory(requisitionId: string): Promise<RequisitionAuditEntry[]> {
    return httpClient.get<RequisitionAuditEntry[]>(`/api/requisitions/${requisitionId}/audit`);
  }
}
