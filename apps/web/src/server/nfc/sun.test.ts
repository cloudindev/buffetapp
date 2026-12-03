import { createCipheriv, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  SunError,
  checkCounter,
  computeSdmMac,
  decryptPiccData,
  deriveSessionMacKey,
  truncateMac,
  verifySun,
} from "./sun";

const ZERO = Buffer.alloc(16);
const hex = (s: string) => Buffer.from(s, "hex");

/*
 * Reference vectors from NXP AN12196 (AES mode), as reproduced in
 * nfc-developer/sdm-backend tests/test_libsdm.py.
 *
 * NOTE on vector 1: it is sometimes quoted as
 *   picc_data=EF963FF7828658A599F3041510E5E89F
 * but that ciphertext does NOT decrypt to a valid PICCDataTag with the zero key
 * (it yields DDE7D19B...). The correct value from AN12196 p.12 (and sdm-backend's
 * test_sun1) is EF963FF7828658A599F3041510671E88, which decrypts to
 * C7 04DE5F1EACC040 3D0000 ... and verifies with cmac 94EED9EE65337086 over
 * an empty MAC input. The mis-quoted variant is tested below as MALFORMED.
 *
 * NOTE on vector 2 (AN12196 p.18): its SDMMAC ECC1E7F6C6C73BF6 is NOT computed over
 * an empty input. In that example the URL also mirrors encrypted file data
 * (enc=CEE9A53E3E463EF1F459635736738962) and SDMMACInputOffset points at the start
 * of that data, so the MAC input is the ASCII text
 * "CEE9A53E3E463EF1F459635736738962&cmac=". With that macInput it verifies; with an
 * empty input it (correctly) fails.
 */
const V1 = {
  piccData: "EF963FF7828658A599F3041510671E88",
  cmac: "94EED9EE65337086",
  uid: "04DE5F1EACC040",
  counter: 61,
};
const V2 = {
  piccData: "FD91EC264309878BE6345CBE53BADF40",
  cmac: "ECC1E7F6C6C73BF6",
  macInput: "CEE9A53E3E463EF1F459635736738962&cmac=",
  uid: "04958CAA5C5E80",
  counter: 8,
};
// sdm-backend test_sun3_custom: non-zero keys, MAC input = encrypted file data (hex ASCII).
const V3 = {
  metaKey: hex("42aff114f2cb3b6141be6dc95dfc5416"),
  fileKey: hex("b62a9baf092439bd43c62aee96b970c5"),
  piccData: "8ACADDEF0A9B62CDAE39A16B83FC14DE",
  cmac: "238B2543A8DEBAD8",
  macInput: "B8436E11F627BB7F543FCC0C1E0D1A89",
  uid: "041D3C8A2D6B80",
  counter: 291,
};

/** Builds a picc_data the way the tag does (for synthetic tests). */
function encryptPicc(metaKey: Buffer, tag: number, uid: Buffer, counter: number): string {
  const plain = Buffer.concat([Buffer.from([tag]), uid, Buffer.alloc(3), randomBytes(5)]);
  plain.writeUIntLE(counter, 8, 3);
  const c = createCipheriv("aes-128-cbc", metaKey, Buffer.alloc(16));
  c.setAutoPadding(false);
  return Buffer.concat([c.update(plain), c.final()]).toString("hex").toUpperCase();
}

