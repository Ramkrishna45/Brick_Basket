import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  PaymentActor,
  PaymentAdapter,
  PaymentListParams,
  PaymentListResult,
} from "@/lib/api/adapters/payments-adapter";
import type { CreatePaymentInput, Payment, UpdatePaymentInput } from "@/types/domain/payment";

export class RestPaymentAdapter implements PaymentAdapter {
  async list(params: PaymentListParams = {}): Promise<PaymentListResult> {
    return httpClient.get<PaymentListResult>("/api/payments", { ...params });
  }

  async get(id: string): Promise<Payment | null> {
    return getOrNull(() => httpClient.get<Payment>(`/api/payments/${id}`));
  }

  async create(input: CreatePaymentInput, _actor: PaymentActor): Promise<Payment> {
    return httpClient.post<Payment>("/api/payments", input);
  }

  async update(id: string, patch: UpdatePaymentInput, _actor: PaymentActor): Promise<Payment> {
    return httpClient.patch<Payment>(`/api/payments/${id}`, patch);
  }
}
