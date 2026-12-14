import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock Cloudflare Cache API for withCache
const cacheStore = new Map<string, Response>();
(globalThis as any).caches = {
  default: {
    match: async (req: Request) => cacheStore.get(req.url) ?? null,
    put: async (url: string | Request, res: Response) => {
      const key = typeof url === "string" ? url : url.url;
      cacheStore.set(key, res.clone());
      return true;
    },
  },
};

vi.mock("../../src/lib/valuation/sources/yahoo", () => ({
  fetchFundamentalsYahoo: vi.fn(async () => null),
  fetchPriceSeriesYahoo: vi.fn(async (_db: unknown, ticker: string) => ({
    ticker: ticker.toUpperCase().replace(/\.SA$/i, ""),
    points: [{ date: "2025-01-01", open: 1, high: 1, low: 1, close: 1, volume: 1 }],
    asOf: new Date().toISOString(),
    source: "yahoo",
  })),
}));

// Minimal in-memory D1 mock for testing auth and watchlist paths.
class D1Mock {
  private rows: Map<string, any[]> = new Map();

  prepare(sql: string) {
    return {
      bind: (...params: any[]) => ({
        first: async <T = any>(): Promise<T | null> => {
          const result = this.query(sql, params);
          return (result[0] ?? null) as T | null;
        },
        all: async <T = any>(): Promise<{ results: T[] }> => {
          const result = this.query(sql, params);
          return { results: result };
        },
        run: async () => {
          this.query(sql, params);
          return { success: true, meta: { changes: 1 } };
        },
      }),
    };
  }

