import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/db";
import {
  buildCookieOptions,
  signAuthToken,
  verifyPassword,
} from "@/lib/server/auth";
import { apiError, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { permissionsForRoles, type Role } from "@/lib/permissions/permissions";

const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

export async function POST(req: Request) {
  try {
    const { email, password } = await parseJsonBody(req, loginSchema);
    const normalizedEmail = email.toLowerCase();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { customerProfile: { select: { id: true } } },
    });

    if (!user || !user.isActive) {
      return apiError("UNAUTHORIZED", "Invalid email or password.", 401);
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return apiError("UNAUTHORIZED", "Invalid email or password.", 401);
    }

    const roles = (user.roles.length > 0 ? user.roles : ["customer"]) as Role[];
    const permissions = permissionsForRoles(roles);
    const { token, expiresAt } = signAuthToken(user.id, user.email);

    const session = {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        roles,
        permissions,
      },
      expiresAt,
    };

    const includeToken = req.headers.get("x-client-platform") === "mobile";

    const res = NextResponse.json(
      {
        ...session,
        ...(includeToken ? { token } : {}),
        customerId: user.customerProfile?.id ?? (roles.includes("customer") ? user.id : null),
      },
      { status: 200 }
    );

    res.cookies.set({
      ...buildCookieOptions(expiresAt),
      value: token,
    });

    return res;
  } catch (err) {
    return handleRouteError(err);
  }
}
