import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const hasRedis = !!(process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN);

const redis = hasRedis
  ? new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL!,
      token: process.env.UPSTASH_REDIS_REST_TOKEN!,
    })
  : null;

const authLimiter = redis
  ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(15, "60 s"), prefix: "rl:auth" })
  : null;

const registerLimiter = redis
  ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(5, "3600 s"), prefix: "rl:register" })
  : null;

const leadLimiter = redis
  ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(10, "3600 s"), prefix: "rl:lead" })
  : null;

const generalLimiter = redis
  ? new Ratelimit({ redis, limiter: Ratelimit.slidingWindow(180, "60 s"), prefix: "rl:general" })
  : null;

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

function checkMemoryRateLimit(key: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = memoryBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (memoryBuckets.size > 5000) memoryBuckets.clear();
    memoryBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

const ALLOWED_ORIGINS = [
  "https://brickbasket.vercel.app",
  "https://www.brickbasket.vercel.app",
  "https://brickbasket.vercel.in",
  "https://www.brickbasket.vercel.in",
  "https://brick-basket.vercel.app",
  "https://brickbasket.in",
  "https://www.brickbasket.in",
  "http://localhost:3000",
  "http://localhost:8081",
  "http://localhost:19006",
];

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const isDev = process.env.NODE_ENV !== "production";
  let allowOrigin = "";
  if (origin) {
    const allowed =
      isDev ||
      ALLOWED_ORIGINS.includes(origin) ||
      /^https:\/\/[a-z0-9-]+-brick-?basket.*\.vercel\.(app|in)$/i.test(origin) ||
      /^https:\/\/brick-?basket.*\.vercel\.(app|in)$/i.test(origin);
    if (allowed) allowOrigin = origin;
  }

  if (!allowOrigin) return {};
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, Idempotency-Key, X-Client-Platform",
    Vary: "Origin",
  };
}

function getClientIP(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

function getLimiter(pathname: string, method: string) {
  if (pathname.startsWith("/api/auth/register")) return registerLimiter;
  if (pathname.startsWith("/api/auth/")) return authLimiter;
  if (pathname === "/api/leads" && method === "POST") return leadLimiter;
  return generalLimiter;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/api/")) return NextResponse.next();

  const origin = request.headers.get("origin");
  const cors = buildCorsHeaders(origin);

  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: cors });
  }

  if (redis && hasRedis) {
    const ip = getClientIP(request);
    const limiter = getLimiter(pathname, request.method);
    if (limiter) {
      const { success, remaining, limit, reset } = await limiter.limit(ip);
      if (!success) {
        return NextResponse.json(
          {
            message: "Too many requests. Please slow down.",
            error: { code: "RATE_LIMITED", message: "Too many requests. Please slow down." },
          },
          {
            status: 429,
            headers: {
              ...cors,
              "Retry-After": Math.ceil((reset - Date.now()) / 1000).toString(),
              "X-RateLimit-Limit": limit.toString(),
              "X-RateLimit-Remaining": "0",
            },
          }
        );
      }
      const res = NextResponse.next();
      res.headers.set("X-RateLimit-Remaining", remaining.toString());
      Object.entries(cors).forEach(([k, v]) => res.headers.set(k, v));
      return res;
    }
  } else {
    const ip = getClientIP(request);
    const isAuthWrite = pathname.startsWith("/api/auth/login") || pathname.startsWith("/api/auth/register");
    const isLeadWrite = pathname === "/api/leads" && request.method === "POST";
    if (isAuthWrite || isLeadWrite) {
      const allowed = isAuthWrite
        ? checkMemoryRateLimit(`mem:auth:${ip}`, 20, 60_000)
        : checkMemoryRateLimit(`mem:lead:${ip}`, 15, 3_600_000);
      if (!allowed) {
        return NextResponse.json(
          {
            message: "Too many requests. Please slow down.",
            error: { code: "RATE_LIMITED", message: "Too many requests. Please slow down." },
          },
          { status: 429, headers: cors }
        );
      }
    }
  }

  const res = NextResponse.next();
  Object.entries(cors).forEach(([k, v]) => res.headers.set(k, v));
  return res;
}

export const config = {
  matcher: ["/api/:path*"],
};
