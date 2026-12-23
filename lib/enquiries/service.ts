// The enquiry workflow, independent of Next.js and of the database library: the route handler
// supplies a store, the tests supply the same store or a failing one. Every outcome maps to one
// HTTP status and one error code from the contract.
import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";
import type { ApiErrorCode, Category, EnquiryFields, FieldErrors } from "./contract";
import type { EnquiryConfig } from "./config";
import { countLinks, parseEnquiryRequest } from "./validation";

export type StoredEnquiry = {
  id: string;
  reference: string;
  contentHash: string;
  isDemo: boolean;
  status: "NEW" | "IN_PROGRESS" | "CLOSED" | "SPAM";
  notificationStatus: "NOT_REQUIRED" | "PENDING" | "SENT" | "FAILED";
  createdAt: Date;
};

export type NewEnquiry = {
  reference: string;
  category: "SHOWROOM_VISIT" | "PRICING" | "QUESTION";
  equipmentSlug: string | null;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  status: "NEW" | "SPAM";
  isDemo: boolean;
  idempotencyKey: string;
  contentHash: string;
  notificationStatus: "NOT_REQUIRED" | "PENDING";
};

/** Thrown by a store when a unique column already holds the value. */
export class UniqueViolation extends Error {
  constructor(readonly field: "reference" | "idempotencyKey" | "unknown") {
    super(`unique violation on ${field}`);
  }
}

export interface EnquiryStore {
  findByIdempotencyKey(key: string): Promise<StoredEnquiry | null>;
  findRecentByContentHash(hash: string, since: Date): Promise<StoredEnquiry | null>;
  create(data: NewEnquiry): Promise<StoredEnquiry>;
  /** Adds one to the counter for this key and window, and returns the new count. */
  hitRateLimit(key: string, windowStart: Date): Promise<number>;
  pruneRateLimits(before: Date): Promise<void>;
}

export type Outcome =
  | { kind: "saved"; status: 201 | 200; enquiry: StoredEnquiry; duplicate: boolean; notify: boolean }
  | { kind: "error"; status: number; code: ApiErrorCode; message: string; fields?: FieldErrors; retryAfterSeconds?: number };

const CATEGORY_TO_DB: Record<Category, NewEnquiry["category"]> = {
  showroom_visit: "SHOWROOM_VISIT",
  pricing: "PRICING",
  question: "QUESTION",
};

/** A repeat of the same message from the same address inside this window is the same enquiry. */
export const DUPLICATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_LINKS = 3;
// Crockford base32 without I, L, O, U: no letters that read as numbers
const REF_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export const newReference = () => `BM-${Array.from({ length: 6 }, () => REF_ALPHABET[randomInt(REF_ALPHABET.length)]).join("")}`;

export function contentHash(f: EnquiryFields) {
  return createHash("sha256")
    .update([f.email.toLowerCase(), f.category, f.equipment, f.message.toLowerCase().replace(/\s+/g, " ")].join("\u0000"))
    .digest("hex");
}

// in demo mode without ENQUIRY_HASH_SECRET, rate-limit keys use a secret that lasts as long as the process
const processSecret = randomBytes(32).toString("hex");
const hmac = (secret: string, value: string) => createHmac("sha256", secret).update(value).digest("hex");

const err = (status: number, code: ApiErrorCode, message: string, extra: Partial<Extract<Outcome, { kind: "error" }>> = {}): Outcome => ({
  kind: "error",
  status,
  code,
  message,
  ...extra,
});

export const MESSAGES = {
  disabled: "This portfolio demo isn't collecting enquiries, so nothing was sent or saved.",
  validation: "Please check the highlighted fields.",
  malformed: "The enquiry could not be read. Please reload the page and try again.",
  conflict: "This form was already used for a different enquiry. Please reload the page and send it again.",
  rateLimited: (min: number) => `Too many enquiries from your connection. Please try again in ${min} minute${min === 1 ? "" : "s"}.`,
  busy: "We're receiving a lot of enquiries right now. Please try again later.",
  storage: "We couldn't save your enquiry, so nothing was sent. Please try again in a few minutes.",
} as const;

type Deps = {
  store: EnquiryStore | null;
  config: EnquiryConfig;
  /** An address that identifies the client for rate limiting, or null when unknown. */
  clientAddress: string | null;
  now?: () => Date;
  log?: (event: string, detail: Record<string, unknown>) => void;
};

