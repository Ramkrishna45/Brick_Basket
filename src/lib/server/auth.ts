import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { HttpServiceError } from "./http";
import {
  permissionsForRoles,
  type PermissionKey,
  type Role,
} from "@/lib/permissions/permissions";
import type { CurrentUser, Session } from "@/lib/auth/types";

export const SESSION_COOKIE_NAME = "bb_session";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

function getJwtSecret(): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret) {
    throw new Error("Missing AUTH_SECRET or NEXTAUTH_SECRET environment variable.");
  }
  return secret;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export interface SignedTokenPayload {
  sub: string;
  email: string;
  exp?: number;
}

export function signAuthToken(userId: string, email: string): { token: string; expiresAt: string } {
  const secret = getJwtSecret();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  const token = jwt.sign({ sub: userId, email }, secret, {
    algorithm: "HS256",
    expiresIn: SESSION_TTL_SECONDS,
  });
  return { token, expiresAt };
}

export function buildCookieOptions(expiresAt: string) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(expiresAt),
  };
}

export interface AuthenticatedContext {
  user: CurrentUser;
  customerId: string | null;
  expiresAt: string;
}

/**
 * Dual-transport authentication:
 * 1) Authorization: Bearer <jwt> (for brick-basket-mobile)
 * 2) httpOnly cookie `bb_session` (for Web frontend with credentials: "include")
 * Always fetches authoritative user & roles from PostgreSQL — never trusts JWT role claims.
 */
export async function getAuthenticatedContext(req?: Request): Promise<AuthenticatedContext | null> {
  let rawToken: string | undefined;

  if (req) {
    const authHeader = req.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      rawToken = authHeader.slice(7).trim();
    }
    if (!rawToken) {
      const cookieHeader = req.headers.get("cookie");
      if (cookieHeader) {
        const match = cookieHeader
          .split(";")
          .map((c) => c.trim())
          .find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`));
        if (match) {
          rawToken = decodeURIComponent(match.slice(SESSION_COOKIE_NAME.length + 1));
        }
      }
    }
  }

  if (!rawToken) {
    try {
      const cookieStore = await cookies();
      rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    } catch {
      rawToken = undefined;
    }
  }

  if (!rawToken) return null;

  let decoded: SignedTokenPayload;
  try {
    decoded = jwt.verify(rawToken, getJwtSecret(), { algorithms: ["HS256"] }) as SignedTokenPayload;
  } catch {
    return null;
  }

  if (!decoded.sub) return null;

  const dbUser = await prisma.user.findUnique({
    where: { id: decoded.sub },
    include: { customerProfile: { select: { id: true } } },
  });

  if (!dbUser || !dbUser.isActive) return null;

  const validRoles = dbUser.roles.filter((r): r is Role =>
    [
      "admin",
      "customer",
      "project_manager",
      "site_engineer",
      "purchaser",
      "store_personnel",
      "finance",
      "approver",
    ].includes(r)
  );

  const roles: Role[] = validRoles.length > 0 ? validRoles : ["customer"];
  const permissions = permissionsForRoles(roles);

  const expiresAt = decoded.exp
    ? new Date(decoded.exp * 1000).toISOString()
    : new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();

  return {
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      roles,
      permissions,
    },
    customerId: dbUser.customerProfile?.id ?? (roles.includes("customer") ? dbUser.id : null),
    expiresAt,
  };
}

export async function requireAuth(req?: Request): Promise<AuthenticatedContext> {
  const ctx = await getAuthenticatedContext(req);
  if (!ctx) {
    throw new HttpServiceError("UNAUTHORIZED", "Authentication required.", 401);
  }
  return ctx;
}

export async function requirePermission(
  req: Request,
  permission: PermissionKey
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth(req);
  if (!ctx.user.permissions.includes(permission)) {
    throw new HttpServiceError("FORBIDDEN", `Missing required permission: ${permission}`, 403);
  }
  return ctx;
}

/**
 * Requires a non-customer staff user holding both `admin:access` and the
 * requested permission. Used on internal ERP/finance modules where a customer
 * may share a broad read key (like `finance:read` for payment receipts).
 */
export async function requireStaffPermission(
  req: Request,
  permission: PermissionKey
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth(req);
  if (isCustomerOnly(ctx) || !ctx.user.permissions.includes("admin:access")) {
    throw new HttpServiceError("FORBIDDEN", "Staff access required.", 403);
  }
  if (!ctx.user.permissions.includes(permission)) {
    throw new HttpServiceError("FORBIDDEN", `Missing required permission: ${permission}`, 403);
  }
  return ctx;
}

export async function requireAnyPermission(
  req: Request,
  permissions: PermissionKey[]
): Promise<AuthenticatedContext> {
  const ctx = await requireAuth(req);
  const allowed = permissions.some((p) => ctx.user.permissions.includes(p));
  if (!allowed) {
    throw new HttpServiceError("FORBIDDEN", "Insufficient permissions.", 403);
  }
  return ctx;
}

export function isCustomerOnly(ctx: AuthenticatedContext): boolean {
  return ctx.user.roles.length === 1 && ctx.user.roles[0] === "customer";
}

/**
 * Enforces server-side customer scoping:
 * - For a customer-role user, ignores any query param `customerId` and returns their own authoritative customerId.
 * - For staff roles, honors the optional requested customerId filter.
 */
export function resolveScopedCustomerFilter(
  ctx: AuthenticatedContext,
  requestedCustomerId?: string | null
): string | undefined {
  if (isCustomerOnly(ctx)) {
    return ctx.customerId ?? ctx.user.id;
  }
  return requestedCustomerId || undefined;
}

export function assertCustomerOwnsResource(
  ctx: AuthenticatedContext,
  resourceCustomerId: string | null | undefined
) {
  if (!isCustomerOnly(ctx)) return;
  const ownCustomerId = ctx.customerId ?? ctx.user.id;
  if (!resourceCustomerId || resourceCustomerId !== ownCustomerId) {
    // Return 404 (not 403) so IDs of other customers' records cannot be enumerated
    throw new HttpServiceError("NOT_FOUND", "Resource not found.", 404);
  }
}

export function toSessionResponse(ctx: AuthenticatedContext): Session {
  return {
    user: ctx.user,
    expiresAt: ctx.expiresAt,
  };
}
