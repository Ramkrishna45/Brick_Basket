import { httpClient } from "@/lib/api/http-client";
import type { OpsMetricsAdapter } from "@/lib/api/adapters/ops-metrics-adapter";
import type { CurrentUser } from "@/lib/auth/types";
import type { OpsMetric } from "@/types/domain/ops-metric";

export class RestOpsMetricsAdapter implements OpsMetricsAdapter {
  async getForUser(_user: CurrentUser): Promise<OpsMetric[]> {
    return httpClient.get<OpsMetric[]>("/api/ops-metrics");
  }
}
