// POST /api/inquiry: saves a product enquiry or showroom visit request.
// The only route that touches enquiries. There is no GET: stored enquiries are never served.
// Contract: lib/enquiries/contract.ts. Workflow: lib/enquiries/service.ts. Docs: BACKEND.md.
import { after } from "next/server";
import { readConfig } from "@/lib/enquiries/config";
import type { ApiErrorCode, EnquiryFailure, EnquirySuccess } from "@/lib/enquiries/contract";
import { deliverNotification } from "@/lib/enquiries/notify";
import { prismaStore } from "@/lib/enquiries/prisma-store";
import { submitEnquiry, type Outcome } from "@/lib/enquiries/service";
import { getPrisma } from "@/lib/server/db";

// pg needs Node.js, not the edge runtime
export const runtime = "nodejs";

const MAX_BODY_BYTES = 16 * 1024;

const headers = (extra: Record<string, string> = {}) => ({
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  ...extra,
});

const fail = (status: number, code: ApiErrorCode, message: string, extra: Partial<EnquiryFailure["error"]> = {}, h: Record<string, string> = {}) =>
  new Response(JSON.stringify({ ok: false, error: { code, message, ...extra } } satisfies EnquiryFailure), { status, headers: headers(h) });

const log = (event: string, detail: Record<string, unknown>) =>
  (event.includes("error") ? console.error : console.info)(JSON.stringify({ event, ...detail, at: new Date().toISOString() }));

/**
 * The address used for rate limiting. Hosting platforms (Vercel, most reverse proxies) set
 * x-real-ip or put the client last in x-forwarded-for; the last entry is the one added by the
 * nearest proxy, so a visitor cannot choose it. Only an HMAC of it is ever stored.
 */
function clientAddress(req: Request) {
  const real = req.headers.get("x-real-ip")?.trim();
  if (real) return real;
  const fwd = req.headers.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return fwd?.length ? fwd[fwd.length - 1] : null;
}

/** Only this site's own pages may post here; other sites cannot submit through a visitor's browser. */
function originAllowed(req: Request, allowed: string[]) {
  if (req.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = req.headers.get("origin");
  if (!origin) return true; // not sent by a browser form (curl, server-to-server); rate limits still apply
  let o: string;
  try {
    o = new URL(origin).origin;
  } catch {
    return false;
  }
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const self = host ? [`https://${host}`, `http://${host}`] : [];
  return [...self, ...allowed].includes(o);
}

export async function POST(req: Request) {
  const config = readConfig();
  if (config.problems.length) log("enquiry_config_error", { requested: config.requested, problems: config.problems });

  if (!originAllowed(req, config.allowedOrigins)) return fail(403, "forbidden_origin", "Enquiries can only be sent from this website.");
  if (!/^application\/json\b/i.test(req.headers.get("content-type") ?? "")) return fail(415, "unsupported_media_type", "Send the enquiry as JSON.");
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return fail(413, "payload_too_large", "The enquiry is too long.");

  let body: unknown;
  try {
    const text = await req.text();
    if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return fail(413, "payload_too_large", "The enquiry is too long.");
    body = JSON.parse(text);
  } catch {
    return fail(400, "invalid_json", "The enquiry could not be read. Please reload the page and try again.");
  }

  let outcome: Outcome;
  try {
    const prisma = config.mode !== "off" && config.databaseUrl ? getPrisma(config.databaseUrl) : null;
    outcome = await submitEnquiry(body, { store: prisma && prismaStore(prisma), config, clientAddress: clientAddress(req), log });
    if (outcome.kind === "saved" && outcome.notify && config.notify && prisma) {
      const { notify } = config;
      const id = outcome.enquiry.id;
      // after the response: the visitor never waits for the email, and a failure leaves the row FAILED for a retry
      after(() => deliverNotification(prisma, notify, id).catch((e) => log("enquiry_notify_error", { id, error: String(e).slice(0, 200) })));
    }
  } catch (e) {
    log("enquiry_internal_error", { error: e instanceof Error ? e.name : "unknown" });
    return fail(500, "internal_error", "Something went wrong on our side. Your enquiry was not saved.");
  }

  if (outcome.kind === "error") {
    const { status, code, message, fields, retryAfterSeconds } = outcome;
    return fail(status, code, message, { fields, retryAfterSeconds }, retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : {});
  }
  const { enquiry, duplicate, status } = outcome;
  const body2: EnquirySuccess = {
    ok: true,
    data: { reference: enquiry.reference, receivedAt: enquiry.createdAt.toISOString(), duplicate, demo: enquiry.isDemo },
  };
  return new Response(JSON.stringify(body2), { status, headers: headers() });
}
