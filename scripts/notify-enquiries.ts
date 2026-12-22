// Retries owed notification emails: `npm run enquiries:notify`. Safe to run on a schedule
// (cron, a CI job): rows are claimed one at a time, and Resend ignores a repeat of the same email.
import "dotenv/config";
import { PrismaClient } from "../lib/generated/prisma/client";
import { pgAdapter } from "../lib/enquiries/pg";
import { readConfig } from "../lib/enquiries/config";
import { deliverPendingNotifications } from "../lib/enquiries/notify";

async function main() {
  const config = readConfig();
  if (!config.databaseUrl) throw new Error("DATABASE_URL is not set.");
  if (!config.notify) {
    console.log("Notifications are not configured (RESEND_API_KEY, ENQUIRY_NOTIFY_FROM, ENQUIRY_NOTIFY_TO). Nothing to do.");
    return;
  }
  const prisma = new PrismaClient({ adapter: pgAdapter(config.databaseUrl) });
  const result = await deliverPendingNotifications(prisma, config.notify);
  console.log(`Notifications: ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