describe("decryptPiccData", () => {
  it("decrypts AN12196 vector 1", () => {
    expect(decryptPiccData(V1.piccData, ZERO)).toEqual({ uid: V1.uid, counter: V1.counter, tag: 0xc7 });
  });

  it("decrypts AN12196 vector 2", () => {
    expect(decryptPiccData(V2.piccData, ZERO)).toEqual({ uid: V2.uid, counter: V2.counter, tag: 0xc7 });
  });

  it("decrypts custom-key vector 3", () => {
    expect(decryptPiccData(V3.piccData, V3.metaKey)).toMatchObject({ uid: V3.uid, counter: V3.counter });
  });

  it("accepts lowercase hex", () => {
    expect(decryptPiccData(V1.piccData.toLowerCase(), ZERO).uid).toBe(V1.uid);
  });

  it.each(["", "ABC", "EF963FF7828658A599F3041510671E8", "EF963FF7828658A599F3041510671E8800", "ZZ963FF7828658A599F3041510671E88"])(
    "rejects malformed hex %j",
    (bad) => {
      expect(() => decryptPiccData(bad, ZERO)).toThrowError(SunError);
      try {
        decryptPiccData(bad, ZERO);
      } catch (e) {
        expect((e as SunError).code).toBe("BAD_PICC_HEX");
      }
    },
  );

  it("rejects the mis-quoted vector 1 ciphertext (bad PICCDataTag)", () => {
    expect(() => decryptPiccData("EF963FF7828658A599F3041510E5E89F", ZERO)).toThrowError(SunError);
  });

  it("rejects a wrong meta key", () => {
    expect(() => decryptPiccData(V1.piccData, hex("00112233445566778899aabbccddeeff"))).toThrowError(SunError);
  });

  it("rejects bad key sizes", () => {
    expect(() => decryptPiccData(V1.piccData, Buffer.alloc(8))).toThrowError(/16-byte/);
  });

  it("rejects PICCDataTag without counter mirror or with other UID length", () => {
    const k = randomBytes(16);
    const uid = randomBytes(7);
    const noCtr = encryptPicc(k, 0x87, uid, 1);
    const shortUid = encryptPicc(k, 0xc4, uid, 1);
    const reserved = encryptPicc(k, 0xf7, uid, 1);
    const codeOf = (p: string) => {
      try {
        decryptPiccData(p, k);
      } catch (e) {
        return (e as SunError).code;
      }
      return null;
    };
    expect(codeOf(noCtr)).toBe("BAD_PICC_TAG");
    expect(codeOf(shortUid)).toBe("BAD_UID_LENGTH");
    expect(codeOf(reserved)).toBe("BAD_PICC_TAG");
  });

  it("reads the 24-bit counter little-endian", () => {
    const k = randomBytes(16);
    const uid = hex("04AABBCCDDEEFF");
    expect(decryptPiccData(encryptPicc(k, 0xc7, uid, 0x123456), k).counter).toBe(0x123456);
    expect(decryptPiccData(encryptPicc(k, 0xc7, uid, 0xffffff), k).counter).toBe(0xffffff);
  });
});

describe("computeSdmMac", () => {
  it("reproduces AN12196 vector 1 (empty MAC input)", () => {
    expect(computeSdmMac(ZERO, hex(V1.uid), V1.counter).toString("hex").toUpperCase()).toBe(V1.cmac);
  });

  it("reproduces AN12196 vector 2 (MAC over enc file data + '&cmac=')", () => {
    const mac = computeSdmMac(ZERO, hex(V2.uid), V2.counter, Buffer.from(V2.macInput, "ascii"));
    expect(mac.toString("hex").toUpperCase()).toBe(V2.cmac);
  });

  it("reproduces custom-key vector 3", () => {
    const mac = computeSdmMac(V3.fileKey, hex(V3.uid), V3.counter, Buffer.from(V3.macInput, "ascii"));
    expect(mac.toString("hex").toUpperCase()).toBe(V3.cmac);
  });

  it("returns 8 bytes and depends on uid / counter / input", () => {
    const k = randomBytes(16);
    const uid = randomBytes(7);
    const a = computeSdmMac(k, uid, 1);
    expect(a.length).toBe(8);
    expect(computeSdmMac(k, uid, 2).equals(a)).toBe(false);
    expect(computeSdmMac(k, randomBytes(7), 1).equals(a)).toBe(false);
    expect(computeSdmMac(k, uid, 1, Buffer.from("x")).equals(a)).toBe(false);
  });

  it("rejects invalid counters and UIDs", () => {
    expect(() => computeSdmMac(ZERO, hex(V1.uid), -1)).toThrowError(SunError);
    expect(() => computeSdmMac(ZERO, hex(V1.uid), 0x1000000)).toThrowError(SunError);
    expect(() => computeSdmMac(ZERO, hex(V1.uid), 1.5)).toThrowError(SunError);
    expect(() => computeSdmMac(ZERO, hex("04DE5F"), 1)).toThrowError(SunError);
  });

  it("truncates by taking odd-indexed bytes", () => {
    const full = Buffer.from([...Array(16).keys()]);
    expect([...truncateMac(full)]).toEqual([1, 3, 5, 7, 9, 11, 13, 15]);
  });

  it("derives a 16-byte session key", () => {
    expect(deriveSessionMacKey(ZERO, hex(V1.uid), V1.counter).length).toBe(16);
  });
});