/** Runs one enquiry submission from an untrusted JSON body to a saved row (or a reason why not). */
export async function submitEnquiry(body: unknown, deps: Deps): Promise<Outcome> {
  const now = deps.now ?? (() => new Date());
  const log = deps.log ?? (() => {});
  const { config } = deps;

  const parsed = parseEnquiryRequest(body);
  if (!parsed.ok) {
    if (parsed.malformed) return err(400, "invalid_json", MESSAGES.malformed);
    return err(422, "validation_failed", MESSAGES.validation, { fields: parsed.fields });
  }
  // validation runs in every mode, so the demo form still shows real server-side checks
  if (config.mode === "off" || !deps.store) return err(503, "enquiries_disabled", MESSAGES.disabled);

  const store = deps.store;
  const { fields, idempotencyKey, honeypot } = parsed.value;
  const hash = contentHash(fields);

  try {
    // 1. the same request again (a retry after a lost response, a double click): answer as before
    const replay = await store.findByIdempotencyKey(idempotencyKey);
    if (replay) {
      if (replay.contentHash !== hash) return err(409, "idempotency_conflict", MESSAGES.conflict);
      return { kind: "saved", status: 200, enquiry: replay, duplicate: true, notify: false };
    }

    // 2. rate limits: per client over 10 minutes and a day, and for the whole site per hour
    const t = now().getTime();
    const secret = config.hashSecret ?? processSecret;
    const windows = [
      { key: hmac(secret, `client:10m:${deps.clientAddress ?? "unknown"}`), size: 10 * 60_000, max: config.limits.perClient10Min, site: false },
      { key: hmac(secret, `client:1d:${deps.clientAddress ?? "unknown"}`), size: 86_400_000, max: config.limits.perClientDay, site: false },
      { key: hmac(secret, "site:1h"), size: 3_600_000, max: config.limits.siteHour, site: true },
    ];
    for (const w of windows) {
      const start = Math.floor(t / w.size) * w.size;
      const count = await store.hitRateLimit(w.key, new Date(start));
      if (count > w.max) {
        const retryAfterSeconds = Math.max(1, Math.ceil((start + w.size - t) / 1000));
        log("enquiry_rate_limited", { window: w.site ? "site" : w.size === 86_400_000 ? "client_day" : "client_10m", count });
        return err(429, "rate_limited", w.site ? MESSAGES.busy : MESSAGES.rateLimited(Math.ceil(retryAfterSeconds / 60)), { retryAfterSeconds });
      }
    }
    // old counters are no use; clear them now and then rather than on every request
    if (Math.random() < 0.02) store.pruneRateLimits(new Date(t - 2 * 86_400_000)).catch(() => {});

    // 3. the same enquiry sent again from a fresh page within the window: point to the first one
    const repeat = await store.findRecentByContentHash(hash, new Date(t - DUPLICATE_WINDOW_MS));
    if (repeat) return { kind: "saved", status: 200, enquiry: repeat, duplicate: true, notify: false };

    // 4. save. Suspected spam is kept, marked, and never notified, so a false alarm can be recovered.
    const spam = honeypot || countLinks(fields.message) > MAX_LINKS;
    const notify = !!config.notify && !spam;
    const data: Omit<NewEnquiry, "reference"> = {
      category: CATEGORY_TO_DB[fields.category],
      equipmentSlug: fields.equipment || null,
      name: fields.name,
      email: fields.email,
      phone: fields.phone || null,
      message: fields.message,
      status: spam ? "SPAM" : "NEW",
      isDemo: config.mode === "demo",
      idempotencyKey,
      contentHash: hash,
      notificationStatus: notify ? "PENDING" : "NOT_REQUIRED",
    };
    for (let attempt = 0; ; attempt++) {
      try {
        const enquiry = await store.create({ ...data, reference: newReference() });
        log("enquiry_saved", { id: enquiry.id, spam, demo: enquiry.isDemo });
        return { kind: "saved", status: 201, enquiry, duplicate: false, notify };
      } catch (e) {
        if (!(e instanceof UniqueViolation)) throw e;
        if (e.field === "reference" && attempt < 4) continue; // one in a billion: draw another code
        // two identical requests raced each other: the other one saved it
        const winner = await store.findByIdempotencyKey(idempotencyKey);
        if (winner && winner.contentHash === hash) return { kind: "saved", status: 200, enquiry: winner, duplicate: true, notify: false };
        throw e;
      }
    }
  } catch (e) {
    // the database is down, unreachable or refused the write: say so plainly, keep the details in the log
    log("enquiry_storage_error", { error: e instanceof Error ? `${e.name}: ${e.message.split("\n")[0].slice(0, 200)}` : String(e) });
    return err(503, "storage_unavailable", MESSAGES.storage);
  }
}
