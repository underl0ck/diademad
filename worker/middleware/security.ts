import type { MiddlewareHandler } from "hono";
import type { Bindings } from "../lib/bindings";
import { getCookie } from "hono/cookie";

export const rateLimit =
  (binding: "API_LIMITER" | "HEAVY_LIMITER"): MiddlewareHandler<{ Bindings: Bindings }> =>
  async (c, next) => {
    const ip = c.req.header("CF-Connecting-IP") ?? "unknown";
    const route = new URL(c.req.url).pathname;
    const key = `${ip}:${route}`;

    const limiter = c.env[binding];
    const { success } = await limiter.limit({ key });

    if (!success) {
      c.header("Retry-After", "60");
      return c.json({ error: "rate_limited", retryAfter: 60 }, 429);
    }
    await next();
  };

export const maxBodySize =
  (bytes: number): MiddlewareHandler =>
  async (c, next) => {
    const len = Number(c.req.header("content-length") ?? "0");
    if (len > bytes) {
      return c.json({ error: "payload_too_large", limit: bytes }, 413);
    }
    await next();
  };

export function generateCsrfToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function constantTimeEq(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export const csrfProtection: MiddlewareHandler<{ Bindings: Bindings }> = async (c, next) => {
  if (c.req.method === "GET" || c.req.method === "HEAD" || c.req.method === "OPTIONS") {
    await next();
    return;
  }

  const csrfCookie = getCookie(c, "diademad_csrf");
  const csrfHeader = c.req.header("X-CSRF-Token");

  if (!csrfCookie || !csrfHeader || !constantTimeEq(csrfCookie, csrfHeader)) {
    return c.json({ error: "csrf_token_required" }, 403);
  }

  await next();
};
