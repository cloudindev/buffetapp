import "dotenv/config";
process.env.NFC_MASTER_KEY ??= Buffer.alloc(32, 7).toString("base64");
process.env.IP_HASH_SALT ??= "test-salt";
