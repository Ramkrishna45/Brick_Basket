import { httpClient } from "@/lib/api/http-client";

export type UploadFolder =
  | "contracts"
  | "documents"
  | "vendors"
  | "rfq-quotes"
  | "site-updates"
  | "invoices"
  | "general";

export interface UploadedFileMetadata {
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  storageKey: string;
}

interface PresignResponse {
  signedUrl: string;
  token: string;
  path: string;
  publicUrl: string;
}

/**
 * Requests a Supabase Storage presigned upload URL from `/api/upload` and PUTs
 * the file bytes directly, returning the resulting storage key + file metadata.
 */
export async function uploadOptionalFile(
  file: File | null | undefined,
  folder: UploadFolder,
): Promise<UploadedFileMetadata | null> {
  if (!file) return null;

  const contentType = file.type || "application/octet-stream";
  const fileSizeBytes = file.size > 0 ? file.size : 1;

  const presigned = await httpClient.post<PresignResponse>("/api/upload", {
    fileName: file.name,
    contentType,
    fileSizeBytes,
    folder,
  });

  const uploadRes = await fetch(presigned.signedUrl, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: file,
  });

  if (!uploadRes.ok) {
    throw new Error(`File upload failed (${uploadRes.status}).`);
  }

  return {
    fileName: file.name,
    fileType: contentType,
    fileSizeBytes: file.size,
    storageKey: presigned.path,
  };
}
