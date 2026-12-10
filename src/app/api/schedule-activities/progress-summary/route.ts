import { requireStaffPermission } from "@/lib/server/auth";
import { apiOk, handleRouteError } from "@/lib/server/http";
import { listScheduleProgressBulk } from "@/lib/services/schedule.service";

export async function GET(req: Request) {
  try {
    await requireStaffPermission(req, "schedule:read");
    const { searchParams } = new URL(req.url);
    const raw = searchParams.get("activityIds") ?? "";
    const activityIds = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 200);
    const map = await listScheduleProgressBulk(activityIds);
    return apiOk(map);
  } catch (err) {
    return handleRouteError(err);
  }
}
