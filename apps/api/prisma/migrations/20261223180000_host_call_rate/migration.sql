-- Per-host call rates (null = use the platform default for that call type).
ALTER TABLE "Profile" ADD COLUMN "audioRatePerMinuteMinor" INTEGER;
ALTER TABLE "Profile" ADD COLUMN "videoRatePerMinuteMinor" INTEGER;
