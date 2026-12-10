import { prisma } from "@/lib/server/db";
import { requirePermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";

export async function GET(req: Request) {
  try {
    await requirePermission(req, "admin:access");
    const users = await prisma.user.findMany({
      where: {
        isActive: true,
        NOT: { roles: { equals: ["customer"] } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        roles: true,
      },
      orderBy: { name: "asc" },
    });

    return apiOk({ items: users });
  } catch (err) {
    return handleRouteError(err);
  }
}
