import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import { validateMonthlyPlan } from "@/components/schedule/schedule-monthly-plan-math";
import type {
  CreateScheduleActivityInput,
  CreateScheduleProgressInput,
  ScheduleActivity,
  ScheduleMonthlyPlanEntry,
  ScheduleProgressEntry,
  UpdateScheduleActivityInput,
} from "@/types/domain/project-schedule";
import type { ScheduleListParams } from "@/lib/api/adapters/schedule-adapter";

function mapActivity(row: {
  id: string;
  projectId: string;
  activity: string;
  uom: string;
  quantity: number;
  plannedStart: string;
  plannedEnd: string;
  sequence: number;
  monthlyPlan: unknown;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}): ScheduleActivity {
  const plan = Array.isArray(row.monthlyPlan)
    ? (row.monthlyPlan as ScheduleMonthlyPlanEntry[])
    : [];
  return {
    id: row.id,
    projectId: row.projectId,
    activity: row.activity,
    uom: row.uom,
    quantity: row.quantity,
    plannedStart: row.plannedStart,
    plannedEnd: row.plannedEnd,
    sequence: row.sequence,
    monthlyPlan: plan,
    ...(row.notes ? { notes: row.notes } : {}),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapProgress(row: {
  id: string;
  activityId: string;
  recordedAt: string;
  executedQuantity: number;
  recordedBy: string;
  recordedByName: string;
  remarks: string | null;
  sourceType: string | null;
  sourceKey: string | null;
  createdAt: Date;
}): ScheduleProgressEntry {
  return {
    id: row.id,
    activityId: row.activityId,
    recordedAt: row.recordedAt,
    executedQuantity: row.executedQuantity,
    recordedBy: row.recordedBy,
    recordedByName: row.recordedByName,
    ...(row.remarks ? { remarks: row.remarks } : {}),
    createdAt: row.createdAt.toISOString(),
    ...(row.sourceType === "dpr" && row.sourceKey
      ? { source: { type: "dpr" as const, key: row.sourceKey } }
      : {}),
  };
}

export async function listScheduleActivities(params: ScheduleListParams = {}) {
  const page = params.page && params.page >= 1 ? params.page : 1;
  const pageSize = params.pageSize && params.pageSize >= 1 ? Math.min(params.pageSize, 500) : 20;
  const sortBy = params.sortBy ?? "sequence";
  const sortDir = params.sortDir === "desc" ? "desc" : "asc";

  const where: Record<string, unknown> = {};
  if (params.projectId) where.projectId = params.projectId;
  if (params.search) {
    where.activity = { contains: params.search.trim(), mode: "insensitive" };
  }

  const [total, rows] = await prisma.$transaction([
    prisma.scheduleActivity.count({ where }),
    prisma.scheduleActivity.findMany({
      where,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return { items: rows.map(mapActivity), total, page, pageSize };
}

export async function getScheduleActivityById(id: string): Promise<ScheduleActivity | null> {
  const row = await prisma.scheduleActivity.findUnique({ where: { id } });
  return row ? mapActivity(row) : null;
}

export async function createScheduleActivity(
  input: CreateScheduleActivityInput
): Promise<ScheduleActivity> {
  const monthlyPlan = input.monthlyPlan ?? [];
  if (monthlyPlan.length > 0) {
    const err = validateMonthlyPlan(input.quantity, monthlyPlan);
    if (err) throw new HttpServiceError("VALIDATION_ERROR", err, 422);
  }

  let sequence = input.sequence;
  if (sequence === undefined) {
    const maxRow = await prisma.scheduleActivity.findFirst({
      where: { projectId: input.projectId },
      orderBy: { sequence: "desc" },
      select: { sequence: true },
    });
    sequence = (maxRow?.sequence ?? 0) + 1;
  }

  const row = await prisma.scheduleActivity.create({
    data: {
      projectId: input.projectId,
      activity: input.activity.trim(),
      uom: input.uom.trim(),
      quantity: input.quantity,
      plannedStart: input.plannedStart,
      plannedEnd: input.plannedEnd,
      sequence,
      monthlyPlan: monthlyPlan as unknown as object,
      notes: input.notes?.trim() || null,
    },
  });
  return mapActivity(row);
}

export async function updateScheduleActivity(
  id: string,
  patch: UpdateScheduleActivityInput
): Promise<ScheduleActivity> {
  const existing = await prisma.scheduleActivity.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Schedule activity not found.", 404);

  const nextQty = patch.quantity ?? existing.quantity;
  const nextPlan =
    patch.monthlyPlan ??
    (Array.isArray(existing.monthlyPlan) ? (existing.monthlyPlan as unknown as ScheduleMonthlyPlanEntry[]) : []);

  if (nextPlan.length > 0) {
    const err = validateMonthlyPlan(nextQty, nextPlan);
    if (err) throw new HttpServiceError("VALIDATION_ERROR", err, 422);
  }

  const row = await prisma.scheduleActivity.update({
    where: { id },
    data: {
      ...(patch.activity !== undefined ? { activity: patch.activity.trim() } : {}),
      ...(patch.uom !== undefined ? { uom: patch.uom.trim() } : {}),
      ...(patch.quantity !== undefined ? { quantity: patch.quantity } : {}),
      ...(patch.plannedStart !== undefined ? { plannedStart: patch.plannedStart } : {}),
      ...(patch.plannedEnd !== undefined ? { plannedEnd: patch.plannedEnd } : {}),
      ...(patch.sequence !== undefined ? { sequence: patch.sequence } : {}),
      ...(patch.monthlyPlan !== undefined ? { monthlyPlan: patch.monthlyPlan as unknown as object } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes?.trim() || null } : {}),
    },
  });
  return mapActivity(row);
}

export async function listScheduleProgress(activityId: string): Promise<ScheduleProgressEntry[]> {
  const rows = await prisma.scheduleProgressEntry.findMany({
    where: { activityId },
    orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
  });
  return rows.map(mapProgress);
}

export async function listScheduleProgressBulk(
  activityIds: string[]
): Promise<Record<string, ScheduleProgressEntry[]>> {
  const result: Record<string, ScheduleProgressEntry[]> = {};
  for (const id of activityIds) result[id] = [];
  if (activityIds.length === 0) return result;

  const rows = await prisma.scheduleProgressEntry.findMany({
    where: { activityId: { in: activityIds } },
    orderBy: [{ recordedAt: "desc" }, { createdAt: "desc" }],
  });

  for (const row of rows) {
    const mapped = mapProgress(row);
    if (!result[mapped.activityId]) result[mapped.activityId] = [];
    result[mapped.activityId]!.push(mapped);
  }
  return result;
}

export async function addScheduleProgress(
  activityId: string,
  input: CreateScheduleProgressInput,
  actor: { id: string; name: string }
): Promise<ScheduleProgressEntry> {
  const activity = await prisma.scheduleActivity.findUnique({ where: { id: activityId }, select: { id: true } });
  if (!activity) throw new HttpServiceError("NOT_FOUND", "Schedule activity not found.", 404);

  const row = await prisma.scheduleProgressEntry.create({
    data: {
      activityId,
      recordedAt: input.recordedAt,
      executedQuantity: input.executedQuantity,
      recordedBy: actor.id,
      recordedByName: actor.name,
      remarks: input.remarks?.trim() || null,
    },
  });
  return mapProgress(row);
}
