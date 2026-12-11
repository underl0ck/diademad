import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { Quote, Fundamentals, PriceSeries } from "./valuation/types";
import { useMe } from "./auth";
import type { MethodologyTickerPayload } from "./methodology";

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path} returned ${res.status}`);
  return (await res.json()) as T;
}

export function fetchValuation(ticker: string): Promise<MethodologyTickerPayload> {
  return get<MethodologyTickerPayload>(`/api/valuation/${encodeURIComponent(ticker)}`);
}

async function csrfToken(): Promise<string | null> {
  try {
    const res = await fetch("/api/csrf-token", { cache: "no-store" });
    if (!res.ok) return null;
    const data = (await res.json()) as { csrfToken: string };
    return data.csrfToken ?? null;
  } catch {
    return null;
  }
}

const QUOTE_STALE = 5 * 60 * 1000;
const SNAPSHOT_STALE = 30 * 60 * 1000;

export function useSymbolData(ticker: string) {
  const quote = useQuery({
    queryKey: ["quote", ticker],
    queryFn: () => get<Quote>(`/api/quote/${ticker}`),
    staleTime: QUOTE_STALE,
  });
  const fundamentals = useQuery({
    queryKey: ["fundamentals", ticker],
    queryFn: () => get<Fundamentals>(`/api/fundamentals/${ticker}`),
    staleTime: SNAPSHOT_STALE,
  });
  const series = useQuery({
    queryKey: ["series", ticker],
    queryFn: () => get<PriceSeries>(`/api/series/${ticker}`),
    staleTime: SNAPSHOT_STALE,
  });

  return {
    quote: quote.data,
    fundamentals: fundamentals.data,
    series: series.data,
    isLoading: quote.isLoading || fundamentals.isLoading || series.isLoading,
    error: quote.error ?? fundamentals.error ?? series.error,
  };
}

export interface WatchlistEntry { ticker: string; added_at: number; }

export function useWatchlist() {
  const qc = useQueryClient();
  const { data: me } = useMe();

  const csrf = useQuery({
    queryKey: ["csrf"],
    queryFn: csrfToken,
    staleTime: 30 * 60 * 1000,
    enabled: !!me,
  });

  const list = useQuery({
    queryKey: ["watchlist"],
    queryFn: () => get<WatchlistEntry[]>("/api/watchlist"),
    staleTime: 30 * 1000,
    enabled: !!me,
  });

  const add = useMutation({
    mutationFn: async (ticker: string) => {
      let token = csrf.data ?? (await csrf.refetch()).data ?? null;
      if (!token) throw new Error("csrf token unavailable");
      let retried = false;
      const send = (ct: string) =>
        fetch(`/api/watchlist/${ticker}`, {
          method: "POST",
          headers: { "X-CSRF-Token": ct },
        });
      let res = await send(token);
      if (res.status === 403 && !retried) {
        retried = true;
        const fresh = await csrfToken();
        if (!fresh) throw new Error("csrf token unavailable");
        res = await send(fresh);
      }
      if (!res.ok) throw new Error(`add ${ticker} failed`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const remove = useMutation({
    mutationFn: async (ticker: string) => {
      let token = csrf.data ?? (await csrf.refetch()).data ?? null;
      if (!token) throw new Error("csrf token unavailable");
      let retried = false;
      const send = (ct: string) =>
        fetch(`/api/watchlist/${ticker}`, {
          method: "DELETE",
          headers: { "X-CSRF-Token": ct },
        });
      let res = await send(token);
      if (res.status === 403 && !retried) {
        retried = true;
        const fresh = await csrfToken();
        if (!fresh) throw new Error("csrf token unavailable");
        res = await send(fresh);
      }
      if (!res.ok) throw new Error(`remove ${ticker} failed`);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["watchlist"] }),
  });

  const tickers = new Set((list.data ?? []).map((e) => e.ticker));
  const has = (t: string) => tickers.has(t.toUpperCase());

  return { entries: list.data ?? [], isLoading: list.isLoading, add, remove, has };
}
