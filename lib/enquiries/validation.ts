// Validation shared by the form and the API. The browser runs it for instant feedback; the server
// runs it again on whatever actually arrives, because anything can be sent to an API.
import { products } from "@/data/products";
import { CATEGORIES, LIMITS, type Category, type EnquiryFields, type FieldErrors } from "./contract";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^[+()\d\s-]{7,20}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// C0/C1 control characters, except tab and line breaks (kept in messages only)
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
const ZERO_WIDTH = /[\u200b-\u200d\u2060\ufeff]/g;

export const EQUIPMENT_SLUGS: readonly string[] = products.map((p) => p.slug);

const clean = (s: string) => s.normalize("NFC").replace(CONTROL, "").replace(ZERO_WIDTH, "");
/** One line: control characters removed, every kind of space or line break turned into one plain space. */
const line = (s: string) => clean(s).replace(/\s+/g, " ").trim();
/** Length in characters (code points), as PostgreSQL counts it, not UTF-16 units. */
const chars = (s: string) => Array.from(s).length;

/** Tidies what a visitor typed, the same way in the browser and on the server. */
export function normalise(v: EnquiryFields): EnquiryFields {
  return {
    name: line(v.name),
    email: line(v.email).replace(/\s/g, ""),
    phone: line(v.phone),
    equipment: line(v.equipment),
    category: v.category,
    message: clean(v.message).replace(/\r\n?/g, "\n").replace(/\n{4,}/g, "\n\n\n").trim(),
  };
}

/** Checks normalised fields. An empty result means the enquiry can be sent. */
export function validateFields(v: EnquiryFields): FieldErrors {
  const e: FieldErrors = {};
  if (chars(v.name) < LIMITS.nameMin) e.name = "Please enter your name.";
  else if (chars(v.name) > LIMITS.name) e.name = `Please keep your name under ${LIMITS.name} characters.`;
  if (!EMAIL.test(v.email) || chars(v.email) > LIMITS.email) e.email = "Please enter a valid email address.";
  if (v.phone && !PHONE.test(v.phone)) e.phone = "Use digits, spaces, +, - or brackets only.";
  if (v.equipment && !EQUIPMENT_SLUGS.includes(v.equipment)) e.equipment = "Choose a station from the list.";
  if (!(CATEGORIES as readonly string[]).includes(v.category)) e.category = "Choose what you'd like to do.";
  if (chars(v.message) < LIMITS.messageMin) e.message = `Tell us a little more (at least ${LIMITS.messageMin} characters).`;
  else if (chars(v.message) > LIMITS.message) e.message = `Please keep it under ${LIMITS.message.toLocaleString("en-GB")} characters.`;
  return e;
}

export type ParsedEnquiry = {
  fields: EnquiryFields;
  idempotencyKey: string;
  honeypot: boolean;
};

const str = (x: unknown) => (typeof x === "string" ? x : "");

/** Server side: turns an untrusted JSON body into a checked enquiry, or field errors. */
export function parseEnquiryRequest(body: unknown): { ok: true; value: ParsedEnquiry } | { ok: false; fields: FieldErrors; malformed?: boolean } {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, fields: {}, malformed: true };
  const b = body as Record<string, unknown>;
  // every field must be a string if present: a number or object where text belongs is a malformed request
  for (const k of ["name", "email", "phone", "equipment", "category", "message", "idempotencyKey", "company"]) {
    if (b[k] !== undefined && b[k] !== null && typeof b[k] !== "string") return { ok: false, fields: {}, malformed: true };
  }
  // refuse oversized values before normalising them
  const raw = { name: str(b.name), email: str(b.email), phone: str(b.phone), equipment: str(b.equipment), message: str(b.message) };
  const tooLong: FieldErrors = {};
  if (raw.name.length > LIMITS.name * 2) tooLong.name = `Please keep your name under ${LIMITS.name} characters.`;
  if (raw.email.length > LIMITS.email * 2) tooLong.email = "Please enter a valid email address.";
  if (raw.phone.length > 64) tooLong.phone = "Use digits, spaces, +, - or brackets only.";
  if (raw.equipment.length > 64) tooLong.equipment = "Choose a station from the list.";
  if (raw.message.length > LIMITS.message * 2) tooLong.message = `Please keep it under ${LIMITS.message.toLocaleString("en-GB")} characters.`;
  if (Object.keys(tooLong).length) return { ok: false, fields: tooLong };

  const fields = normalise({ ...raw, category: str(b.category) as Category });
  const errors = validateFields(fields);
  if (Object.keys(errors).length) return { ok: false, fields: errors };
  const idempotencyKey = str(b.idempotencyKey).toLowerCase();
  if (!UUID.test(idempotencyKey)) return { ok: false, fields: {}, malformed: true };
  return { ok: true, value: { fields, idempotencyKey, honeypot: str(b.company).trim().length > 0 } };
}

/** Counts links in a message; more than a few is the usual sign of link spam. */
export const countLinks = (s: string) => (s.match(/https?:\/\/|www\.|\[url=|<a\s/gi) ?? []).length;
