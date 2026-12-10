import { httpClient } from "@/lib/api/http-client";
import { uploadOptionalFile } from "@/lib/api/upload-helper";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  SiteUpdateActor,
  SiteUpdateListParams,
  SiteUpdateListResult,
  SiteUpdatesAdapter,
} from "@/lib/api/adapters/site-updates-adapter";
import type {
  CreateSiteUpdateInput,
  SiteUpdate,
  UpdateSiteUpdateInput,
} from "@/types/domain/site-update";

export class RestSiteUpdatesAdapter implements SiteUpdatesAdapter {
  async list(params: SiteUpdateListParams = {}): Promise<SiteUpdateListResult> {
    return httpClient.get<SiteUpdateListResult>("/api/site-updates", { ...params });
  }

  async get(id: string): Promise<SiteUpdate | null> {
    return getOrNull(() => httpClient.get<SiteUpdate>(`/api/site-updates/${id}`));
  }

  async create(
    input: CreateSiteUpdateInput,
    files: File[],
    mediaMeta: { type: "photo" | "video"; caption?: string }[],
    _actor: SiteUpdateActor,
  ): Promise<SiteUpdate> {
    const media = await Promise.all(
      mediaMeta.map(async (meta, idx) => {
        const file = files[idx];
        const uploaded = await uploadOptionalFile(file, "site-updates");
        return {
          type: meta.type,
          fileName: uploaded?.fileName ?? file?.name ?? `media-${idx + 1}`,
          fileType:
            uploaded?.fileType ??
            file?.type ??
            (meta.type === "video" ? "video/mp4" : "image/jpeg"),
          fileSizeBytes: uploaded?.fileSizeBytes ?? file?.size ?? 0,
          ...(uploaded?.storageKey ? { storageKey: uploaded.storageKey } : {}),
          ...(meta.caption ? { caption: meta.caption } : {}),
        };
      }),
    );

    return httpClient.post<SiteUpdate>("/api/site-updates", {
      ...input,
      media,
    });
  }

  async update(id: string, patch: UpdateSiteUpdateInput): Promise<SiteUpdate> {
    return httpClient.patch<SiteUpdate>(`/api/site-updates/${id}`, patch);
  }

  getPreviewUrl(_mediaId: string): string | null {
    return null;
  }
}
