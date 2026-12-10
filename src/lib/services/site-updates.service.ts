import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type {
  CreateSiteUpdateInput,
  SiteUpdate,
  SiteUpdateMediaType,
  UpdateSiteUpdateInput,
} from "@/types/domain/site-update";
import type { SiteUpdateListParams } from "@/lib/api/adapters/site-updates-adapter";

function mapSiteUpdate(row: {
  id: string;
  projectId: string;
  updateDate: string;
  remarks: string;
  relatedWorkItem: string | null;
  postedBy: string;
  postedByName: string;
  visibleToCustomer: boolean;
  createdAt: Date;
  updatedAt: Date;
  media: {
    id: string;
    type: string;
    fileName: string;
    fileType: string;
    fileSizeBytes: number;
    caption: string | null;
  }[];
}): SiteUpdate {
  return {
    id: row.id,
    projectId: row.projectId,
    updateDate: row.updateDate,
    remarks: row.remarks,
    media: row.media.map((m) => ({
      id: m.id,
      type: m.type as SiteUpdateMediaType,
      fileName: m.fileName,
      fileType: m.fileType,
      fileSizeBytes: m.fileSizeBytes,
      ...(m.caption ? { caption: m.caption } : {}),
    })),
    ...(row.relatedWorkItem ? { relatedWorkItem: row.relatedWorkItem } : {}),
    postedBy: row.postedBy,
    postedByName: row.postedByName,
    visibleToCustomer: row.visibleToCustomer,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listSiteUpdates(
  params: SiteUpdateListParams = {},
  scopedCustomerId?: string
) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (scopedCustomerId) {
    where.visibleToCustomer = true;
    where.project = { customerId: scopedCustomerId };
  } else if (params.visibleToCustomer !== undefined) {
    where.visibleToCustomer = params.visibleToCustomer;
  }

  if (params.dateFrom || params.dateTo) {
    where.updateDate = {
      ...(params.dateFrom ? { gte: params.dateFrom } : {}),
      ...(params.dateTo ? { lte: params.dateTo } : {}),
    };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.siteUpdate.count({ where }),
    prisma.siteUpdate.findMany({
      where,
      include: { media: true },
      orderBy: [{ updateDate: sortDir }, { createdAt: sortDir }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapSiteUpdate), total, page, pageSize };
}

export async function getSiteUpdateById(id: string) {
  return prisma.siteUpdate.findUnique({
    where: { id },
    include: { media: true, project: { select: { customerId: true } } },
  });
}

export async function createSiteUpdate(
  input: CreateSiteUpdateInput,
  mediaItems: {
    type: SiteUpdateMediaType;
    fileName: string;
    fileType: string;
    fileSizeBytes: number;
    storageKey?: string;
    caption?: string;
  }[],
  actor: { id: string; name: string }
): Promise<SiteUpdate> {
  const project = await prisma.project.findUnique({
    where: { id: input.projectId },
    select: { id: true },
  });
  if (!project) throw new HttpServiceError("VALIDATION_ERROR", "Project not found.", 422);

  const row = await prisma.siteUpdate.create({
    data: {
      projectId: input.projectId,
      updateDate: input.updateDate,
      remarks: input.remarks.trim(),
      relatedWorkItem: input.relatedWorkItem?.trim() || null,
      postedBy: actor.id,
      postedByName: actor.name,
      visibleToCustomer: input.visibleToCustomer,
      media: {
        create: mediaItems.map((m) => ({
          type: m.type,
          fileName: m.fileName,
          fileType: m.fileType,
          fileSizeBytes: m.fileSizeBytes,
          storageKey: m.storageKey ?? null,
          caption: m.caption?.trim() || null,
        })),
      },
    },
    include: { media: true },
  });

  return mapSiteUpdate(row);
}

export async function updateSiteUpdate(
  id: string,
  patch: UpdateSiteUpdateInput
): Promise<SiteUpdate> {
  const existing = await prisma.siteUpdate.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Site update not found.", 404);

  const row = await prisma.siteUpdate.update({
    where: { id },
    data: {
      ...(patch.updateDate !== undefined ? { updateDate: patch.updateDate } : {}),
      ...(patch.remarks !== undefined ? { remarks: patch.remarks.trim() } : {}),
      ...(patch.relatedWorkItem !== undefined
        ? { relatedWorkItem: patch.relatedWorkItem?.trim() || null }
        : {}),
      ...(patch.visibleToCustomer !== undefined
        ? { visibleToCustomer: patch.visibleToCustomer }
        : {}),
    },
    include: { media: true },
  });
  return mapSiteUpdate(row);
}

export { mapSiteUpdate };