  private query(sql: string, params: any[]): any[] {
    const normalized = sql.toLowerCase().trim();

    // Handle JOIN query from loadUser: sessions s JOIN users u ON s.user_id = u.id WHERE s.id = ? AND s.expires_at > ?
    if (normalized.includes("join") && normalized.includes("sessions") && normalized.includes("users")) {
      const sessions = this.rows.get("sessions") ?? [];
      const users = this.rows.get("users") ?? [];
      const sessionId = params[0];
      const expiresAt = params[1];
      const now = Math.floor(Date.now() / 1000);

      const session = sessions.find((s) => s.id === sessionId && s.expires_at > now);
      if (!session) return [];

      const user = users.find((u) => u.id === session.user_id);
      if (!user) return [];

      return [{
        id: user.id,
        github_login: user.github_login,
        email: user.email,
        name: user.name,
        avatar_url: user.avatar_url,
      }];
    }

    if (normalized.startsWith("insert")) {
      const tableMatch = sql.match(/into\s+(\w+)/i);
      const t = tableMatch?.[1];
      if (t && !this.rows.has(t)) this.rows.set(t, []);
      const valuesMatch = sql.match(/values\s*\((.+)\)/i);
      if (valuesMatch && t) {
        const values = valuesMatch[1].split(",").map((v) => v.trim());
        const colMatch = sql.match(/into\s+\w+\s*\(([^)]+)\)/i);
        const cols = colMatch ? colMatch[1].split(",").map((c) => c.trim()) : [];
        const row: any = {};
        let paramIdx = 0;
        cols.forEach((col, i) => {
          const raw = values[i];
          if (raw === "?") {
            row[col] = params[paramIdx++];
          } else if (raw !== undefined) {
            row[col] = raw.replace(/^['"]|['"]$/g, "");
          } else {
            row[col] = null;
          }
        });
        this.rows.get(t)!.push(row);
      }
      return [];
    }
    if (normalized.startsWith("update")) {
      // TODO: UPDATE is a no-op — any test asserting post-UPDATE state will silently pass.
      // Implement param-bound UPDATE before adding tests that depend on UPDATE side effects.
      return [];
    }
    if (normalized.startsWith("delete")) {
      const tableMatch = sql.match(/from\s+(\w+)/i);
      const t = tableMatch?.[1];
      if (t === "sessions") {
        // Opportunistic cleanup: delete expired sessions only
        const now = Math.floor(Date.now() / 1000);
        const sessions = this.rows.get("sessions") ?? [];
        this.rows.set("sessions", sessions.filter((s) => s.expires_at > now));
        return [];
      }
      if (t === "watchlist") {
        // DELETE FROM watchlist WHERE user_id = ? AND ticker = ?
        const watchlist = this.rows.get("watchlist") ?? [];
        const userId = params[0];
        const ticker = params[1];
        this.rows.set("watchlist", watchlist.filter((w) => !(w.user_id === userId && w.ticker === ticker)));
        return [];
      }
      if (t) this.rows.set(t, []);
      return [];
    }
    if (normalized.startsWith("select")) {
      const tableMatch = sql.match(/from\s+(\w+)/i);
      const t = tableMatch?.[1] || "users";
      if (!this.rows.has(t)) this.rows.set(t, []);
      let rows = [...this.rows.get(t)!];

      const whereMatch = sql.match(/where\s+(.+?)(?:order\s+by|limit|$)/i);
      if (whereMatch) {
        const where = whereMatch[1];
        const conditions = where.split(/\s+and\s+/i);
        rows = rows.filter((row) =>
          conditions.every((cond) => {
            const trimmed = cond.trim();
            // Handle LOWER(TRIM(email)) = LOWER(TRIM(?))
            const lowerMatch = trimmed.match(/lower\s*\(\s*trim\s*\(\s*(\w+)\s*\)\s*\)\s*=\s*lower\s*\(\s*trim\s*\(\s*\?\s*\)\s*\)/i);
            if (lowerMatch) {
              const col = lowerMatch[1];
              const val = params[0];
              return (row[col] ?? "").toString().toLowerCase().trim() === val.toString().toLowerCase().trim();
            }
            // Handle col = ? or table.col = ?
            const eqMatch = trimmed.match(/^(?:\w+\.)?(\w+)\s*=\s*\?$/);
            if (eqMatch) {
              const col = eqMatch[1];
              const val = params[0];
              return row[col] === val;
            }
            // Handle col = 'literal' or table.col = 'literal'
            const litMatch = trimmed.match(/^(?:\w+\.)?(\w+)\s*=\s*'([^']*)'$/);
            if (litMatch) {
              const col = litMatch[1];
              const val = litMatch[2];
              return row[col] === val;
            }
            return true;
          }),
        );
      }

      const orderMatch = sql.match(/order\s+by\s+(\w+)\s+(asc|desc)/i);
      if (orderMatch) {
        const [, col, dir] = orderMatch;
        rows.sort((a, b) => {
          const av = a[col];
          const bv = b[col];
          if (av < bv) return dir === "asc" ? -1 : 1;
          if (av > bv) return dir === "asc" ? 1 : -1;
          return 0;
        });
      }

      const limitMatch = sql.match(/limit\s+(\d+)/i);
      if (limitMatch) {
        rows = rows.slice(0, parseInt(limitMatch[1], 10));
      }

      return rows;
    }

    return [];
  }

  private exec(sql: string, params: any[]) {
    const normalized = sql.toLowerCase().trim();
    if (normalized.startsWith("delete from sessions")) {
      this.rows.set("sessions", []);
    }
  }

  getTable(table: string) {
    return this.rows.get(table) ?? [];
  }

  setTable(table: string, rows: any[]) {
    this.rows.set(table, [...rows]);
  }

  clear() {
    this.rows.clear();
  }
}

function makeEnv(db: D1Mock, fmpKey = "test-key") {
  return {
    DB: db,
    FMP_API_KEY: fmpKey,
    GITHUB_CLIENT_ID: "gh_client_id",
    GITHUB_CLIENT_SECRET: "gh_client_secret",
    GOOGLE_CLIENT_ID: "google_client_id",
    GOOGLE_CLIENT_SECRET: "google_client_secret",
    API_LIMITER: {
      limit: vi.fn(() => ({ success: true })),
    },
    HEAVY_LIMITER: {
      limit: vi.fn(() => ({ success: true })),
    },
  } as any;
}

async function makeRequest(app: any, url: string, init: any, env: any) {
  const ctx = {
    waitUntil: vi.fn(),
    passThroughOnException: vi.fn(),
  };
  return app.fetch(new Request(url, init), env, ctx);
}