describe("verifySun", () => {
  it("accepts AN12196 vector 1", () => {
    expect(verifySun({ piccData: V1.piccData, cmac: V1.cmac, metaKey: ZERO, fileKey: ZERO })).toEqual({
      ok: true,
      uid: V1.uid,
      counter: V1.counter,
    });
  });

  it("accepts lowercase cmac hex", () => {
    expect(
      verifySun({ piccData: V1.piccData, cmac: V1.cmac.toLowerCase(), metaKey: ZERO, fileKey: ZERO }).ok,
    ).toBe(true);
  });

  it("accepts AN12196 vector 2 only with the right macInput", () => {
    const base = { piccData: V2.piccData, cmac: V2.cmac, metaKey: ZERO, fileKey: ZERO };
    expect(verifySun({ ...base, macInput: V2.macInput })).toEqual({ ok: true, uid: V2.uid, counter: V2.counter });
    expect(verifySun(base)).toEqual({ ok: false, reason: "BAD_CMAC" });
  });

  it("accepts custom-key vector 3", () => {
    expect(verifySun({ ...V3 })).toEqual({ ok: true, uid: V3.uid, counter: V3.counter });
  });

  it("rejects sdm-backend's wrong-SDMMAC vector", () => {
    expect(
      verifySun({ piccData: V2.piccData, cmac: "3CC1E7F6C6C33B33", metaKey: ZERO, fileKey: ZERO, macInput: V2.macInput }),
    ).toEqual({ ok: false, reason: "BAD_CMAC" });
  });

  it("rejects every single-bit tamper of the cmac", () => {
    const good = hex(V1.cmac);
    for (let bit = 0; bit < 64; bit++) {
      const t = Buffer.from(good);
      t[bit >> 3]! ^= 1 << (bit & 7);
      expect(verifySun({ piccData: V1.piccData, cmac: t.toString("hex"), metaKey: ZERO, fileKey: ZERO })).toEqual({
        ok: false,
        reason: "BAD_CMAC",
      });
    }
  });

  it("rejects tampered picc_data", () => {
    const p = hex(V1.piccData);
    p[15]! ^= 0x01; // single AES block: flipping any bit garbles the whole plaintext
    const r = verifySun({ piccData: p.toString("hex"), cmac: V1.cmac, metaKey: ZERO, fileKey: ZERO });
    expect(r.ok).toBe(false);
  });

  it("rejects a wrong file key with BAD_CMAC", () => {
    expect(
      verifySun({ piccData: V1.piccData, cmac: V1.cmac, metaKey: ZERO, fileKey: hex("00000000000000000000000000000001") }),
    ).toEqual({ ok: false, reason: "BAD_CMAC" });
  });

  it("rejects a wrong meta key with MALFORMED or BAD_CMAC", () => {
    const r = verifySun({ piccData: V1.piccData, cmac: V1.cmac, metaKey: randomBytes(16), fileKey: ZERO });
    expect(r.ok).toBe(false);
  });

  it.each([
    { piccData: "nothex", cmac: V1.cmac },
    { piccData: V1.piccData, cmac: "94EED9EE653370" },
    { piccData: V1.piccData, cmac: "94EED9EE6533708G" },
    { piccData: V1.piccData, cmac: "" },
    { piccData: "", cmac: "" },
  ])("returns MALFORMED for %j", (p) => {
    expect(verifySun({ ...p, metaKey: ZERO, fileKey: ZERO })).toEqual({ ok: false, reason: "MALFORMED" });
  });

  it("round-trips synthetic tags with random keys", () => {
    for (let i = 0; i < 20; i++) {
      const metaKey = randomBytes(16);
      const fileKey = randomBytes(16);
      const uid = Buffer.concat([Buffer.from([0x04]), randomBytes(6)]);
      const counter = Math.floor(Math.random() * 0xffffff);
      const piccData = encryptPicc(metaKey, 0xc7, uid, counter);
      const cmac = computeSdmMac(fileKey, uid, counter).toString("hex").toUpperCase();
      expect(verifySun({ piccData, cmac, metaKey, fileKey })).toEqual({
        ok: true,
        uid: uid.toString("hex").toUpperCase(),
        counter,
      });
      // Swapping keys must fail.
      expect(verifySun({ piccData, cmac, metaKey: fileKey, fileKey: metaKey }).ok).toBe(false);
    }
  });
});

describe("checkCounter", () => {
  it("requires a strictly increasing counter", () => {
    expect(checkCounter(62, 61)).toBe(true);
    expect(checkCounter(1, 0)).toBe(true);
    expect(checkCounter(0, -1)).toBe(true); // first tap of a fresh tag (no previous counter)
    expect(checkCounter(61, 61)).toBe(false); // replay of the same URL
    expect(checkCounter(60, 61)).toBe(false); // older URL
  });

  it("rejects non-integer counters", () => {
    expect(checkCounter(Number.NaN, 0)).toBe(false);
    expect(checkCounter(1.5, 0)).toBe(false);
    expect(checkCounter(5, Number.NaN)).toBe(false);
  });
});

describe("SunError", () => {
  it("carries a code", () => {
    const e = new SunError("BAD_KEY");
    expect(e).toBeInstanceOf(Error);
    expect(e.code).toBe("BAD_KEY");
    expect(e.name).toBe("SunError");
  });
});
