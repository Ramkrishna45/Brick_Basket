import { httpClient } from "@/lib/api/http-client";
import { uploadOptionalFile } from "@/lib/api/upload-helper";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  RFQActor,
  RFQAdapter,
  RFQListParams,
  RFQListResult,
} from "@/lib/api/adapters/rfq-adapter";
import type {
  CreateRFQInput,
  RFQ,
  RFQLine,
  RFQVendorQuote,
  UpdateRFQInput,
} from "@/types/domain/rfq";

export class RestRFQAdapter implements RFQAdapter {
  async list(params: RFQListParams = {}): Promise<RFQListResult> {
    return httpClient.get<RFQListResult>("/api/rfqs", { ...params });
  }

  async get(id: string): Promise<RFQ | null> {
    return getOrNull(() => httpClient.get<RFQ>(`/api/rfqs/${id}`));
  }

  async listLines(rfqId: string): Promise<RFQLine[]> {
    return httpClient.get<RFQLine[]>(`/api/rfqs/${rfqId}/lines`);
  }

  async listVendorQuotes(rfqId: string): Promise<RFQVendorQuote[]> {
    return httpClient.get<RFQVendorQuote[]>(`/api/rfqs/${rfqId}/vendor-quotes`);
  }

  async create(input: CreateRFQInput, _actor: RFQActor): Promise<RFQ> {
    return httpClient.post<RFQ>("/api/rfqs", input);
  }

  async update(id: string, patch: UpdateRFQInput, _actor: RFQActor): Promise<RFQ> {
    return httpClient.patch<RFQ>(`/api/rfqs/${id}`, patch);
  }

  async setVendorQuote(
    rfqId: string,
    lineId: string,
    vendorId: string,
    rate: number,
    _actor: RFQActor,
    file?: File | null,
    charges?: { freight?: number; loadingCharges?: number; otherCharges?: number },
  ): Promise<RFQVendorQuote> {
    const uploaded = await uploadOptionalFile(file, "rfq-quotes");
    return httpClient.put<RFQVendorQuote>(
      `/api/rfqs/${rfqId}/lines/${lineId}/quotes/${vendorId}`,
      {
        rate,
        ...(charges?.freight !== undefined ? { freight: charges.freight } : {}),
        ...(charges?.loadingCharges !== undefined
          ? { loadingCharges: charges.loadingCharges }
          : {}),
        ...(charges?.otherCharges !== undefined ? { otherCharges: charges.otherCharges } : {}),
        ...(uploaded
          ? {
              attachmentFileName: uploaded.fileName,
              attachmentFileType: uploaded.fileType,
              attachmentFileSizeBytes: uploaded.fileSizeBytes,
              attachmentStorageKey: uploaded.storageKey,
            }
          : {}),
      },
    );
  }

  async removeVendorQuote(
    rfqId: string,
    lineId: string,
    vendorId: string,
    _actor: RFQActor,
  ): Promise<void> {
    await httpClient.delete<void>(`/api/rfqs/${rfqId}/lines/${lineId}/quotes/${vendorId}`);
  }

  async selectVendor(
    rfqId: string,
    lineId: string,
    vendorId: string | null,
    _actor: RFQActor,
  ): Promise<RFQLine> {
    return httpClient.post<RFQLine>(`/api/rfqs/${rfqId}/lines/${lineId}/select-vendor`, {
      vendorId,
    });
  }

  async finalize(rfqId: string, _actor: RFQActor): Promise<RFQ> {
    return httpClient.post<RFQ>(`/api/rfqs/${rfqId}/finalize`);
  }

  getQuotePreviewUrl(_quoteId: string): string | null {
    return null;
  }
}
