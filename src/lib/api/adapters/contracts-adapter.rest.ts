import { httpClient } from "@/lib/api/http-client";
import { uploadOptionalFile } from "@/lib/api/upload-helper";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  ContractActor,
  ContractListParams,
  ContractListResult,
  ContractsAdapter,
} from "@/lib/api/adapters/contracts-adapter";
import type { Contract, CreateContractInput, UpdateContractInput } from "@/types/domain/contract";
import type { ContractAuditEntry } from "@/types/domain/contract-audit";

export class RestContractsAdapter implements ContractsAdapter {
  async list(params: ContractListParams = {}): Promise<ContractListResult> {
    return httpClient.get<ContractListResult>("/api/contracts", { ...params });
  }

  async get(id: string): Promise<Contract | null> {
    return getOrNull(() => httpClient.get<Contract>(`/api/contracts/${id}`));
  }

  async create(
    input: CreateContractInput,
    file: File | null,
    _actor: ContractActor,
  ): Promise<Contract> {
    const attachment = await uploadOptionalFile(file, "contracts");
    return httpClient.post<Contract>("/api/contracts", {
      ...input,
      ...(attachment ? { attachment } : {}),
    });
  }

  async update(
    id: string,
    patch: UpdateContractInput,
    file: File | null | undefined,
    _actor: ContractActor,
  ): Promise<Contract> {
    let attachmentPayload: { attachment: unknown } | Record<string, never> = {};
    if (file === null) {
      attachmentPayload = { attachment: null };
    } else if (file instanceof File) {
      const uploaded = await uploadOptionalFile(file, "contracts");
      attachmentPayload = { attachment: uploaded };
    }
    return httpClient.patch<Contract>(`/api/contracts/${id}`, {
      ...patch,
      ...attachmentPayload,
    });
  }

  async sendForAcceptance(id: string, _actor: ContractActor): Promise<Contract> {
    return httpClient.post<Contract>(`/api/contracts/${id}/send`);
  }

  async withdraw(id: string, _actor: ContractActor): Promise<Contract> {
    return httpClient.post<Contract>(`/api/contracts/${id}/withdraw`);
  }

  async respond(
    id: string,
    decision: "accepted" | "declined",
    _actor: ContractActor,
    declineReason?: string,
  ): Promise<Contract> {
    return httpClient.post<Contract>(`/api/contracts/${id}/respond`, {
      decision,
      declineReason,
    });
  }

  async listAuditHistory(contractId: string): Promise<ContractAuditEntry[]> {
    return httpClient.get<ContractAuditEntry[]>(`/api/contracts/${contractId}/audit`);
  }

  getAttachmentPreviewUrl(_contractId: string): string | null {
    return null;
  }
}
