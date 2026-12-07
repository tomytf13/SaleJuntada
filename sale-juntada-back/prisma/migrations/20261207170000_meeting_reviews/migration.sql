BEGIN;
CREATE TABLE "MeetingReview" (
  "participantId" TEXT PRIMARY KEY REFERENCES "Participant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "stars" INTEGER NOT NULL CHECK ("stars" BETWEEN 1 AND 5),
  "comment" VARCHAR(1000) NOT NULL DEFAULT '',
  "updatedAt" TIMESTAMP(3) NOT NULL
);
ALTER TABLE "MeetingReview" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON "MeetingReview" FROM PUBLIC;
DO $$ DECLARE client_role text; BEGIN
  FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
    EXECUTE format('REVOKE ALL ON "MeetingReview" FROM %I', client_role);
  END LOOP;
END $$;
ALTER TABLE "GatheringReminder" ADD COLUMN "reviewDueAt" TIMESTAMP(3), ADD COLUMN "reviewAttempts" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "GatheringReminder_reviewDueAt_idx" ON "GatheringReminder"("reviewDueAt");
COMMIT;
