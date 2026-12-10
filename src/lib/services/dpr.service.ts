import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { nextPrefixedNumber } from "@/lib/server/sequences";
import { getDPRWorkItem } from "@/lib/constants/dpr-work-items";
import type {
  CreateDPRInput,
  CreateDPRWorkItemInput,
  DPR,
  DPRManpowerCategory,
  DPRManpowerEntry,
  DPRWorkItemEntry,
  UpdateDPRInput,
} from "@/types/domain/dpr";
import type { DPRListParams, DPRWorkItemHistoryEntry } from "@/lib/api/adapters/dpr-adapter";

function buildDprScheduleSourceKey(
  dprId: string,
  workItemMasterId: string,
  location: string | null | undefined
): string {
  return `${dprId}:${workItemMasterId}:${location ?? ""}`;
}

function mapDPR(row: {
  id: string;
  projectId: string;
  dprNumber: string;
  reportDate: string;
  preparedBy: string;
  preparedByName: string;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): DPR {
  return {
    id: row.id,
    projectId: row.projectId,
    dprNumber: row.dprNumber,
    reportDate: row.reportDate,
    preparedBy: row.preparedBy,
    preparedByName: row.preparedByName,
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapManpower(row: {
  id: string;
  dprId: string;
  category: string;
  skilled: number;
  unskilled: number;
  agency: string | null;
  createdAt: Date;
}): DPRManpowerEntry {
  return {
    id: row.id,
    dprId: row.dprId,
    category: row.category as DPRManpowerCategory,
    skilled: row.skilled,
    unskilled: row.unskilled,
    ...(row.agency ? { agency: row.agency } : {}),
    createdAt: row.createdAt.toISOString(),
  };
}

function mapWorkItem(row: {
  id: string;
  dprId: string;
  workItemMasterId: string;
  otherDescription: string | null;
  otherUom: string | null;
  location: string | null;
  plannedQty: number;
  todayQty: number;
  remarks: string | null;
  scheduleActivityId: string | null;
  createdAt: Date;
}): DPRWorkItemEntry {
  return {
    id: row.id,
    dprId: row.dprId,
    workItemMasterId: row.workItemMasterId,
    ...(row.otherDescription ? { otherDescription: row.otherDescription } : {}),
    ...(row.otherUom ? { otherUom: row.otherUom } : {}),
    ...(row.location ? { location: row.location } : {}),
    plannedQty: row.plannedQty,
    todayQty: row.todayQty,
    ...(row.remarks ? { remarks: row.remarks } : {}),
    scheduleActivityId: row.scheduleActivityId,
    createdAt: row.createdAt.toISOString(),
  };
}

function assertValidWorkItems(items: CreateDPRWorkItemInput[]) {
  for (const item of items) {
    if (!getDPRWorkItem(item.workItemMasterId)) {
      throw new HttpServiceError("VALIDATION_ERROR", "Unrecognized DPR work item master ID.", 422);
    }
  }
}

async function pushScheduleUpdatesTx(
  tx: Prisma.TransactionClient,
  dpr: { id: string; projectId: string; dprNumber: string; reportDate: string },
  lines: {
    workItemMasterId: string;
    location: string | null;
    todayQty: number;
    scheduleActivityId: string | null;
  }[],
  actor: { id: string; name: string }
) {
  for (const line of lines) {
    if (!line.scheduleActivityId) continue;

    const activity = await tx.scheduleActivity.findUnique({
      where: { id: line.scheduleActivityId },
      select: { id: true, projectId: true, uom: true },
    });
    // Skip stale/cross-project link gracefully without failing DPR save
    if (!activity || activity.projectId !== dpr.projectId) continue;

    const sourceKey = buildDprScheduleSourceKey(dpr.id, line.workItemMasterId, line.location);
    const existingProgress = await tx.scheduleProgressEntry.findMany({
      where: { activityId: activity.id },
      orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
    });

    const baselineCandidates = existingProgress.filter(
      (p) => !(p.sourceType === "dpr" && p.sourceKey === sourceKey)
    );
    const latestExecuted = baselineCandidates[0]?.executedQuantity ?? 0;
    const cumulative = latestExecuted + line.todayQty;
    const remarks = `Auto-recorded from DPR ${dpr.dprNumber} (+${line.todayQty} ${activity.uom} today)`;

    const existingForSource = existingProgress.find(
      (p) => p.sourceType === "dpr" && p.sourceKey === sourceKey
    );

    if (existingForSource) {
      await tx.scheduleProgressEntry.update({
        where: { id: existingForSource.id },
        data: {
          recordedAt: dpr.reportDate,
          executedQuantity: cumulative,
          recordedBy: actor.id,
          recordedByName: actor.name,
          remarks,
        },
      });
    } else {
      await tx.scheduleProgressEntry.create({
        data: {
          activityId: activity.id,
          recordedAt: dpr.reportDate,
          executedQuantity: cumulative,
          recordedBy: actor.id,
          recordedByName: actor.name,
          remarks,
          sourceType: "dpr",
          sourceKey,
        },
      });
    }
  }
}

export async function listDPRs(params: DPRListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "reportDate";
  const sortDir = params.sortDir === "asc" ? "asc" : "desc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.dateFrom || params.dateTo) {
    where.reportDate = {
      ...(params.dateFrom ? { gte: params.dateFrom } : {}),
      ...(params.dateTo ? { lte: params.dateTo } : {}),
    };
  }
  if (params.search) {
    where.dprNumber = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.dPR.count({ where }),
    prisma.dPR.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapDPR), total, page, pageSize };
}

export async function getDPRById(id: string): Promise<DPR | null> {
  const row = await prisma.dPR.findUnique({ where: { id } });
  return row ? mapDPR(row) : null;
}

export async function listDPRManpower(dprId: string): Promise<DPRManpowerEntry[]> {
  const rows = await prisma.dPRManpowerEntry.findMany({ where: { dprId } });
  return rows.map(mapManpower);
}

export async function listDPRWorkItems(dprId: string): Promise<DPRWorkItemEntry[]> {
  const rows = await prisma.dPRWorkItemEntry.findMany({ where: { dprId } });
  return rows.map(mapWorkItem);
}

export async function listDPRWorkItemHistory(
  projectId: string
): Promise<DPRWorkItemHistoryEntry[]> {
  const rows = await prisma.dPRWorkItemEntry.findMany({
    where: { dpr: { projectId } },
    include: { dpr: true },
    orderBy: [{ dpr: { reportDate: "asc" } }, { createdAt: "asc" }],
  });
  return rows.map((row) => ({
    dpr: mapDPR(row.dpr),
    line: mapWorkItem(row),
  }));
}

export async function createDPR(
  input: CreateDPRInput,
  actor: { id: string; name: string }
): Promise<DPR> {
  assertValidWorkItems(input.workItems);

  const created = await prisma.$transaction(async (tx) => {
    const dprNumber = await nextPrefixedNumber("DPR", 4, tx);
    const dpr = await tx.dPR.create({
      data: {
        projectId: input.projectId,
        dprNumber,
        reportDate: input.reportDate,
        preparedBy: actor.id,
        preparedByName: actor.name,
        notes: input.notes?.trim() || null,
        manpower: {
          create: input.manpower.map((m) => ({
            category: m.category,
            skilled: m.skilled,
            unskilled: m.unskilled,
            agency: m.agency?.trim() || null,
          })),
        },
        workItems: {
          create: input.workItems.map((w) => ({
            workItemMasterId: w.workItemMasterId,
            otherDescription: w.otherDescription?.trim() || null,
            otherUom: w.otherUom?.trim() || null,
            location: w.location?.trim() || null,
            plannedQty: w.plannedQty,
            todayQty: w.todayQty,
            remarks: w.remarks?.trim() || null,
            scheduleActivityId: w.scheduleActivityId ?? null,
          })),
        },
      },
      include: { workItems: true },
    });

    await pushScheduleUpdatesTx(tx, dpr, dpr.workItems, actor);
    return dpr;
  });

  return mapDPR(created);
}

export async function updateDPR(
  id: string,
  patch: UpdateDPRInput,
  actor: { id: string; name: string }
): Promise<DPR> {
  const existing = await prisma.dPR.findUnique({
    where: { id },
    include: { workItems: true },
  });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "DPR not found.", 404);

  if (patch.workItems) {
    assertValidWorkItems(patch.workItems);
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (patch.manpower) {
      await tx.dPRManpowerEntry.deleteMany({ where: { dprId: id } });
    }

    let newLinkedPairKeys: Set<string> | null = null;
    if (patch.workItems) {
      const oldLinkedPairs = existing.workItems
        .filter((l) => !!l.scheduleActivityId)
        .map((l) => ({
          activityId: l.scheduleActivityId!,
          sourceKey: buildDprScheduleSourceKey(id, l.workItemMasterId, l.location),
        }));

      newLinkedPairKeys = new Set(
        patch.workItems
          .filter((l) => !!l.scheduleActivityId)
          .map(
            (l) =>
              `${l.scheduleActivityId}::${buildDprScheduleSourceKey(
                id,
                l.workItemMasterId,
                l.location?.trim() || null
              )}`
          )
      );

      for (const pair of oldLinkedPairs) {
        if (!newLinkedPairKeys.has(`${pair.activityId}::${pair.sourceKey}`)) {
          await tx.scheduleProgressEntry.deleteMany({
            where: {
              activityId: pair.activityId,
              sourceType: "dpr",
              sourceKey: pair.sourceKey,
            },
          });
        }
      }

      await tx.dPRWorkItemEntry.deleteMany({ where: { dprId: id } });
    }

    const row = await tx.dPR.update({
      where: { id },
      data: {
        ...(patch.reportDate !== undefined ? { reportDate: patch.reportDate } : {}),
        ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
        ...(patch.manpower
          ? {
              manpower: {
                create: patch.manpower.map((m) => ({
                  category: m.category,
                  skilled: m.skilled,
                  unskilled: m.unskilled,
                  agency: m.agency?.trim() || null,
                })),
              },
            }
          : {}),
        ...(patch.workItems
          ? {
              workItems: {
                create: patch.workItems.map((w) => ({
                  workItemMasterId: w.workItemMasterId,
                  otherDescription: w.otherDescription?.trim() || null,
                  otherUom: w.otherUom?.trim() || null,
                  location: w.location?.trim() || null,
                  plannedQty: w.plannedQty,
                  todayQty: w.todayQty,
                  remarks: w.remarks?.trim() || null,
                  scheduleActivityId: w.scheduleActivityId ?? null,
                })),
              },
            }
          : {}),
      },
      include: { workItems: true },
    });

    if (patch.workItems) {
      await pushScheduleUpdatesTx(tx, row, row.workItems, actor);
    }

    return row;
  });

  return mapDPR(updated);
}
