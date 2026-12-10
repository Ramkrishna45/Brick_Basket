import { z } from "zod";
import { isCustomerOnly, requireAuth } from "@/lib/server/auth";
import { prisma } from "@/lib/server/db";
import { apiError, apiOk, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { getPresignedUploadUrl, getSignedDownloadUrl } from "@/lib/server/storage";

const ALLOWED_FOLDERS = [
  "contracts",
  "documents",
  "vendors",
  "rfq-quotes",
  "site-updates",
  "invoices",
  "general",
] as const;

const BLOCKED_EXTENSIONS = new Set([
  ".html",
  ".htm",
  ".js",
  ".mjs",
  ".cjs",
  ".svg",
  ".exe",
  ".bat",
  ".cmd",
  ".sh",
  ".ps1",
  ".php",
]);

const BLOCKED_CONTENT_TYPES = new Set([
  "text/html",
  "application/javascript",
  "text/javascript",
  "image/svg+xml",
  "application/x-msdownload",
  "application/x-sh",
]);

const uploadRequestSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(120),
  fileSizeBytes: z.number().int().positive().max(100 * 1024 * 1024),
  folder: z.enum(ALLOWED_FOLDERS).default("general"),
});

function hasUnsafeFileName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  const extIdx = lower.lastIndexOf(".");
  if (extIdx !== -1 && BLOCKED_EXTENSIONS.has(lower.slice(extIdx))) {
    return true;
  }
  return fileName.includes("..") || fileName.includes("/") || fileName.includes("\\");
}

function isSafeStoragePath(storagePath: string): boolean {
  if (!storagePath || storagePath.startsWith("/") || storagePath.includes("..") || storagePath.includes("\\")) {
    return false;
  }
  return ALLOWED_FOLDERS.some((folder) => storagePath.startsWith(`${folder}/`));
}

async function canCustomerAccessPath(customerId: string, storagePath: string): Promise<boolean> {
  const [doc, docVersion, contract, media] = await Promise.all([
    prisma.document.findFirst({
      where: {
        storageKey: storagePath,
        visibleToCustomer: true,
        contract: { customerId, status: { not: "draft" } },
      },
      select: { id: true },
    }),
    prisma.documentVersion.findFirst({
      where: {
        storageKey: storagePath,
        document: {
          visibleToCustomer: true,
          contract: { customerId, status: { not: "draft" } },
        },
      },
      select: { id: true },
    }),
    prisma.contract.findFirst({
      where: {
        attachmentStorageKey: storagePath,
        customerId,
        status: { not: "draft" },
      },
      select: { id: true },
    }),
    prisma.siteUpdateMedia.findFirst({
      where: {
        storageKey: storagePath,
        siteUpdate: {
          visibleToCustomer: true,
          project: { customerId },
        },
      },
      select: { id: true },
    }),
  ]);

  return Boolean(doc || docVersion || contract || media);
}

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth(req);
    if (isCustomerOnly(ctx)) {
      return apiError("FORBIDDEN", "Upload not permitted for customer role.", 403);
    }

    const { fileName, contentType, folder } = await parseJsonBody(req, uploadRequestSchema);
    const normalizedType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    if (hasUnsafeFileName(fileName) || BLOCKED_CONTENT_TYPES.has(normalizedType)) {
      return apiError("VALIDATION_ERROR", "Unsupported or unsafe file type.", 422);
    }

    const signed = await getPresignedUploadUrl(fileName, contentType, folder);
    return apiOk(signed);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const path = searchParams.get("path")?.trim();
    if (!path || !isSafeStoragePath(path)) {
      return apiError("BAD_REQUEST", "Invalid or missing file path.", 400);
    }

    if (isCustomerOnly(ctx)) {
      const ownCustomerId = ctx.customerId ?? ctx.user.id;
      const allowed = await canCustomerAccessPath(ownCustomerId, path);
      if (!allowed) {
        return apiError("NOT_FOUND", "File not found.", 404);
      }
    }

    const url = await getSignedDownloadUrl(path, 3600);
    return apiOk({ url });
  } catch (err) {
    return handleRouteError(err);
  }
}
