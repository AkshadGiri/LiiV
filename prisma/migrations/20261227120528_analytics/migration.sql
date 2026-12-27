-- AlterTable
ALTER TABLE "users" ADD COLUMN     "demo_expires_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "daily_metrics" (
    "user_id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "category" "ActivityCategory" NOT NULL,
    "count" INTEGER NOT NULL,
    "minutes" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "daily_metrics_pkey" PRIMARY KEY ("user_id","category","day")
);

-- CreateIndex
CREATE INDEX "daily_metrics_user_id_day_idx" ON "daily_metrics"("user_id", "day");

-- CreateIndex
CREATE INDEX "users_demo_expires_at_idx" ON "users"("demo_expires_at");

-- AddForeignKey
ALTER TABLE "daily_metrics" ADD CONSTRAINT "daily_metrics_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "users" ADD CONSTRAINT "users_demo_expiry" CHECK ("is_demo" = ("demo_expires_at" IS NOT NULL));

-- Reference data that every environment needs.
INSERT INTO "activity_sources" ("id", "name", "is_simulated") VALUES
  ('manual', 'Manual entry', false),
  ('csv', 'CSV import', false),
  ('github', 'GitHub', false),
  ('google_calendar', 'Google Calendar', false),
  ('demo', 'Simulated demo data', true)
ON CONFLICT ("id") DO NOTHING;
