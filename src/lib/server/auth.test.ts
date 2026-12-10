import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFindUnique } = vi.hoisted(() => ({
  mockFindUnique: vi.fn(),
}));

vi.mock("@/lib/server/db", () => ({
  prisma: {
    user: {
      findUnique: mockFindUnique,
    },
  },
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
  })),
}));

import {
  assertCustomerOwnsResource,
  getAuthenticatedContext,
  hashPassword,
  isCustomerOnly,
  requireAnyPermission,
  requireAuth,
  requirePermission,
  resolveScopedCustomerFilter,
  SESSION_COOKIE_NAME,
  signAuthToken,
  verifyPassword,
} from "@/lib/server/auth";
import { apiError, handleRouteError, HttpServiceError } from "@/lib/server/http";

describe("server auth, dual transport, RBAC & customer scoping", () => {
  beforeEach(() => {
    process.env.AUTH_SECRET = "test-secret-for-vitest-only";
    mockFindUnique.mockReset();
  });

  it("hashes and verifies passwords correctly", async () => {
    const hash = await hashPassword("Pass@1234");
    expect(hash).not.toBe("Pass@1234");
    expect(await verifyPassword("Pass@1234", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("authenticates via Authorization Bearer header (Mobile JWT)", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user_approver",
      name: "Approver User",
      email: "approver@brickbasket.in",
      roles: ["approver"],
      isActive: true,
      customerProfile: null,
    });

    const { token } = signAuthToken("user_approver", "approver@brickbasket.in");
    const req = new Request("http://localhost:3000/api/purchase-orders", {
      headers: { Authorization: `Bearer ${token}` },
    });

    const ctx = await getAuthenticatedContext(req);
    expect(ctx).not.toBeNull();
    expect(ctx?.user.id).toBe("user_approver");
    expect(ctx?.user.roles).toEqual(["approver"]);
    expect(ctx?.user.permissions).toContain("po:approve:level2");
    expect(ctx?.customerId).toBeNull();
  });

  it("authenticates via httpOnly bb_session cookie (Web client)", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user_cust_1",
      name: "Arjun Kapoor",
      email: "arjun@example.com",
      roles: ["customer"],
      isActive: true,
      customerProfile: { id: "cust_arjun_kapoor" },
    });

    const { token } = signAuthToken("user_cust_1", "arjun@example.com");
    const req = new Request("http://localhost:3000/api/contracts", {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; theme=light` },
    });

    const ctx = await getAuthenticatedContext(req);
    expect(ctx).not.toBeNull();
    expect(ctx?.customerId).toBe("cust_arjun_kapoor");
    expect(isCustomerOnly(ctx!)).toBe(true);
  });

  it("rejects inactive or unknown users with null / 401 UNAUTHORIZED", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user_disabled",
      name: "Disabled",
      email: "disabled@brickbasket.in",
      roles: ["admin"],
      isActive: false,
      customerProfile: null,
    });

    const { token } = signAuthToken("user_disabled", "disabled@brickbasket.in");
    const req = new Request("http://localhost:3000/api/leads", {
      headers: { Authorization: `Bearer ${token}` },
    });

    await expect(requireAuth(req)).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      status: 401,
    });
  });

  it("enforces requirePermission and requireAnyPermission with 403 FORBIDDEN", async () => {
    mockFindUnique.mockResolvedValue({
      id: "user_eng",
      name: "Site Engineer",
      email: "eng@brickbasket.in",
      roles: ["site_engineer"],
      isActive: true,
      customerProfile: null,
    });

    const { token } = signAuthToken("user_eng", "eng@brickbasket.in");
    const req = new Request("http://localhost:3000/api/finance", {
      headers: { Authorization: `Bearer ${token}` },
    });

    await expect(requirePermission(req, "dpr:write")).resolves.toMatchObject({
      user: { id: "user_eng" },
    });

    await expect(requirePermission(req, "finance:write")).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });

    await expect(requireAnyPermission(req, ["finance:write", "po:approve:level2"])).rejects.toMatchObject({
      code: "FORBIDDEN",
      status: 403,
    });
  });

  it("forces customer-only scoping and throws 404 (not 403) on cross-customer resource access", async () => {
    const customerCtx = {
      user: {
        id: "user_c1",
        name: "Customer One",
        email: "c1@example.com",
        roles: ["customer" as const],
        permissions: ["contracts:read" as const],
      },
      customerId: "cust_1",
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };

    // Query parameter tampering (?customerId=cust_2) is overridden back to cust_1
    expect(resolveScopedCustomerFilter(customerCtx, "cust_2")).toBe("cust_1");

    expect(() => assertCustomerOwnsResource(customerCtx, "cust_1")).not.toThrow();
    expect(() => assertCustomerOwnsResource(customerCtx, "cust_2")).toThrowError(HttpServiceError);

    try {
      assertCustomerOwnsResource(customerCtx, "cust_2");
    } catch (err) {
      expect(err).toMatchObject({ code: "NOT_FOUND", status: 404 });
    }
  });

  it("formats standardized error responses with top-level message + error object", async () => {
    const res = apiError("FORBIDDEN", "Access denied", 403);
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({
      message: "Access denied",
      error: { code: "FORBIDDEN", message: "Access denied" },
    });

    const handled = handleRouteError(new HttpServiceError("VALIDATION_ERROR", "Bad input", 422));
    expect(handled.status).toBe(422);
    await expect(handled.json()).resolves.toEqual({
      message: "Bad input",
      error: { code: "VALIDATION_ERROR", message: "Bad input" },
    });
  });
});