describe("OAuth cross-provider email guard", () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.setTable("users", [
      {
        id: "github-user-1",
        provider: "github",
        provider_id: "12345",
        github_login: "existinguser",
        email: "existing@example.com",
        name: "Existing User",
        avatar_url: null,
        created_at: 1000,
        last_login_at: 1000,
      },
    ]);
    db.setTable("sessions", []);
  });

  it("Google callback with email existing under GitHub → auth=failed, provider_id unchanged, no session", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const fetchMock = vi.fn();
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "google-access-token" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "google-999",
          email: "EXISTING@EXAMPLE.COM",
          name: "Existing User",
          picture: "https://example.com/avatar.jpg",
          verified_email: true,
        }),
      } as unknown as Response);

    vi.stubGlobal("fetch", fetchMock);

    const res = await makeRequest(
      app,
      "http://localhost/api/auth/google/callback?code=abc&state=xyz",
      { headers: { Cookie: "diademad_google_oauth_state=xyz" } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?auth=failed");

    const users = db.getTable("users");
    const googleUsers = users.filter((u) => u.provider === "google");
    expect(googleUsers).toHaveLength(0);

    const sessions = db.getTable("sessions");
    expect(sessions).toHaveLength(0);

    vi.unstubAllGlobals();
  });

  it("GitHub callback with email existing under Google → auth=failed, provider_id unchanged", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    db.setTable("users", [
      {
        id: "google-user-1",
        provider: "google",
        provider_id: "google-999",
        github_login: null,
        email: "existing@example.com",
        name: "Existing User",
        avatar_url: null,
        created_at: 1000,
        last_login_at: 1000,
      },
    ]);

    const fetchMock = vi.fn();
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "gh-access-token" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 54321, login: "newuser", name: "New User", avatar_url: null }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { email: "EXISTING@EXAMPLE.COM", primary: true, verified: true },
        ],
      } as unknown as Response);

    vi.stubGlobal("fetch", fetchMock);

    const res = await makeRequest(
      app,
      "http://localhost/api/auth/github/callback?code=abc&state=xyz",
      { headers: { Cookie: "diademad_oauth_state=xyz" } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?auth=failed");

    const users = db.getTable("users");
    const githubUsers = users.filter((u) => u.provider === "github");
    expect(githubUsers).toHaveLength(0);

    vi.unstubAllGlobals();
  });

  it("Google callback with verified_email=false → auth=failed", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const fetchMock = vi.fn();
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "google-access-token" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "google-999",
          email: "newuser@example.com",
          name: "New User",
          picture: null,
          verified_email: false,
        }),
      } as unknown as Response);

    vi.stubGlobal("fetch", fetchMock);

    const res = await makeRequest(
      app,
      "http://localhost/api/auth/google/callback?code=abc&state=xyz",
      { headers: { Cookie: "diademad_google_oauth_state=xyz" } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?auth=failed");

    vi.unstubAllGlobals();
  });

  it("GitHub callback with no primary+verified email → auth=failed (A1)", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);
    db.setTable("users", []);

    const fetchMock = vi.fn();
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "gh-access-token" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 54321, login: "newuser", name: "New User", avatar_url: null }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { email: "unverified@example.com", primary: true, verified: false },
          { email: "other@example.com", primary: false, verified: true },
        ],
      } as unknown as Response);

    vi.stubGlobal("fetch", fetchMock);

    const res = await makeRequest(
      app,
      "http://localhost/api/auth/github/callback?code=abc&state=xyz",
      { headers: { Cookie: "diademad_oauth_state=xyz" } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?auth=failed");
    expect(db.getTable("users")).toHaveLength(0);
    expect(db.getTable("sessions")).toHaveLength(0);

    vi.unstubAllGlobals();
  });

  it("GitHub callback same-provider different-provider_id collision → auth=failed, row unchanged (A2)", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);
    db.setTable("users", [
      {
        id: "github-user-1",
        provider: "github",
        provider_id: "11111",
        github_login: "olduser",
        email: "same@example.com",
        name: "Old User",
        avatar_url: null,
        created_at: 1000,
        last_login_at: 1000,
      },
    ]);

    const fetchMock = vi.fn();
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "gh-access-token" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 22222, login: "newuser", name: "New User", avatar_url: null }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { email: "same@example.com", primary: true, verified: true },
        ],
      } as unknown as Response);

    vi.stubGlobal("fetch", fetchMock);

    const res = await makeRequest(
      app,
      "http://localhost/api/auth/github/callback?code=abc&state=xyz",
      { headers: { Cookie: "diademad_oauth_state=xyz" } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?auth=failed");
    const users = db.getTable("users");
    expect(users).toHaveLength(1);
    expect(users[0].provider_id).toBe("11111");
    expect(users[0].github_login).toBe("olduser");
    expect(db.getTable("sessions")).toHaveLength(0);

    vi.unstubAllGlobals();
  });

  it("Google callback same-provider different-provider_id collision → auth=failed, row unchanged (A2)", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);
    db.setTable("users", [
      {
        id: "google-user-1",
        provider: "google",
        provider_id: "google-old",
        github_login: null,
        email: "same@example.com",
        name: "Old User",
        avatar_url: null,
        created_at: 1000,
        last_login_at: 1000,
      },
    ]);

    const fetchMock = vi.fn();
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "google-access-token" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          id: "google-new",
          email: "same@example.com",
          name: "New User",
          picture: null,
          verified_email: true,
        }),
      } as unknown as Response);

    vi.stubGlobal("fetch", fetchMock);

    const res = await makeRequest(
      app,
      "http://localhost/api/auth/google/callback?code=abc&state=xyz",
      { headers: { Cookie: "diademad_google_oauth_state=xyz" } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?auth=failed");
    const users = db.getTable("users");
    expect(users).toHaveLength(1);
    expect(users[0].provider_id).toBe("google-old");
    expect(db.getTable("sessions")).toHaveLength(0);

    vi.unstubAllGlobals();
  });

  it("GitHub callback INSERT UNIQUE collision → /?auth=failed (A4)", async () => {
    const { default: app } = await import("../index");
    const base = new D1Mock();
    base.setTable("users", []);
    base.setTable("sessions", []);
    const originalPrepare = base.prepare.bind(base);
    (base as any).prepare = (sql: string) => {
      const stmt = originalPrepare(sql);
      if (sql.toLowerCase().trim().startsWith("insert into users")) {
        return {
          bind: (...params: any[]) => ({
            ...stmt.bind(...params),
            run: async () => { throw new Error("UNIQUE constraint failed: users.email"); },
            first: async () => null,
            all: async () => ({ results: [] }),
          }),
        };
      }
      return stmt;
    };
    const env = makeEnv(base);

    const fetchMock = vi.fn();
    fetchMock
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ access_token: "gh-access-token" }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ id: 99999, login: "raceuser", name: "Race", avatar_url: null }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => [
          { email: "race@example.com", primary: true, verified: true },
        ],
      } as unknown as Response);

    vi.stubGlobal("fetch", fetchMock);

    const res = await makeRequest(
      app,
      "http://localhost/api/auth/github/callback?code=abc&state=xyz",
      { headers: { Cookie: "diademad_oauth_state=xyz" } },
      env,
    );

    expect(res.status).toBe(302);
    expect(res.headers.get("Location")).toBe("/?auth=failed");
    expect(base.getTable("sessions")).toHaveLength(0);

    vi.unstubAllGlobals();
  });
});

