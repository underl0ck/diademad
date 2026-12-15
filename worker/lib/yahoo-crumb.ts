import type { D1Like, D1LikeStatement } from "./db";
// Re-exported for src/ importers (yahoo.ts, brapi.ts). Kept as compat
// shim after D1Like moved to ./db so those files don't churn.
export type { D1Like, D1LikeStatement };

export interface YahooCrumb {
  crumb: string;
  cookie: string;
  fetchedAt: number;
}

const TTL_MS = 3600_000; // 1 hour

export async function getYahooCrumb(db: D1Like): Promise<YahooCrumb | null> {
  const row = await db
    .prepare("SELECT crumb, cookie, fetched_at FROM yahoo_crumb WHERE id = 1")
    .first<{ crumb: string; cookie: string; fetched_at: number }>();
  if (!row) return null;
  if (Date.now() - row.fetched_at > TTL_MS) return null;
  return { crumb: row.crumb, cookie: row.cookie, fetchedAt: row.fetched_at };
}

export async function setYahooCrumb(db: D1Like, crumb: string, cookie: string): Promise<void> {
  await db
    .prepare(
      "INSERT INTO yahoo_crumb (id, crumb, cookie, fetched_at) VALUES (1, ?, ?, ?) " +
        "ON CONFLICT(id) DO UPDATE SET crumb=excluded.crumb, cookie=excluded.cookie, fetched_at=excluded.fetched_at"
    )
    .bind(crumb, cookie, Date.now())
    .run();
}

export async function clearYahooCrumb(db: D1Like): Promise<void> {
  await db.prepare("DELETE FROM yahoo_crumb WHERE id = 1").run();
}

export async function getYahooCooldown(db: D1Like): Promise<number | null> {
  const row = await db
    .prepare("SELECT cooldown_until FROM yahoo_cooldown WHERE id = 1")
    .first<{ cooldown_until: number }>();
  return row ? row.cooldown_until : null;
}

export async function setYahooCooldown(db: D1Like, cooldownUntil: number): Promise<void> {
  await db
    .prepare(
      "INSERT INTO yahoo_cooldown (id, cooldown_until) VALUES (1, ?) " +
        "ON CONFLICT(id) DO UPDATE SET cooldown_until=excluded.cooldown_until"
    )
    .bind(cooldownUntil)
    .run();
}

export async function clearYahooCooldown(db: D1Like): Promise<void> {
  await db.prepare("DELETE FROM yahoo_cooldown WHERE id = 1").run();
}
