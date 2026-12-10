import { httpClient } from "@/lib/api/http-client";
import { getOrNull } from "@/lib/api/adapters/adapter-mode";
import type { ProjectActor, ProjectsAdapter } from "@/lib/api/adapters/projects-adapter";
import type { Project, UpdateProjectInput } from "@/types/domain/project";
import type { ProjectProgressLogEntry } from "@/types/domain/project-progress-log";

export class RestProjectsAdapter implements ProjectsAdapter {
  async list(params: { customerId?: string } = {}): Promise<Project[]> {
    return httpClient.get<Project[]>("/api/projects", { ...params });
  }

  async get(id: string): Promise<Project | null> {
    return getOrNull(() => httpClient.get<Project>(`/api/projects/${id}`));
  }

  async update(id: string, patch: UpdateProjectInput, _actor: ProjectActor): Promise<Project> {
    return httpClient.patch<Project>(`/api/projects/${id}`, patch);
  }

  async listProgressLog(projectId: string): Promise<ProjectProgressLogEntry[]> {
    return httpClient.get<ProjectProgressLogEntry[]>(`/api/projects/${projectId}/progress-log`);
  }
}
