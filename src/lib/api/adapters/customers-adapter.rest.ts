import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type { CustomerActor, CustomersAdapter } from "@/lib/api/adapters/customers-adapter";
import type { CreateCustomerInput, Customer, UpdateCustomerInput } from "@/types/domain/customer";

export class RestCustomersAdapter implements CustomersAdapter {
  async list(): Promise<Customer[]> {
    return httpClient.get<Customer[]>("/api/customers");
  }

  async get(id: string): Promise<Customer | null> {
    return getOrNull(() => httpClient.get<Customer>(`/api/customers/${id}`));
  }

  async create(input: CreateCustomerInput, _actor: CustomerActor): Promise<Customer> {
    return httpClient.post<Customer>("/api/customers", input);
  }

  async update(id: string, patch: UpdateCustomerInput, _actor: CustomerActor): Promise<Customer> {
    return httpClient.patch<Customer>(`/api/customers/${id}`, patch);
  }
}
