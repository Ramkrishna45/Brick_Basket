import { httpClient } from "@/lib/api/http-client";
import type { NotificationsAdapter } from "@/lib/api/adapters/notifications-adapter";
import type { CurrentUser } from "@/lib/auth/types";
import type { AppNotification } from "@/types/domain/notification";

export class RestNotificationsAdapter implements NotificationsAdapter {
  async getForUser(_user: CurrentUser): Promise<AppNotification[]> {
    return httpClient.get<AppNotification[]>("/api/notifications");
  }
}
