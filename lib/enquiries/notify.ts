// Optional email to the showroom team when an enquiry is saved, through Resend's HTTP API.
// The database row is the record: an enquiry is saved (notification_status PENDING) before any
// email is tried, a failed email only marks the row FAILED, and `npm run enquiries:notify`
// retries PENDING and FAILED rows later. Resend's idempotency key stops a retry sending twice.
import type { PrismaClient } from "@/lib/generated/prisma/client";
import { products } from "@/data/products";
import type { NotifyConfig } from "./config";

export const MAX_NOTIFY_ATTEMPTS = 5;
const CATEGORY_TEXT = { SHOWROOM_VISIT: "Showroom visit", PRICING: "Pricing and quote", QUESTION: "A question" } as const;

type Row = {
  id: string;
  reference: string;
  category: keyof typeof CATEGORY_TEXT;
  equipmentSlug: string | null;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  isDemo: boolean;
  createdAt: Date;
};

export type Sender = (cfg: NotifyConfig, row: Row) => Promise<void>;

/** Sends one notification email. Throws when Resend does not accept it. */
export const sendWithResend: Sender = async (cfg, row) => {
  const station = row.equipmentSlug ? (products.find((p) => p.slug === row.equipmentSlug)?.name ?? row.equipmentSlug) : "The whole floor";
  const text = [
    row.isDemo ? "DEMO ENQUIRY: synthetic test data from the portfolio demo.\n" : "",
    `Reference: ${row.reference}`,
    `Received: ${row.createdAt.toISOString()}`,
    `Request: ${CATEGORY_TEXT[row.category]}`,
    `Station: ${station}`,
    "",
    `Name: ${row.name}`,
    `Email: ${row.email}`,
    `Phone: ${row.phone ?? "not given"}`,
    "",
    row.message,
    "",
    "Reply to this email to answer the visitor. The enquiry is stored in the database; this email is a copy.",
  ].join("\n");
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.apiKey}`,
      "Content-Type": "application/json",
      // Resend keeps this for 24 hours: a retry of the same enquiry cannot send a second email
      "Idempotency-Key": `bm-enquiry-${row.id}`,
    },
    body: JSON.stringify({
      from: cfg.from,
      to: cfg.to,
      reply_to: row.email,
      subject: `${row.isDemo ? "[Demo] " : ""}New enquiry ${row.reference}: ${CATEGORY_TEXT[row.category]}`,
      text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Resend answered ${res.status}`);
};

/**
 * Tries to send the notification for one enquiry. The row is claimed first with a single UPDATE,
 * so two senders (the request and the retry script) never work on the same row at once.
 */
export async function deliverNotification(prisma: PrismaClient, cfg: NotifyConfig, id: string, send: Sender = sendWithResend): Promise<"sent" | "failed" | "skipped"> {
  const claimed = await prisma.enquiry.updateMany({
    where: { id, notificationStatus: { in: ["PENDING", "FAILED"] }, notificationAttempts: { lt: MAX_NOTIFY_ATTEMPTS } },
    data: { notificationAttempts: { increment: 1 }, notificationStatus: "PENDING" },
  });
  if (claimed.count === 0) return "skipped";
  const row = await prisma.enquiry.findUnique({
    where: { id },
    select: { id: true, reference: true, category: true, equipmentSlug: true, name: true, email: true, phone: true, message: true, isDemo: true, createdAt: true },
  });
  if (!row) return "skipped";
  try {
    await send(cfg, row);
    await prisma.enquiry.update({ where: { id }, data: { notificationStatus: "SENT", notifiedAt: new Date() } });
    return "sent";
  } catch (e) {
    await prisma.enquiry.update({ where: { id }, data: { notificationStatus: "FAILED" } }).catch(() => {});
    console.error(JSON.stringify({ event: "enquiry_notify_failed", id, error: e instanceof Error ? e.message.slice(0, 200) : String(e) }));
    return "failed";
  }
}

/** Retries every enquiry whose email is still owed, oldest first. Used by scripts/notify-enquiries.ts. */
export async function deliverPendingNotifications(prisma: PrismaClient, cfg: NotifyConfig, send: Sender = sendWithResend, limit = 50) {
  // leave rows younger than a minute to the request that saved them
  const due = await prisma.enquiry.findMany({
    where: {
      notificationStatus: { in: ["PENDING", "FAILED"] },
      notificationAttempts: { lt: MAX_NOTIFY_ATTEMPTS },
      updatedAt: { lt: new Date(Date.now() - 60_000) },
    },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  const result = { sent: 0, failed: 0, skipped: 0 };
  for (const { id } of due) result[await deliverNotification(prisma, cfg, id, send)]++;
  return result;
}
