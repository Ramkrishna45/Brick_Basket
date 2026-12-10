import { httpClient } from "@/lib/api/http-client";
import type { CostToCompleteAdapter } from "@/lib/api/adapters/cost-to-complete-adapter";
import type { CostToCompleteSummary } from "@/types/domain/cost-to-complete";

export class RestCostToCompleteAdapter implements CostToCompleteAdapter {
  async getSummary(projectId: string): Promise<CostToCompleteSummary> {
    return httpClient.get<CostToCompleteSummary>("/api/cost-to-complete", { projectId });
  }
}
