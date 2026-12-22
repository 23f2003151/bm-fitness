// Synthetic demo data: `npm run db:seed`. Every row is made up, uses example.com addresses
// (reserved for documentation, RFC 2606) and is marked is_demo. Running it again changes nothing:
// each row has a fixed idempotency key.
import "dotenv/config";
import { createHash } from "node:crypto";
import { PrismaClient } from "../lib/generated/prisma/client";
import { pgAdapter } from "../lib/enquiries/pg";

const rows = [
  { ref: "BM-DEM001", category: "SHOWROOM_VISIT", slug: "smart-squat-rack", name: "Asha Demo", email: "asha.demo@example.com", phone: "+91 98000 00001", message: "Could I try the squat rack on a Saturday morning? Two of us would come.", status: "NEW", days: 0 },
  { ref: "BM-DEM002", category: "PRICING", slug: "ai-cable-trainer", name: "Rohan Sample", email: "rohan.sample@example.com", phone: null, message: "Please send a quote for the cable trainer delivered to Gurugram.", status: "IN_PROGRESS", days: 1 },
  { ref: "BM-DEM003", category: "QUESTION", slug: "performance-runner", name: "Meera Test", email: "meera.test@example.com", phone: null, message: "What floor space does the treadmill need, including the run-off behind it?", status: "CLOSED", days: 4 },
  { ref: "BM-DEM004", category: "SHOWROOM_VISIT", slug: null, name: "Kabir Placeholder", email: "kabir@example.com", phone: "+91 98000 00004", message: "We are fitting out a studio and would like to walk the whole floor.", status: "NEW", days: 2 },
  { ref: "BM-DEM005", category: "PRICING", slug: "precision-chest-press", name: "Neha Fictional", email: "neha.fictional@example.com", phone: null, message: "Is there a price for two chest press stations together?", status: "NEW", days: 6 },
] as const;

const keyFor = (ref: string) => {
  const h = createHash("sha256").update(`bm-seed:${ref}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
};

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL (see .env.example) before seeding.");
  const prisma = new PrismaClient({ adapter: pgAdapter(url) });
  for (const r of rows) {
    const createdAt = new Date(Date.now() - r.days * 86_400_000);
    await prisma.enquiry.upsert({
      where: { idempotencyKey: keyFor(r.ref) },
      update: {},
      create: {
        reference: r.ref,
        category: r.category,
        equipmentSlug: r.slug,
        name: r.name,
        email: r.email,
        phone: r.phone,
        message: r.message,
        status: r.status,
        isDemo: true,
        idempotencyKey: keyFor(r.ref),
        contentHash: createHash("sha256").update(`seed:${r.ref}`).digest("hex"),
        createdAt,
      },
    });
  }
  const count = await prisma.enquiry.count({ where: { isDemo: true } });
  console.log(`Demo data in place: ${count} demo enquiries.`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
