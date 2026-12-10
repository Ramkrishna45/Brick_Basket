import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/db";
import {
  buildCookieOptions,
  hashPassword,
  signAuthToken,
} from "@/lib/server/auth";
import { apiError, handleRouteError, parseJsonBody } from "@/lib/server/http";
import { permissionsForRoles, type Role } from "@/lib/permissions/permissions";

const registerSchema = z.object({
  name: z.string().trim().min(1, "Full name is required").max(120),
  email: z.string().trim().email("Enter a valid email address").max(254),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  phone: z.string().trim().max(32).optional(),
});

export async function POST(req: Request) {
  try {
    const { name, email, password, phone } = await parseJsonBody(req, registerSchema);
    const normalizedEmail = email.toLowerCase();

    const existing = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existing) {
      return apiError(
        "CONFLICT",
        "An account with that email already exists. Try signing in instead.",
        409
      );
    }

    const passwordHash = await hashPassword(password);
    const roles: Role[] = ["customer"];
    const permissions = permissionsForRoles(roles);

    const created = await prisma.$transaction(async (tx) => {
      // Check if CRM already created a Customer record for this email
      const existingCustomer = await tx.customer.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" }, userId: null },
        select: { id: true },
      });

      const userId = existingCustomer?.id;
      const user = await tx.user.create({
        data: {
          ...(userId ? { id: userId } : {}),
          name,
          email: normalizedEmail,
          phone: phone ?? null,
          passwordHash,
          roles,
          isActive: true,
        },
      });

      if (existingCustomer) {
        await tx.customer.update({
          where: { id: existingCustomer.id },
          data: { userId: user.id },
        });
      } else {
        await tx.customer.create({
          data: {
            id: user.id,
            userId: user.id,
            name,
            email: normalizedEmail,
            phone: phone ?? "",
          },
        });
      }

      return user;
    });

    const { token, expiresAt } = signAuthToken(created.id, created.email);
    const session = {
      user: {
        id: created.id,
        name: created.name,
        email: created.email,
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
        customerId: created.id,
      },
      { status: 201 }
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
