import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  MRCActor,
  MRCAdapter,
  MRCListParams,
  MRCListResult,
} from "@/lib/api/adapters/mrc-adapter";
import type { CreateMRCInput, MRC, MRCLineItem, UpdateMRCInput } from "@/types/domain/mrc";

export class RestMRCAdapter implements MRCAdapter {
  async list(params: MRCListParams = {}): Promise<MRCListResult> {
    return httpClient.get<MRCListResult>("/api/mrc", { ...params });
  }

  async get(id: string): Promise<MRC | null> {
    return getOrNull(() => httpClient.get<MRC>(`/api/mrc/${id}`));
  }

  async listLineItems(mrcId: string): Promise<MRCLineItem[]> {
    return httpClient.get<MRCLineItem[]>(`/api/mrc/${mrcId}/line-items`);
  }

  async create(input: CreateMRCInput, _actor: MRCActor): Promise<MRC> {
    return httpClient.post<MRC>("/api/mrc", input);
  }

  async update(id: string, patch: UpdateMRCInput, _actor: MRCActor): Promise<MRC> {
    return httpClient.patch<MRC>(`/api/mrc/${id}`, patch);
  }

  async issue(id: string, _actor: MRCActor): Promise<MRC> {
    return httpClient.post<MRC>(`/api/mrc/${id}/issue`);
  }

  async withdraw(id: string, _actor: MRCActor): Promise<MRC> {
    return httpClient.post<MRC>(`/api/mrc/${id}/withdraw`);
  }

  async respond(
    id: string,
    decision: "accepted" | "declined",
    _actor: MRCActor,
    declineReason?: string,
  ): Promise<MRC> {
    return httpClient.post<MRC>(`/api/mrc/${id}/respond`, {
      decision,
      declineReason,
    });
  }
}
