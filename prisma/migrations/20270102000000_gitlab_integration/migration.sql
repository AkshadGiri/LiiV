-- AlterEnum
ALTER TYPE "IntegrationProvider" ADD VALUE IF NOT EXISTS 'GITLAB';

-- Reference data for GitLab activity source
INSERT INTO "activity_sources" ("id", "name", "is_simulated") VALUES
  ('gitlab', 'GitLab', false)
ON CONFLICT ("id") DO NOTHING;