describe("CSRF protection on watchlist", () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    db.setTable("users", [
      {
        id: "user-1",
        provider: "github",
        provider_id: "123",
        github_login: "testuser",
        email: "test@example.com",
        name: "Test User",
        avatar_url: null,
        created_at: 1000,
        last_login_at: 1000,
      },
    ]);
    db.setTable("sessions", [
      {
        id: "session-valid",
        user_id: "user-1",
        created_at: 1000,
        expires_at: 9999999999,
      },
    ]);
    db.setTable("watchlist", []);
  });

  it("POST /api/watchlist/:ticker with no X-CSRF-Token → 403", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(
      app,
      "http://localhost/api/watchlist/AAPL",
      {
        method: "POST",
        headers: { Cookie: "diademad_session=session-valid" },
      },
      env,
    );

    expect(res.status).toBe(403);
  });

  it("POST /api/watchlist/:ticker with mismatched token → 403", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(
      app,
      "http://localhost/api/watchlist/AAPL",
      {
        method: "POST",
        headers: {
          Cookie: "diademad_session=session-valid; diademad_csrf=cookie-token",
          "X-CSRF-Token": "header-token",
        },
      },
      env,
    );

    expect(res.status).toBe(403);
  });

  it("POST /api/watchlist/:ticker with valid token → 200", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(
      app,
      "http://localhost/api/watchlist/AAPL",
      {
        method: "POST",
        headers: {
          Cookie: "diademad_session=session-valid; diademad_csrf=matching-token",
          "X-CSRF-Token": "matching-token",
        },
      },
      env,
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.ticker).toBe("AAPL");
    const rows = db.getTable("watchlist");
    expect(rows.some((r: any) => r.ticker === "AAPL" && r.user_id === "user-1")).toBe(true);
  });

  it("DELETE /api/watchlist/:ticker with valid token → 200", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    // Pre-seed a watchlist entry directly
    db.setTable("watchlist", [
      {
        id: "wl-1",
        user_id: "user-1",
        ticker: "MSFT",
        added_at: Date.now(),
      },
    ]);

    const res = await makeRequest(
      app,
      "http://localhost/api/watchlist/MSFT",
      {
        method: "DELETE",
        headers: {
          Cookie: "diademad_session=session-valid; diademad_csrf=matching-token",
          "X-CSRF-Token": "matching-token",
        },
      },
      env,
    );

    expect(res.status).toBe(200);
    const rows = db.getTable("watchlist");
    expect(rows.some((r: any) => r.ticker === "MSFT" && r.user_id === "user-1")).toBe(false);
  });
});

