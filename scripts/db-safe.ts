// Helpers for the database scripts: describe a connection string, and clean error messages,
// without ever printing a password, user name or host.

export type UrlFacts = {
  set: boolean;
  valid: boolean;
  provider: string;
  pooled: boolean;
  region: string | null;
  sslmode: string | null;
  summary: string;
};

export function describeUrl(raw: string | undefined): UrlFacts {
  if (!raw) return { set: false, valid: false, provider: "", pooled: false, region: null, sslmode: null, summary: "not set" };
  try {
    const u = new URL(raw);
    if (!/^postgres(ql)?:$/.test(u.protocol)) throw new Error("not postgres");
    const host = u.hostname;
    const neon = host.endsWith(".neon.tech");
    const local = /^(localhost|127\.0\.0\.1|::1|\[::1\])$/.test(host);
    const pooled = /-pooler\./.test(host) || u.port === "6543" || u.searchParams.get("pgbouncer") === "true";
    const region = host.match(/\.([a-z]{2}-[a-z]+-\d)\./)?.[1] ?? null;
    const sslmode = u.searchParams.get("sslmode");
    const provider = neon ? "Neon" : local ? "local" : "hosted";
    const parts = [provider, pooled ? "pooled" : "direct", region, sslmode ? `sslmode=${sslmode}` : local ? null : "no sslmode"].filter(Boolean);
    return { set: true, valid: true, provider, pooled, region, sslmode, summary: parts.join(" · ") };
  } catch {
    return { set: true, valid: false, provider: "", pooled: false, region: null, sslmode: null, summary: "set, but not a postgresql:// connection string" };
  }
}

/** Removes every part of the given connection strings from a message. */
export function scrub(message: string, urls: (string | undefined)[]) {
  let m = message;
  for (const raw of urls) {
    if (!raw) continue;
    m = m.split(raw).join("<connection string>");
    try {
      const u = new URL(raw);
      for (const [secret, label] of [
        [u.password, "<password>"],
        [decodeURIComponent(u.password), "<password>"],
        [u.username, "<user>"],
        [u.hostname, "<host>"],
        [u.hostname.replace("-pooler", ""), "<host>"],
      ] as const) {
        if (secret && secret.length > 2) m = m.split(secret).join(label);
      }
    } catch {
      /* not a URL: nothing more to remove */
    }
  }
  // Prisma puts a header line first ("Invalid `prisma.$queryRaw()` invocation:"); keep the lines that say what happened
  const lines = m
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^Invalid `prisma/.test(l) && !/^at /.test(l));
  return (lines.slice(0, 2).join(" ") || "no message").slice(0, 300);
}
