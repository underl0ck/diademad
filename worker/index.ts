import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { withCache } from "./lib/cache";
import { fetchQuoteFmp } from "./lib/fmp";
import { fetchFundamentalsBrapi, isB3Ticker } from "../src/lib/valuation/sources/brapi";
import { fetchFundamentalsYahoo, fetchPriceSeriesYahoo, YahooRateLimitedError } from "../src/lib/valuation/sources/yahoo";
import { buildConsensus } from "../src/lib/valuation/consensus";
import { buildValuationAssumptions } from "../src/lib/valuation/assumptions";
import { isBdrTicker, runTickerModels } from "./lib/valuation";
import { getValuationHistory, recordValuationHistory } from "./lib/valuation-history";
import { rateLimit, maxBodySize, csrfProtection, generateCsrfToken } from "./middleware/security";
import { withSession, requireAuth } from "./middleware/auth";
import type { Bindings, AuthVariables } from "./lib/bindings";
import authRoutes from "./auth";

const app = new Hono<{ Bindings: Bindings; Variables: AuthVariables }>();

app.use("*", secureHeaders({
  xFrameOptions: "DENY",
  xContentTypeOptions: "nosniff",
  referrerPolicy: "strict-origin-when-cross-origin",
  strictTransportSecurity: "max-age=31536000; includeSubDomains",
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'"],
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", "data:", "https://avatars.githubusercontent.com"],
    connectSrc: ["'self'"],
  },
}));

app.use("/api/valuation/:ticker", async (c, next) => {
  const ticker = c.req.param("ticker").toUpperCase();
  if (ticker.length > 10) return c.json({ error: "invalid ticker" }, 400);
  await next();
});

app.use("/api/series/:ticker", async (c, next) => {
  const ticker = c.req.param("ticker").toUpperCase();
  if (ticker.length > 10) return c.json({ error: "invalid ticker" }, 400);
  await next();
});

app.use("*", withSession);

app.get("/api/health", (c) =>
  c.json({ ok: true, app: "diademad", ts: new Date().toISOString(), fmpConfigured: !!c.env.FMP_API_KEY })
);

app.route("/api/auth", authRoutes);

app.use("/api/quote/*", rateLimit("API_LIMITER"));
app.use("/api/fundamentals/*", rateLimit("API_LIMITER"));
app.use("/api/series/*", rateLimit("API_LIMITER"));
app.use("/api/valuation/*", rateLimit("API_LIMITER"));
app.use("/api/watchlist", rateLimit("HEAVY_LIMITER"), requireAuth);
app.use("/api/watchlist/*", rateLimit("HEAVY_LIMITER"), requireAuth, maxBodySize(256), csrfProtection);

app.get("/api/csrf-token", (c) => {
  const token = generateCsrfToken();
  const isProd = c.req.url.startsWith("https://");
  c.header("Cache-Control", "no-store");
  c.header(
    "Set-Cookie",
    `diademad_csrf=${token}; Path=/; HttpOnly; ${isProd ? "Secure; " : ""}SameSite=Lax; Max-Age=2592000`,
  );
  return c.json({ csrfToken: token });
});

const TICKER_RE = /^(?:[A-Z0-9]{1,10}|[A-Z0-9]{1,6}\.SA)$/;

const DEPRECATED_TICKERS: Record<string, { replacement: string; note: string }> = {
  EMBR3: { replacement: "EMBJ3", note: "Embraer renamed EMBR3 to EMBJ3." },
};

app.get("/api/quote/:ticker", async (c) => {
  const ticker = c.req.param("ticker").toUpperCase();
  if (!TICKER_RE.test(ticker)) return c.json({ error: "invalid ticker" }, 400);
  const { data, hit } = await withCache(`v1:quote:${ticker}`, c.executionCtx, 900,
    async () => fetchQuoteFmp(ticker, c.env));
  c.header("X-Cache", hit ? "HIT" : "MISS");
  return data ? c.json(data) : c.json({ error: "not found" }, 404);
});

app.get("/api/fundamentals/:ticker", async (c) => {
  const ticker = c.req.param("ticker").toUpperCase();
  if (!TICKER_RE.test(ticker)) return c.json({ error: "invalid ticker" }, 400);
  if (DEPRECATED_TICKERS[ticker]) {
    const dep = DEPRECATED_TICKERS[ticker];
    return c.json({
      error: "ticker_deprecated",
      message: `${ticker} was renamed to ${dep.replacement}.`,
      replacement: dep.replacement,
      note: dep.note,
    }, 301);
  }
  if (!isB3Ticker(ticker)) return c.json({ error: "not supported" }, 404);
  const { data, hit } = await withCache(`v2:fundamentals:${ticker}`, c.executionCtx, 3600,
    async () => fetchFundamentalsBrapi(ticker, c.env));
  c.header("X-Cache", hit ? "HIT" : "MISS");
  return data ? c.json(data) : c.json({ error: "not found" }, 404);
});

