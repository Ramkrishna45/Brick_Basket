import { ApiError } from "@/lib/api/http-client";

/**
 * Selects REST adapters by default in the live app, while keeping mock adapters
 * active inside Vitest adapter unit suites (unless FORCE_REST_ADAPTER=true) or
 * when NEXT_PUBLIC_USE_MOCK_API=true is explicitly set.
 */
export function shouldUseMockAdapter(): boolean {
  if (process.env.NEXT_PUBLIC_USE_MOCK_API === "true") return true;
  if (
    typeof process !== "undefined" &&
    process.env.VITEST === "true" &&
    process.env.FORCE_REST_ADAPTER !== "true"
  ) {
    return true;
  }
  return false;
}

/** Converts 404 ApiError into null to match adapter `get(id): Promise<T | null>` contracts. */
export async function getOrNull<T>(request: () => Promise<T>): Promise<T | null> {
  try {
    return await request();
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      return null;
    }
    throw err;
  }
}
