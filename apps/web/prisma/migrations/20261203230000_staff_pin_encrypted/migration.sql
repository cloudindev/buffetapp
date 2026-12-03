-- Reversible (AES-256-GCM) copy of staff PINs so managers can view them in the backoffice.
ALTER TABLE "StaffMember" ADD COLUMN "pinEncrypted" TEXT;
