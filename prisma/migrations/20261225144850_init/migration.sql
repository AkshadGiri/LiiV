-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');

-- CreateEnum
CREATE TYPE "ActivityCategory" AS ENUM ('CODING', 'FITNESS', 'SLEEP', 'READING', 'PRODUCTIVITY');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('COMMIT', 'PULL_REQUEST', 'ISSUE', 'WORKOUT', 'SLEEP', 'READING_SESSION', 'TASK_COMPLETED', 'FOCUS_SESSION', 'MEETING', 'LEARNING_SESSION');

-- CreateEnum
CREATE TYPE "BookStatus" AS ENUM ('PLANNED', 'READING', 'FINISHED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified_at" TIMESTAMPTZ(3),
    "password_hash" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "user_id" UUID NOT NULL,
    "display_name" TEXT NOT NULL,
    "avatar_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "user_preferences" (
    "user_id" UUID NOT NULL,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "ai_enabled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "user_preferences_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "action" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "request_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_sources" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_simulated" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "activity_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "source_id" TEXT NOT NULL,
    "external_id" TEXT,
    "category" "ActivityCategory" NOT NULL,
    "type" "ActivityType" NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,
    "started_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "duration_minutes" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coding_activities" (
    "activity_id" UUID NOT NULL,
    "repository" TEXT NOT NULL,
    "reference" TEXT,
    "additions" INTEGER,
    "deletions" INTEGER,
    "state" TEXT,

    CONSTRAINT "coding_activities_pkey" PRIMARY KEY ("activity_id")
);

-- CreateTable
CREATE TABLE "fitness_activities" (
    "activity_id" UUID NOT NULL,
    "workout_type" TEXT NOT NULL,
    "distance_meters" INTEGER,
    "calories" INTEGER,
    "avg_heart_rate" INTEGER,
    "steps" INTEGER,

    CONSTRAINT "fitness_activities_pkey" PRIMARY KEY ("activity_id")
);

-- CreateTable
CREATE TABLE "sleep_records" (
    "activity_id" UUID NOT NULL,
    "quality" INTEGER,
    "deep_minutes" INTEGER,
    "rem_minutes" INTEGER,
    "awake_minutes" INTEGER,

    CONSTRAINT "sleep_records_pkey" PRIMARY KEY ("activity_id")
);

-- CreateTable
CREATE TABLE "books" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT NOT NULL DEFAULT '',
    "total_pages" INTEGER,
    "status" "BookStatus" NOT NULL DEFAULT 'READING',
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reading_sessions" (
    "activity_id" UUID NOT NULL,
    "book_id" UUID,
    "pages_read" INTEGER NOT NULL,

    CONSTRAINT "reading_sessions_pkey" PRIMARY KEY ("activity_id")
);

-- CreateTable
CREATE TABLE "focus_sessions" (
    "activity_id" UUID NOT NULL,
    "project" TEXT,
    "interruptions" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "focus_sessions_pkey" PRIMARY KEY ("activity_id")
);

-- CreateTable
CREATE TABLE "productivity_records" (
    "activity_id" UUID NOT NULL,
    "project" TEXT,
    "attendee_count" INTEGER,

    CONSTRAINT "productivity_records_pkey" PRIMARY KEY ("activity_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "activities_user_id_occurred_at_id_idx" ON "activities"("user_id", "occurred_at" DESC, "id");

-- CreateIndex
CREATE INDEX "activities_user_id_category_occurred_at_idx" ON "activities"("user_id", "category", "occurred_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "activities_user_id_source_id_external_id_key" ON "activities"("user_id", "source_id", "external_id");

-- CreateIndex
CREATE INDEX "coding_activities_repository_idx" ON "coding_activities"("repository");

-- CreateIndex
CREATE UNIQUE INDEX "books_user_id_title_author_key" ON "books"("user_id", "title", "author");

-- CreateIndex
CREATE INDEX "reading_sessions_book_id_idx" ON "reading_sessions"("book_id");

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_source_id_fkey" FOREIGN KEY ("source_id") REFERENCES "activity_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coding_activities" ADD CONSTRAINT "coding_activities_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fitness_activities" ADD CONSTRAINT "fitness_activities_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sleep_records" ADD CONSTRAINT "sleep_records_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "books" ADD CONSTRAINT "books_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_sessions" ADD CONSTRAINT "reading_sessions_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reading_sessions" ADD CONSTRAINT "reading_sessions_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "productivity_records" ADD CONSTRAINT "productivity_records_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Constraints Prisma cannot express. Keep these when squashing migrations.
ALTER TABLE "users" ADD CONSTRAINT "users_email_normalized" CHECK ("email" = lower(btrim("email")) AND "email" <> '');
ALTER TABLE "activities" ADD CONSTRAINT "activities_duration_non_negative" CHECK ("duration_minutes" >= 0);
ALTER TABLE "activities" ADD CONSTRAINT "activities_ends_after_start" CHECK ("ended_at" >= "started_at");
ALTER TABLE "coding_activities" ADD CONSTRAINT "coding_activities_non_negative" CHECK ("additions" >= 0 AND "deletions" >= 0);
ALTER TABLE "fitness_activities" ADD CONSTRAINT "fitness_activities_non_negative" CHECK ("distance_meters" >= 0 AND "calories" >= 0 AND "avg_heart_rate" > 0 AND "steps" >= 0);
ALTER TABLE "sleep_records" ADD CONSTRAINT "sleep_records_quality_range" CHECK ("quality" BETWEEN 1 AND 5);
ALTER TABLE "sleep_records" ADD CONSTRAINT "sleep_records_non_negative" CHECK ("deep_minutes" >= 0 AND "rem_minutes" >= 0 AND "awake_minutes" >= 0);
ALTER TABLE "books" ADD CONSTRAINT "books_total_pages_positive" CHECK ("total_pages" > 0);
ALTER TABLE "reading_sessions" ADD CONSTRAINT "reading_sessions_pages_non_negative" CHECK ("pages_read" >= 0);
ALTER TABLE "focus_sessions" ADD CONSTRAINT "focus_sessions_interruptions_non_negative" CHECK ("interruptions" >= 0);
ALTER TABLE "productivity_records" ADD CONSTRAINT "productivity_records_attendees_non_negative" CHECK ("attendee_count" >= 0);
