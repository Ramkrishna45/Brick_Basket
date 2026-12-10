import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  PurchaseOrderActor,
  PurchaseOrderListParams,
  PurchaseOrderListResult,
  PurchaseOrdersAdapter,
} from "@/lib/api/adapters/purchase-orders-adapter";
import type { Approval, ApprovalDecision } from "@/types/domain/approval";
import type {
  CreatePurchaseOrderInput,
  PurchaseOrder,
  PurchaseOrderLineItem,
  UpdatePurchaseOrderInput,
} from "@/types/domain/purchase-order";
import type { PurchaseOrderAuditEntry } from "@/types/domain/purchase-order-audit";

export class RestPurchaseOrdersAdapter implements PurchaseOrdersAdapter {
  async list(params: PurchaseOrderListParams = {}): Promise<PurchaseOrderListResult> {
    return httpClient.get<PurchaseOrderListResult>("/api/purchase-orders", { ...params });
  }

  async get(id: string): Promise<PurchaseOrder | null> {
    return getOrNull(() => httpClient.get<PurchaseOrder>(`/api/purchase-orders/${id}`));
  }

  async listLineItems(purchaseOrderId: string): Promise<PurchaseOrderLineItem[]> {
    return httpClient.get<PurchaseOrderLineItem[]>(
      `/api/purchase-orders/${purchaseOrderId}/line-items`,
    );
  }

  async listApprovals(purchaseOrderId: string): Promise<Approval[]> {
    return httpClient.get<Approval[]>(`/api/purchase-orders/${purchaseOrderId}/approvals`);
  }

  async listAuditHistory(purchaseOrderId: string): Promise<PurchaseOrderAuditEntry[]> {
    return httpClient.get<PurchaseOrderAuditEntry[]>(`/api/purchase-orders/${purchaseOrderId}/audit`);
  }

  async create(
    input: CreatePurchaseOrderInput,
    _actor: PurchaseOrderActor,
  ): Promise<PurchaseOrder> {
    return httpClient.post<PurchaseOrder>("/api/purchase-orders", input);
  }

  async update(
    id: string,
    patch: UpdatePurchaseOrderInput,
    _actor: PurchaseOrderActor,
  ): Promise<PurchaseOrder> {
    return httpClient.patch<PurchaseOrder>(`/api/purchase-orders/${id}`, patch);
  }

  async submit(id: string, _actor: PurchaseOrderActor): Promise<PurchaseOrder> {
    return httpClient.post<PurchaseOrder>(`/api/purchase-orders/${id}/submit`);
  }

  async decideLevel1(
    id: string,
    decision: ApprovalDecision,
    _actor: PurchaseOrderActor,
    comment?: string,
  ): Promise<PurchaseOrder> {
    return httpClient.post<PurchaseOrder>(`/api/purchase-orders/${id}/decide-level1`, {
      decision,
      comment,
    });
  }

  async decideLevel2(
    id: string,
    decision: ApprovalDecision,
    _actor: PurchaseOrderActor,
    comment?: string,
  ): Promise<PurchaseOrder> {
    return httpClient.post<PurchaseOrder>(`/api/purchase-orders/${id}/decide-level2`, {
      decision,
      comment,
    });
  }

  async release(id: string, _actor: PurchaseOrderActor): Promise<PurchaseOrder> {
    return httpClient.post<PurchaseOrder>(`/api/purchase-orders/${id}/release`);
  }

  async issue(id: string, _actor: PurchaseOrderActor): Promise<PurchaseOrder> {
    return httpClient.post<PurchaseOrder>(`/api/purchase-orders/${id}/issue`);
  }
}
