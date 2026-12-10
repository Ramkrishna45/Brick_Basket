import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  BankTransactionActor,
  BankTransactionAdapter,
  BankTransactionListParams,
  BankTransactionListResult,
} from "@/lib/api/adapters/bank-adapter";
import type {
  BankTransaction,
  CreateBankTransactionInput,
  UpdateBankTransactionInput,
} from "@/types/domain/bank-transaction";

export class RestBankTransactionAdapter implements BankTransactionAdapter {
  async list(params: BankTransactionListParams = {}): Promise<BankTransactionListResult> {
    return httpClient.get<BankTransactionListResult>("/api/bank-transactions", { ...params });
  }

  async get(id: string): Promise<BankTransaction | null> {
    return getOrNull(() => httpClient.get<BankTransaction>(`/api/bank-transactions/${id}`));
  }

  async create(
    input: CreateBankTransactionInput,
    _actor: BankTransactionActor,
  ): Promise<BankTransaction> {
    return httpClient.post<BankTransaction>("/api/bank-transactions", input);
  }

  async update(
    id: string,
    patch: UpdateBankTransactionInput,
    _actor: BankTransactionActor,
  ): Promise<BankTransaction> {
    return httpClient.patch<BankTransaction>(`/api/bank-transactions/${id}`, patch);
  }
}
