-- Platform admin area (/admin): BuffetApp staff flag on users and organization suspension.
ALTER TABLE "user" ADD COLUMN "platformAdmin" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Organization" ADD COLUMN "suspendedAt" TIMESTAMP(3);
ALTER TABLE "Organization" ADD COLUMN "suspendedReason" TEXT;