app.get("/api/series/:ticker", async (c) => {
  const ticker = c.req.param("ticker").toUpperCase();
  if (ticker.length > 10) {
    return c.json({ error: "invalid ticker" }, 400);
  }
  if (!TICKER_RE.test(ticker)) return c.json({ error: "invalid ticker" }, 400);
  if (DEPRECATED_TICKERS[ticker]) {
    const dep = DEPRECATED_TICKERS[ticker];
    return c.json({
      error: "ticker_deprecated",
      message: `${ticker} was renamed to ${dep.replacement}.`,
      replacement: dep.replacement,
      note: dep.note,
    }, 301);
  }
  const series = await fetchPriceSeriesYahoo(c.env.DB, ticker);
  if (!series) return c.json({ error: "not found" }, 404);
  let fairValueHistory: Array<{ date: string; intrinsicFairValue: number; rawFamilyAverage: number | null }> = [];
  try {
    fairValueHistory = await getValuationHistory(c.env.DB, ticker);
  } catch (e) {
    console.error("[valuation-history] read failed:", e);
  }
  return c.json({ ...series, fairValueHistory });
});

app.get("/api/valuation/:ticker", async (c) => {
  const ticker = c.req.param("ticker").toUpperCase();
  if (ticker.length > 10) {
    return c.json({ error: "invalid ticker" }, 400);
  }
  if (!TICKER_RE.test(ticker)) return c.json({ error: "invalid ticker" }, 400);
  if (DEPRECATED_TICKERS[ticker]) {
    const dep = DEPRECATED_TICKERS[ticker];
    return c.json({
      error: "ticker_deprecated",
      message: `${ticker} was renamed to ${dep.replacement}.`,
      replacement: dep.replacement,
      note: dep.note,
    }, 301);
  }
  const isBdr = isBdrTicker(ticker);
  try {
    const { data, hit } = await withCache(`v15:valuation:${ticker}`, c.executionCtx, 3600, async () => {
      let fundamentals = isB3Ticker(ticker) ? await fetchFundamentalsBrapi(ticker, c.env) : null;
      if (fundamentals) {
        console.log(`[valuation] Source: brapi (${ticker})`);
        if (fundamentals.analystTargetPrice == null) {
          const yahoo = await fetchFundamentalsYahoo(c.env.DB, ticker);
          if (yahoo) {
            fundamentals = {
              ...fundamentals,
              analystTargetPrice: yahoo.analystTargetPrice,
              analystTargetLow: yahoo.analystTargetLow,
              analystTargetHigh: yahoo.analystTargetHigh,
            };
          }
        }
      } else {
        if (isB3Ticker(ticker)) console.log(`[valuation] brapi unavailable for ${ticker}, falling back to yahoo`);
        fundamentals = await fetchFundamentalsYahoo(c.env.DB, ticker);
        if (fundamentals) console.log(`[valuation] Source: yahoo (${isB3Ticker(ticker) ? "fallback" : "direct"}) (${ticker})`);
      }
      if (!fundamentals) return null;
      fundamentals = {
        ...fundamentals,
        assumptions: buildValuationAssumptions(fundamentals),
      };
      const results = runTickerModels(ticker, fundamentals);
      if (isBdr && !results.some((result) => result.status === "ok")) return null;
      const consensus = buildConsensus(results, fundamentals.currentPrice, { sector: fundamentals.sector });
      try {
        await recordValuationHistory(c.env.DB, ticker, consensus, fundamentals);
      } catch (e) {
        console.error("[valuation-history] write failed:", e);
      }
      return { ticker, fundamentals, consensus, results };
    });
    c.header("X-Cache", hit ? "HIT" : "MISS");
    return data
      ? c.json(data)
      : isBdr
        ? c.json({ error: "insufficient valuation data for BDR" }, 422)
        : c.json({ error: "not found" }, 404);
  } catch (err) {
    if (err instanceof YahooRateLimitedError) {
      return c.json({ error: "yahoo_rate_limited", message: "Yahoo is rate-limiting requests. Try again in a few minutes." }, 503);
    }
    throw err;
  }
});

app.get("/api/watchlist", async (c) => {
  const userId = c.get("user")!.id;
  const { results } = await c.env.DB
    .prepare("SELECT ticker, added_at FROM watchlist WHERE user_id = ? ORDER BY added_at DESC")
    .bind(userId).all<{ ticker: string; added_at: number }>();
  return c.json(results);
});

app.post("/api/watchlist/:ticker", async (c) => {
  const userId = c.get("user")!.id;
  const ticker = c.req.param("ticker").toUpperCase();
  if (!TICKER_RE.test(ticker)) return c.json({ error: "invalid ticker" }, 400);
  await c.env.DB
    .prepare("INSERT OR IGNORE INTO watchlist (id, user_id, ticker, added_at) VALUES (?, ?, ?, ?)")
    .bind(crypto.randomUUID(), userId, ticker, Date.now()).run();
  return c.json({ ok: true, ticker });
});

app.delete("/api/watchlist/:ticker", async (c) => {
  const userId = c.get("user")!.id;
  const ticker = c.req.param("ticker").toUpperCase();
  if (!TICKER_RE.test(ticker)) return c.json({ error: "invalid ticker" }, 400);
  await c.env.DB
    .prepare("DELETE FROM watchlist WHERE user_id = ? AND ticker = ?")
    .bind(userId, ticker).run();
  return c.json({ ok: true, ticker });
});

export default app;
