// Reads the enquiry settings from the environment. Server only: it sees secrets.
// Nothing here is sent to the browser except what publicConfig() returns.
import { MODES, type EnquiryMode, type PublicEnquiryConfig } from "./contract";

export type NotifyConfig = { apiKey: string; from: string; to: string[] };

export type EnquiryConfig = {
  /** The mode that was asked for. */
  requested: EnquiryMode;
  /** The mode in force: "off" whenever the requested mode is missing something it needs. */
  mode: EnquiryMode;
  /** Why the requested mode is not in force. Logged on the server, never shown to visitors. */
  problems: string[];
  databaseUrl: string | null;
  /** Key for the HMAC that turns client addresses into rate-limit keys. */
  hashSecret: string | null;
  privacyUrl: string | null;
  /** Extra origins allowed to post to the API (the site's own origin is always allowed). */
  allowedOrigins: string[];
  notify: NotifyConfig | null;
  limits: { perClient10Min: number; perClientDay: number; siteHour: number };
};

const int = (v: string | undefined, fallback: number, min = 1) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n >= min ? n : fallback;
};

const isUrl = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

export function readConfig(env: Record<string, string | undefined> = process.env): EnquiryConfig {
  const raw = (env.ENQUIRY_MODE ?? "off").trim().toLowerCase();
  const requested: EnquiryMode = (MODES as readonly string[]).includes(raw) ? (raw as EnquiryMode) : "off";
  const problems: string[] = [];
  if (raw && !(MODES as readonly string[]).includes(raw)) problems.push(`ENQUIRY_MODE "${raw}" is not one of off, demo, live`);

  const databaseUrl = env.DATABASE_URL?.trim() || null;
  const hashSecret = env.ENQUIRY_HASH_SECRET?.trim() || null;
  const privacyUrl = env.NEXT_PUBLIC_PRIVACY_URL?.trim() || null;

  if (requested !== "off") {
    if (!databaseUrl) problems.push("DATABASE_URL is not set");
    else if (!/^postgres(ql)?:\/\//.test(databaseUrl)) problems.push("DATABASE_URL must be a postgresql:// connection string");
  }
  if (requested === "live") {
    if (!hashSecret || hashSecret.length < 32) problems.push("ENQUIRY_HASH_SECRET must be at least 32 characters in live mode");
    if (!privacyUrl || !isUrl(privacyUrl)) problems.push("NEXT_PUBLIC_PRIVACY_URL must link to the privacy notice in live mode");
  }

  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.ENQUIRY_NOTIFY_FROM?.trim();
  const to = (env.ENQUIRY_NOTIFY_TO ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const notify = apiKey && from && to.length ? { apiKey, from, to } : null;

  const allowedOrigins = [env.NEXT_PUBLIC_SITE_URL, ...(env.ENQUIRY_ALLOWED_ORIGINS ?? "").split(",")]
    .map((s) => s?.trim())
    .filter((s): s is string => !!s && isUrl(s))
    .map((s) => new URL(s).origin);

  return {
    requested,
    mode: problems.length && requested !== "off" ? "off" : requested,
    problems,
    databaseUrl,
    hashSecret,
    privacyUrl: privacyUrl && isUrl(privacyUrl) ? privacyUrl : null,
    allowedOrigins,
    notify,
    limits: {
      perClient10Min: int(env.ENQUIRY_LIMIT_PER_10_MIN, 5),
      perClientDay: int(env.ENQUIRY_LIMIT_PER_DAY, 20),
      siteHour: int(env.ENQUIRY_LIMIT_SITE_PER_HOUR, 200),
    },
  };
}

/** The part of the configuration the page may know: the mode and the privacy notice link. */
export function publicConfig(c: EnquiryConfig = readConfig()): PublicEnquiryConfig {
  return { mode: c.mode, privacyUrl: c.privacyUrl };
}
