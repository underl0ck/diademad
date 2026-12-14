export interface D1Like {
  prepare(sql: string): D1LikeStatement;
}

export interface D1LikeStatement {
  bind(...values: unknown[]): D1LikeStatement;
  first<T = unknown>(opts?: { as?: string }): Promise<T | null>;
  run(): Promise<unknown>;
}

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
