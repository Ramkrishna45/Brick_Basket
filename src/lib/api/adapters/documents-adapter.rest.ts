import { httpClient } from "@/lib/api/http-client";
import { uploadOptionalFile } from "@/lib/api/upload-helper";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  DocumentActor,
  DocumentListParams,
  DocumentListResult,
  DocumentsAdapter,
} from "@/lib/api/adapters/documents-adapter";
import type {
  CreateDocumentInput,
  Document,
  DocumentVersion,
  UpdateDocumentInput,
  UploadNewVersionInput,
} from "@/types/domain/document";

export class RestDocumentsAdapter implements DocumentsAdapter {
  async list(params: DocumentListParams = {}): Promise<DocumentListResult> {
    return httpClient.get<DocumentListResult>("/api/documents", { ...params });
  }

  async get(id: string): Promise<Document | null> {
    return getOrNull(() => httpClient.get<Document>(`/api/documents/${id}`));
  }

  async create(
    input: CreateDocumentInput,
    file: File | null,
    _actor: DocumentActor,
  ): Promise<Document> {
    const uploaded = await uploadOptionalFile(file, "documents");
    return httpClient.post<Document>("/api/documents", {
      ...input,
      fileName: uploaded?.fileName ?? input.fileName ?? "document.pdf",
      fileType: uploaded?.fileType ?? input.fileType ?? "application/pdf",
      fileSizeBytes: uploaded?.fileSizeBytes ?? input.fileSizeBytes ?? 0,
      ...(uploaded?.storageKey ? { storageKey: uploaded.storageKey } : {}),
    });
  }

  async update(
    id: string,
    patch: UpdateDocumentInput,
    _actor: DocumentActor,
  ): Promise<Document> {
    return httpClient.patch<Document>(`/api/documents/${id}`, patch);
  }

  async uploadNewVersion(
    id: string,
    input: UploadNewVersionInput,
    file: File | null,
    _actor: DocumentActor,
  ): Promise<Document> {
    const uploaded = await uploadOptionalFile(file, "documents");
    return httpClient.post<Document>(`/api/documents/${id}/versions`, {
      fileName: uploaded?.fileName ?? "document.pdf",
      fileType: uploaded?.fileType ?? "application/pdf",
      fileSizeBytes: uploaded?.fileSizeBytes ?? 0,
      ...(uploaded?.storageKey ? { storageKey: uploaded.storageKey } : {}),
      note: input.note,
    });
  }

  async listVersions(documentId: string): Promise<DocumentVersion[]> {
    return httpClient.get<DocumentVersion[]>(`/api/documents/${documentId}/versions`);
  }

  getPreviewUrl(_documentId: string): string | null {
    return null;
  }
}
