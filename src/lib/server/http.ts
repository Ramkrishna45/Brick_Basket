import { NextResponse } from "next/server";
import type { ZodSchema } from "zod";

/**
 * Standardized API response helpers matching docs/API_CONTRACTS.md & docs/ERROR_HANDLING.md.
 * Error shape is always { error: { code, message } } so http-client.ts surfaces `.message` cleanly.
 */

export type ErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function apiCreated<T>(data: T) {
  return NextResponse.json(data, { status: 201 });
}

export function apiNoContent() {
  return new NextResponse(null, { status: 204 });
}

export function apiList<T>(items: T[], total: number, page: number, pageSize: number) {
  return NextResponse.json({ items, total, page, pageSize }, { status: 200 });
}

export function apiError(code: ErrorCode, message: string, status: number) {
  return NextResponse.json({ message, error: { code, message } }, { status });
}

export class HttpServiceError extends Error {
  code: ErrorCode;
  status: number;

  constructor(code: ErrorCode, message: string, status: number) {
    super(message);
    this.name = "HttpServiceError";
    this.code = code;
    this.status = status;
  }
}

export function handleRouteError(err: unknown) {
  if (err instanceof HttpServiceError) {
    return apiError(err.code, err.message, err.status);
  }
  console.error("[API Route Error]", err);
  return apiError("INTERNAL_ERROR", "An unexpected error occurred. Please try again.", 500);
}

export async function parseJsonBody<T>(req: Request, schema: ZodSchema<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new HttpServiceError("BAD_REQUEST", "Invalid JSON request body.", 400);
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.join(".") || "body"}: ${firstIssue.message}`
      : "Validation failed.";
    throw new HttpServiceError("VALIDATION_ERROR", message, 422);
  }
  return parsed.data;
}

export function parsePagination(searchParams: URLSearchParams) {
  const pageRaw = Number(searchParams.get("page") ?? "1");
  const pageSizeRaw = Number(searchParams.get("pageSize") ?? "20");
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const pageSize =
    Number.isFinite(pageSizeRaw) && pageSizeRaw >= 1 ? Math.min(Math.floor(pageSizeRaw), 500) : 20;
  const sortBy = searchParams.get("sortBy") ?? undefined;
  const sortDir = searchParams.get("sortDir") === "asc" ? ("asc" as const) : ("desc" as const);
  const search = searchParams.get("search")?.trim() || undefined;
  return { page, pageSize, sortBy, sortDir, search, skip: (page - 1) * pageSize };
}
