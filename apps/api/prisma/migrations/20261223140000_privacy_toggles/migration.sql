-- Privacy settings: opt out of discovery, hide online/last-seen from others.
ALTER TABLE "Profile" ADD COLUMN "discoverable" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Profile" ADD COLUMN "showOnlineStatus" BOOLEAN NOT NULL DEFAULT true;
