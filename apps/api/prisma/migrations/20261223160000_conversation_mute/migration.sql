-- Per-participant conversation mute (silences the muter's alerts only).
ALTER TABLE "Conversation" ADD COLUMN "userAMuted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Conversation" ADD COLUMN "userBMuted" BOOLEAN NOT NULL DEFAULT false;
