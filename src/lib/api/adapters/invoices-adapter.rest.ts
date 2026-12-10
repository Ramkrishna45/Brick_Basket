import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  InvoiceActor,
  InvoiceAdapter,
  InvoiceListParams,
  InvoiceListResult,
} from "@/lib/api/adapters/invoices-adapter";
import type { CreateInvoiceInput, Invoice, UpdateInvoiceInput } from "@/types/domain/invoice";

export class RestInvoiceAdapter implements InvoiceAdapter {
  async list(params: InvoiceListParams = {}): Promise<InvoiceListResult> {
    return httpClient.get<InvoiceListResult>("/api/invoices", { ...params });
  }

  async get(id: string): Promise<Invoice | null> {
    return getOrNull(() => httpClient.get<Invoice>(`/api/invoices/${id}`));
  }

  async create(input: CreateInvoiceInput, _actor: InvoiceActor): Promise<Invoice> {
    return httpClient.post<Invoice>("/api/invoices", input);
  }

  async update(id: string, patch: UpdateInvoiceInput, _actor: InvoiceActor): Promise<Invoice> {
    return httpClient.patch<Invoice>(`/api/invoices/${id}`, patch);
  }
}
