// Test database helper. TEST_DATABASE_URL must name a database whose name contains "test":
// the tests write to it freely. Run the migrations on it first (see BACKEND.md).
import { randomBytes, randomUUID } from "node:crypto";
import { pgAdapter } from "@/lib/enquiries/pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { readConfig, type EnquiryConfig } from "@/lib/enquiries/config";
import type { EnquiryFields } from "@/lib/enquiries/contract";

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? "";
export const hasTestDb = /^postgres(ql)?:\/\/.+\/[^/?]*test[^/?]*(\?.*)?$/i.test(TEST_DATABASE_URL);
export const skipReason = "Set TEST_DATABASE_URL to a PostgreSQL database whose name contains 'test' (see .env.example).";

let client: PrismaClient | null = null;
export const db = () => (client ??= new PrismaClient({ adapter: pgAdapter(TEST_DATABASE_URL) }));
export const closeDb = async () => {
  await client?.$disconnect();
  client = null;
};

/** A demo-mode configuration with its own hashing secret, so each test gets its own rate-limit counters. */
export const config = (over: Partial<EnquiryConfig> = {}, env: Record<string, string> = {}): EnquiryConfig => ({
  ...readConfig({ ENQUIRY_MODE: "demo", DATABASE_URL: TEST_DATABASE_URL, ENQUIRY_HASH_SECRET: randomBytes(24).toString("hex"), ...env }),
  ...over,
});

/** A valid request with a unique message, so tests never see each other's rows as duplicates. */
export const request = (over: Partial<EnquiryFields & { idempotencyKey: string; company: string }> = {}) => ({
  name: "Asha Demo",
  email: `asha.${randomBytes(4).toString("hex")}@example.com`,
  phone: "",
  equipment: "smart-squat-rack",
  category: "showroom_visit",
  message: `Could I try the rack on Saturday? (test ${randomUUID()})`,
  idempotencyKey: randomUUID(),
  ...over,
});

export const clientAddress = () => `198.51.100.${1 + Math.floor(Math.random() * 250)}:${randomBytes(3).toString("hex")}`;
