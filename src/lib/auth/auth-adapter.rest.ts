import { ApiError, httpClient } from "@/lib/api/http-client";
import type { AuthAdapter, LoginInput, RegisterInput, Session } from "@/lib/auth/types";

interface AuthSessionResponse extends Session {
  token?: string;
}

export class RestAuthAdapter implements AuthAdapter {
  async login(input: LoginInput): Promise<Session> {
    const res = await httpClient.post<AuthSessionResponse>("/api/auth/login", input);
    return { user: res.user, expiresAt: res.expiresAt };
  }

  async register(input: RegisterInput): Promise<Session> {
    const res = await httpClient.post<AuthSessionResponse>("/api/auth/register", input);
    return { user: res.user, expiresAt: res.expiresAt };
  }

  async logout(): Promise<void> {
    await httpClient.post<void>("/api/auth/logout");
  }

  async getSession(): Promise<Session | null> {
    try {
      const res = await httpClient.get<Session>("/api/auth/me");
      return res;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        return null;
      }
      return null;
    }
  }
}
