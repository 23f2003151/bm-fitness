-- CreateEnum
CREATE TYPE "enquiry_category" AS ENUM ('SHOWROOM_VISIT', 'PRICING', 'QUESTION');

-- CreateEnum
CREATE TYPE "enquiry_status" AS ENUM ('NEW', 'IN_PROGRESS', 'CLOSED', 'SPAM');

-- CreateEnum
CREATE TYPE "notification_status" AS ENUM ('NOT_REQUIRED', 'PENDING', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE "enquiries" (
    "id" UUID NOT NULL,
    "reference" VARCHAR(16) NOT NULL,
    "category" "enquiry_category" NOT NULL,
    "equipment_slug" VARCHAR(64),
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "phone" VARCHAR(32),
    "message" VARCHAR(2000) NOT NULL,
    "status" "enquiry_status" NOT NULL DEFAULT 'NEW',
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "idempotency_key" UUID NOT NULL,
    "content_hash" CHAR(64) NOT NULL,
    "notification_status" "notification_status" NOT NULL DEFAULT 'NOT_REQUIRED',
    "notification_attempts" INTEGER NOT NULL DEFAULT 0,
    "notified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "enquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_buckets" (
    "key" CHAR(64) NOT NULL,
    "window_start" TIMESTAMPTZ(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 1,

    CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("key","window_start")
);

-- CreateIndex
CREATE UNIQUE INDEX "enquiries_reference_key" ON "enquiries"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "enquiries_idempotency_key_key" ON "enquiries"("idempotency_key");

-- CreateIndex
CREATE INDEX "enquiries_status_created_at_idx" ON "enquiries"("status", "created_at");

-- CreateIndex
CREATE INDEX "enquiries_content_hash_created_at_idx" ON "enquiries"("content_hash", "created_at");

-- CreateIndex
CREATE INDEX "enquiries_notification_status_created_at_idx" ON "enquiries"("notification_status", "created_at");

-- CreateIndex
CREATE INDEX "rate_limit_buckets_window_start_idx" ON "rate_limit_buckets"("window_start");

-- Integrity checks that a Prisma schema cannot express (Prisma leaves CHECK constraints alone).
-- They repeat the server-side validation in lib/enquiries/validation.ts, so a bad row cannot be
-- written even by a script that skips the API.
ALTER TABLE "enquiries"
    ADD CONSTRAINT "enquiries_reference_format_check" CHECK ("reference" ~ '^BM-[0-9A-HJKMNP-TV-Z]{6}$'),
    ADD CONSTRAINT "enquiries_name_length_check" CHECK (char_length(btrim("name")) BETWEEN 2 AND 100),
    ADD CONSTRAINT "enquiries_email_format_check" CHECK ("email" ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]{2,}$'),
    ADD CONSTRAINT "enquiries_phone_format_check" CHECK ("phone" IS NULL OR "phone" ~ '^[+()0-9 -]{7,20}$'),
    ADD CONSTRAINT "enquiries_message_length_check" CHECK (char_length(btrim("message")) BETWEEN 10 AND 2000),
    ADD CONSTRAINT "enquiries_equipment_slug_format_check" CHECK ("equipment_slug" IS NULL OR "equipment_slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    ADD CONSTRAINT "enquiries_content_hash_format_check" CHECK ("content_hash" ~ '^[0-9a-f]{64}$'),
    ADD CONSTRAINT "enquiries_notification_attempts_check" CHECK ("notification_attempts" >= 0);

ALTER TABLE "rate_limit_buckets"
    ADD CONSTRAINT "rate_limit_buckets_count_check" CHECK ("count" > 0);
