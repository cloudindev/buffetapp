import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptTagKeys, encryptTagKeys, generateTagKeys, keyBuffer } from "./keys";

const MASTER = randomBytes(32).toString("base64");

describe("generateTagKeys", () => {
  it("returns two distinct random 16-byte hex keys", () => {
    const a = generateTagKeys();
    const b = generateTagKeys();
    expect(a.metaKey).toMatch(/^[0-9A-F]{32}$/);
    expect(a.fileKey).toMatch(/^[0-9A-F]{32}$/);
    expect(a.metaKey).not.toBe(a.fileKey);
    expect(a.metaKey).not.toBe(b.metaKey);
    expect(keyBuffer(a.metaKey).length).toBe(16);
  });
});

describe("encryptTagKeys / decryptTagKeys", () => {
  it("round-trips", () => {
    const keys = generateTagKeys();
    const enc = encryptTagKeys(keys, MASTER);
    expect(enc).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(enc).not.toContain(keys.metaKey);
    expect(decryptTagKeys(enc, MASTER)).toEqual(keys);
  });

  it("uses process.env.NFC_MASTER_KEY by default", () => {
    const keys = generateTagKeys();
    expect(decryptTagKeys(encryptTagKeys(keys))).toEqual(keys);
  });

  it("uses a random IV (different ciphertexts for same input)", () => {
    const keys = generateTagKeys();
    expect(encryptTagKeys(keys, MASTER)).not.toBe(encryptTagKeys(keys, MASTER));
  });

  it("fails on tampered ciphertext, tag or IV", () => {
    const enc = encryptTagKeys(generateTagKeys(), MASTER);
    const parts = enc.split(".");
    for (const idx of [1, 2, 3]) {
      const buf = Buffer.from(parts[idx]!, "base64url");
      buf[0]! ^= 0x01;
      const tampered = [...parts];
      tampered[idx] = buf.toString("base64url");
      expect(() => decryptTagKeys(tampered.join("."), MASTER)).toThrow();
    }
  });

  it("fails with the wrong master key", () => {
    const enc = encryptTagKeys(generateTagKeys(), MASTER);
    expect(() => decryptTagKeys(enc, randomBytes(32).toString("base64"))).toThrow(/decrypt/);
  });

  it("rejects malformed envelopes", () => {
    expect(() => decryptTagKeys("v2.a.b.c", MASTER)).toThrow(/format/);
    expect(() => decryptTagKeys("v1.a.b", MASTER)).toThrow(/format/);
    expect(() => decryptTagKeys("", MASTER)).toThrow(/format/);
  });

  it("throws a clear error when the master key is missing or has the wrong length", () => {
    const keys = generateTagKeys();
    expect(() => encryptTagKeys(keys, "")).toThrow(/NFC_MASTER_KEY/);
    expect(() => encryptTagKeys(keys, randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
    expect(() => decryptTagKeys("v1.a.b.c", randomBytes(31).toString("base64"))).toThrow(/32 bytes/);
  });

  it("rejects invalid tag keys", () => {
    expect(() => encryptTagKeys({ metaKey: "zz", fileKey: "00" }, MASTER)).toThrow(/Invalid tag keys/);
  });
});
