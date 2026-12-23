-- Host verification + availability on Profile.
ALTER TABLE "Profile" ADD COLUMN "isAvailable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Profile" ADD COLUMN "verificationRequestedAt" TIMESTAMP(3);
