import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  FixedAssetActor,
  FixedAssetListParams,
  FixedAssetListResult,
  FixedAssetsAdapter,
} from "@/lib/api/adapters/fixed-assets-adapter";
import type {
  CreateFixedAssetInput,
  FixedAsset,
  UpdateFixedAssetInput,
} from "@/types/domain/fixed-asset";

export class RestFixedAssetsAdapter implements FixedAssetsAdapter {
  async list(params: FixedAssetListParams = {}): Promise<FixedAssetListResult> {
    return httpClient.get<FixedAssetListResult>("/api/fixed-assets", { ...params });
  }

  async get(id: string): Promise<FixedAsset | null> {
    return getOrNull(() => httpClient.get<FixedAsset>(`/api/fixed-assets/${id}`));
  }

  async create(input: CreateFixedAssetInput, _actor: FixedAssetActor): Promise<FixedAsset> {
    return httpClient.post<FixedAsset>("/api/fixed-assets", input);
  }

  async update(
    id: string,
    patch: UpdateFixedAssetInput,
    _actor: FixedAssetActor,
  ): Promise<FixedAsset> {
    return httpClient.patch<FixedAsset>(`/api/fixed-assets/${id}`, patch);
  }
}
