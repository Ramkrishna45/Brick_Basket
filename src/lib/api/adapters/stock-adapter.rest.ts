import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  StockActor,
  StockAdapter,
  StockListParams,
  StockListResult,
} from "@/lib/api/adapters/stock-adapter";
import type {
  CreateStockEntryInput,
  MaterialReceiptSummary,
  StockEntry,
  StockMaterial,
  StockTrace,
  UpdateStockEntryInput,
} from "@/types/domain/stock-entry";

export class RestStockAdapter implements StockAdapter {
  async list(params: StockListParams = {}): Promise<StockListResult> {
    return httpClient.get<StockListResult>("/api/stock-entries", { ...params });
  }

  async get(id: string): Promise<StockEntry | null> {
    return getOrNull(() => httpClient.get<StockEntry>(`/api/stock-entries/${id}`));
  }

  async create(input: CreateStockEntryInput, _actor: StockActor): Promise<StockEntry> {
    return httpClient.post<StockEntry>("/api/stock-entries", input);
  }

  async update(
    id: string,
    patch: UpdateStockEntryInput,
    _actor: StockActor,
  ): Promise<StockEntry> {
    return httpClient.patch<StockEntry>(`/api/stock-entries/${id}`, patch);
  }

  async getTrace(
    projectId: string,
    material: StockMaterial,
    date: string,
  ): Promise<StockTrace> {
    return httpClient.get<StockTrace>("/api/stock-entries/trace", {
      projectId,
      material,
      date,
    });
  }

  async getMaterialReceiptSummary(
    projectId: string,
    material: StockMaterial,
  ): Promise<MaterialReceiptSummary> {
    return httpClient.get<MaterialReceiptSummary>("/api/stock-entries/receipt-summary", {
      projectId,
      material,
    });
  }
}
