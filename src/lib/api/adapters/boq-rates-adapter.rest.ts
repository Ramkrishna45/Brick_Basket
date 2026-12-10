import { httpClient } from "@/lib/api/http-client";
import type { BoqRatesAdapter } from "@/lib/api/adapters/boq-rates-adapter";
import type { BoqRateItem, UpdateBoqRateItemInput } from "@/types/domain/boq-rate-item";

export class RestBoqRatesAdapter implements BoqRatesAdapter {
  async list(): Promise<BoqRateItem[]> {
    return httpClient.get<BoqRateItem[]>("/api/boq-rate-items");
  }

  async update(
    id: string,
    patch: UpdateBoqRateItemInput,
    _actor?: { name: string },
  ): Promise<BoqRateItem> {
    return httpClient.patch<BoqRateItem>(`/api/boq-rate-items/${id}`, patch);
  }
}