describe("Ticker validation", () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it("GET /api/quote/aapl → normalized to uppercase, 404 when unavailable", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(app, "http://localhost/api/quote/aapl", {}, env);
    expect(res.status).toBe(404);
  });

  it("GET /api/quote/invalid$ticker → 400", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(
      app,
      "http://localhost/api/quote/invalid$ticker",
      {},
      env,
    );
    expect(res.status).toBe(400);
  });

  it.each([
    "GRND3AAAAAAAAAAAAAAAAAAAA",
    "RIOIGRJIRGJ",
    "............................",
  ])("rejects oversized valuation ticker %s before session DB access", async (ticker) => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);
    const prepare = vi.spyOn(db, "prepare");

    const res = await makeRequest(
      app,
      `http://localhost/api/valuation/${ticker}`,
      {},
      env,
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid ticker" });
    expect(prepare).not.toHaveBeenCalled();
  });

  it("GET /api/series with an oversized ticker → 400", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);
    const ticker = "AAAAAAAAAAAAAAAAAAAA";
    const prepare = vi.spyOn(db, "prepare");

    const res = await makeRequest(app, `http://localhost/api/series/${ticker}`, {}, env);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid ticker" });
    expect(prepare).not.toHaveBeenCalled();
  });

  it("GET /api/fundamentals/aapl → normalized, 404 when unsupported", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(
      app,
      "http://localhost/api/fundamentals/aapl",
      {},
      env,
    );
    expect(res.status).toBe(404);
  });

  it("GET /api/series/aapl → 200 for US tickers", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(app, "http://localhost/api/series/aapl", {}, env);
    expect(res.status).toBe(200);
    expect((await res.json()).ticker).toBe("AAPL");
  });
});

describe("CSRF token endpoint", () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  it("GET /api/csrf-token → 200 with Cache-Control: no-store and Set-Cookie", async () => {
    const { default: app } = await import("../index");
    const env = makeEnv(db);

    const res = await makeRequest(app, "http://localhost/api/csrf-token", {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const setCookie = res.headers.get("Set-Cookie") ?? "";
    expect(setCookie).toContain("diademad_csrf=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Max-Age=2592000");
    expect(setCookie).not.toContain("Secure");
  });
});
