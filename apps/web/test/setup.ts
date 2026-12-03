import "dotenv/config";
// Integration tests always run against the dedicated test database.
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgresql://localhost:5432/buffetapp_test";
process.env.REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://localhost:6379/15";
process.env.NFC_MASTER_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.IP_HASH_SALT ??= "test-salt";
