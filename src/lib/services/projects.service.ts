import { prisma } from "@/lib/server/db";
import { HttpServiceError } from "@/lib/server/http";
import type { Project, UpdateProjectInput } from "@/types/domain/project";
import type { ProjectProgressLogEntry, ProjectProgressSource } from "@/types/domain/project-progress-log";

function mapProject(row: {
  id: string;
  name: string;
  location: string;
  customerId: string | null;
  progressPercentage: number;
}): Project {
  return {
    id: row.id,
    name: row.name,
    location: row.location,
    ...(row.customerId ? { customerId: row.customerId } : {}),
    progressPercentage: row.progressPercentage,
  };
}

function mapProgressLog(row: {
  id: string;
  projectId: string;
  previousPercentage: number | null;
  newPercentage: number;
  source: string;
  reason: string | null;
  changedBy: string;
  changedByName: string;
  changedAt: Date;
}): ProjectProgressLogEntry {
  return {
    id: row.id,
    projectId: row.projectId,
    previousPercentage: row.previousPercentage,
    newPercentage: row.newPercentage,
    source: row.source as ProjectProgressSource,
    ...(row.reason ? { reason: row.reason } : {}),
    changedBy: row.changedBy,
    changedByName: row.changedByName,
    changedAt: row.changedAt.toISOString(),
  };
}

export async function listProjects(customerId?: string): Promise<Project[]> {
  const rows = await prisma.project.findMany({
    where: customerId ? { customerId } : undefined,
    orderBy: { createdAt: "asc" },
  });
  return rows.map(mapProject);
}

export async function getProjectById(id: string): Promise<Project | null> {
  const row = await prisma.project.findUnique({ where: { id } });
  return row ? mapProject(row) : null;
}

export async function updateProjectProgress(
  id: string,
  patch: UpdateProjectInput,
  actor: { id: string; name: string }
): Promise<Project> {
  const existing = await prisma.project.findUnique({ where: { id } });
  if (!existing) throw new HttpServiceError("NOT_FOUND", "Project not found.", 404);

  if (patch.progressPercentage === undefined) {
    return mapProject(existing);
  }

  const nextPct = Math.round(patch.progressPercentage * 10) / 10;
  if (nextPct < 0 || nextPct > 100) {
    throw new HttpServiceError("VALIDATION_ERROR", "Progress percentage must be between 0 and 100.", 422);
  }

  const updated = await prisma.$transaction(async (tx) => {
    const project = await tx.project.update({
      where: { id },
      data: { progressPercentage: nextPct },
    });
    await tx.projectProgressLogEntry.create({
      data: {
        projectId: id,
        previousPercentage: existing.progressPercentage,
        newPercentage: nextPct,
        source: patch.source ?? "manual",
        reason: patch.reason?.trim() || null,
        changedBy: actor.id,
        changedByName: actor.name,
      },
    });
    return project;
  });

  return mapProject(updated);
}

export async function listProjectProgressLog(projectId: string): Promise<ProjectProgressLogEntry[]> {
  const rows = await prisma.projectProgressLogEntry.findMany({
    where: { projectId },
    orderBy: { changedAt: "desc" },
  });
  return rows.map(mapProgressLog);
}
