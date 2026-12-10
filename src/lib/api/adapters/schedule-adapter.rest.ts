import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type {
  ScheduleActor,
  ScheduleAdapter,
  ScheduleListParams,
  ScheduleListResult,
} from "@/lib/api/adapters/schedule-adapter";
import type {
  CreateScheduleActivityInput,
  CreateScheduleProgressInput,
  ScheduleActivity,
  ScheduleProgressEntry,
  UpdateScheduleActivityInput,
} from "@/types/domain/project-schedule";

export class RestScheduleAdapter implements ScheduleAdapter {
  async list(params: ScheduleListParams = {}): Promise<ScheduleListResult> {
    return httpClient.get<ScheduleListResult>("/api/schedule-activities", { ...params });
  }

  async get(id: string): Promise<ScheduleActivity | null> {
    return getOrNull(() => httpClient.get<ScheduleActivity>(`/api/schedule-activities/${id}`));
  }

  async create(
    input: CreateScheduleActivityInput,
    _actor: ScheduleActor,
  ): Promise<ScheduleActivity> {
    return httpClient.post<ScheduleActivity>("/api/schedule-activities", input);
  }

  async update(
    id: string,
    patch: UpdateScheduleActivityInput,
    _actor: ScheduleActor,
  ): Promise<ScheduleActivity> {
    return httpClient.patch<ScheduleActivity>(`/api/schedule-activities/${id}`, patch);
  }

  async listProgress(activityId: string): Promise<ScheduleProgressEntry[]> {
    return httpClient.get<ScheduleProgressEntry[]>(
      `/api/schedule-activities/${activityId}/progress`,
    );
  }

  async listProgressForActivities(
    activityIds: string[],
  ): Promise<Map<string, ScheduleProgressEntry[]>> {
    if (activityIds.length === 0) return new Map();
    const record = await httpClient.get<Record<string, ScheduleProgressEntry[]>>(
      "/api/schedule-activities/progress-summary",
      { activityIds: activityIds.join(",") },
    );
    const map = new Map<string, ScheduleProgressEntry[]>();
    for (const id of activityIds) {
      map.set(id, record[id] ?? []);
    }
    return map;
  }

  async addProgress(
    activityId: string,
    input: CreateScheduleProgressInput,
    _actor: ScheduleActor,
  ): Promise<ScheduleProgressEntry> {
    return httpClient.post<ScheduleProgressEntry>(
      `/api/schedule-activities/${activityId}/progress`,
      input,
    );
  }

  async upsertProgressFromSource(
    activityId: string,
    _sourceType: "dpr",
    _sourceKey: string,
    input: CreateScheduleProgressInput,
    actor: ScheduleActor,
  ): Promise<ScheduleProgressEntry> {
    // Reconciled server-side inside dprs.service.ts; fallback post for direct calls
    return this.addProgress(activityId, input, actor);
  }

  async removeProgressBySource(
    _activityId: string,
    _sourceType: "dpr",
    _sourceKey: string,
  ): Promise<void> {
    // Reconciled transactionally inside PATCH /api/dprs/:id
  }
}
