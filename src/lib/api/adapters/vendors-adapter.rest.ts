import { httpClient } from "@/lib/api/http-client";
import { uploadOptionalFile } from "@/lib/api/upload-helper";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  VendorActor,
  VendorListParams,
  VendorListResult,
  VendorsAdapter,
} from "@/lib/api/adapters/vendors-adapter";
import type {
  CreateVendorAssessmentInput,
  CreateVendorDocumentInput,
  CreateVendorInput,
  CreateVendorPastWorkInput,
  UpdateVendorInput,
  Vendor,
  VendorAssessment,
  VendorDocument,
  VendorPastWorkEntry,
} from "@/types/domain/vendor";

export class RestVendorsAdapter implements VendorsAdapter {
  async list(params: VendorListParams = {}): Promise<VendorListResult> {
    return httpClient.get<VendorListResult>("/api/vendors", { ...params });
  }

  async get(id: string): Promise<Vendor | null> {
    return getOrNull(() => httpClient.get<Vendor>(`/api/vendors/${id}`));
  }

  async create(input: CreateVendorInput, _actor: VendorActor): Promise<Vendor> {
    return httpClient.post<Vendor>("/api/vendors", input);
  }

  async update(id: string, patch: UpdateVendorInput, _actor: VendorActor): Promise<Vendor> {
    return httpClient.patch<Vendor>(`/api/vendors/${id}`, patch);
  }

  async listAssessments(vendorId: string): Promise<VendorAssessment[]> {
    return httpClient.get<VendorAssessment[]>(`/api/vendors/${vendorId}/assessments`);
  }

  async addAssessment(
    vendorId: string,
    input: CreateVendorAssessmentInput,
    _actor: VendorActor,
  ): Promise<VendorAssessment> {
    return httpClient.post<VendorAssessment>(`/api/vendors/${vendorId}/assessments`, input);
  }

  async listPastWork(vendorId: string): Promise<VendorPastWorkEntry[]> {
    return httpClient.get<VendorPastWorkEntry[]>(`/api/vendors/${vendorId}/past-work`);
  }

  async addPastWork(
    vendorId: string,
    input: CreateVendorPastWorkInput,
    _actor: VendorActor,
  ): Promise<VendorPastWorkEntry> {
    return httpClient.post<VendorPastWorkEntry>(`/api/vendors/${vendorId}/past-work`, input);
  }

  async listDocuments(vendorId: string): Promise<VendorDocument[]> {
    return httpClient.get<VendorDocument[]>(`/api/vendors/${vendorId}/documents`);
  }

  async addDocument(
    vendorId: string,
    input: CreateVendorDocumentInput,
    file: File | null,
    _actor: VendorActor,
  ): Promise<VendorDocument> {
    const uploaded = await uploadOptionalFile(file, "vendors");
    return httpClient.post<VendorDocument>(`/api/vendors/${vendorId}/documents`, {
      ...input,
      fileName: uploaded?.fileName ?? "document.pdf",
      fileType: uploaded?.fileType ?? "application/pdf",
      fileSizeBytes: uploaded?.fileSizeBytes ?? 0,
      ...(uploaded?.storageKey ? { storageKey: uploaded.storageKey } : {}),
    });
  }

  getDocumentPreviewUrl(_documentId: string): string | null {
    return null;
  }
}
