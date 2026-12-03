import "server-only";
import { createDecipheriv, timingSafeEqual } from "node:crypto";
import { aesCmac } from "./cmac";

/**
 * Verification of NXP NTAG 424 DNA "SUN" (Secure Unique NFC) messages,
 * AES-128 mode, with encrypted PICCData and SDMMAC (NXP AN12196, §3.3/§3.4).
 *
 * URL produced by the tag:
 *   https://buffetapp.es/n/{slug}?picc_data=<32 hex>&cmac=<16 hex>
 *
 * - picc_data = AES-128-CBC(SDMMetaReadKey, IV=0, PICCDataTag || UID(7) || SDMReadCtr(3, LE) || pad)
 * - KSesSDMFileReadMAC = CMAC(SDMFileReadKey, SV2)
 *     SV2 = 3C C3 00 01 00 80 || UID(7) || SDMReadCtr(3, LE)   (exactly 16 bytes)
 * - SDMMAC = MACt(KSesSDMFileReadMAC, DynamicFileData[SDMMACInputOffset .. SDMMACOffset-1])
 *     MACt = odd-indexed bytes (1,3,...,15) of the 16-byte CMAC.
 *   When SDMMACInputOffset == SDMMACOffset the MAC input is empty.
 */

export type SunErrorCode =
  | "BAD_PICC_HEX"
  | "BAD_PICC_TAG"
  | "BAD_UID_LENGTH"
  | "BAD_CMAC_HEX"
  | "BAD_KEY"
  | "BAD_COUNTER";

export class SunError extends Error {
  readonly code: SunErrorCode;
  constructor(code: SunErrorCode, message?: string) {
    super(message ?? code);
    this.name = "SunError";
    this.code = code;
  }
}

/** PICCDataTag bits (AN12196 / NT4H2421Gx datasheet). */
const PICC_UID_MIRROR = 0x80;
const PICC_CTR_MIRROR = 0x40;
const PICC_UID_LEN_MASK = 0x0f;
/** Only supported configuration: UID + counter mirrored, 7-byte UID → 0xC7. */
export const EXPECTED_PICC_TAG = PICC_UID_MIRROR | PICC_CTR_MIRROR | 0x07;

const SV2_PREFIX = Buffer.from([0x3c, 0xc3, 0x00, 0x01, 0x00, 0x80]);
const MAX_COUNTER = 0xffffff;

const HEX_RE = /^[0-9a-fA-F]*$/;

function assertKey(key: Buffer, name: string) {
  if (!Buffer.isBuffer(key) || key.length !== 16) {
    throw new SunError("BAD_KEY", `${name} must be a 16-byte Buffer`);
  }
}

function parseHex(hex: string, bytes: number, code: SunErrorCode): Buffer {
  if (typeof hex !== "string" || hex.length !== bytes * 2 || !HEX_RE.test(hex)) {
    throw new SunError(code, `expected ${bytes * 2} hex characters`);
  }
  return Buffer.from(hex, "hex");
}

/**
 * Decrypts the 16-byte encrypted PICCData with the SDM Meta Read key.
 * Throws SunError on malformed input or an unexpected PICCDataTag
 * (which is also what a wrong key usually produces).
 */
export function decryptPiccData(
  piccDataHex: string,
  metaKey: Buffer,
): { uid: string; counter: number; tag: number } {
  assertKey(metaKey, "metaKey");
  const enc = parseHex(piccDataHex, 16, "BAD_PICC_HEX");

  const decipher = createDecipheriv("aes-128-cbc", metaKey, Buffer.alloc(16));
  decipher.setAutoPadding(false);
  const plain = Buffer.concat([decipher.update(enc), decipher.final()]);

  const tag = plain[0]!;
  if ((tag & PICC_UID_MIRROR) === 0 || (tag & PICC_CTR_MIRROR) === 0) {
    throw new SunError("BAD_PICC_TAG", `unexpected PICCDataTag 0x${tag.toString(16)}`);
  }
  const uidLen = tag & PICC_UID_LEN_MASK;
  if (uidLen !== 7) {
    throw new SunError("BAD_UID_LENGTH", `unsupported UID length ${uidLen}`);
  }
  if (tag !== EXPECTED_PICC_TAG) {
    // Reserved bits (0x30) set: not a valid PICCDataTag.
    throw new SunError("BAD_PICC_TAG", `unexpected PICCDataTag 0x${tag.toString(16)}`);
  }

  const uid = plain.subarray(1, 8);
  const counter = plain.readUIntLE(8, 3);
  return { uid: uid.toString("hex").toUpperCase(), counter, tag };
}

/** KSesSDMFileReadMAC = CMAC(SDMFileReadKey, SV2). */
export function deriveSessionMacKey(fileKey: Buffer, uid: Buffer, counter: number): Buffer {
  assertKey(fileKey, "fileKey");
  if (uid.length !== 7) throw new SunError("BAD_UID_LENGTH", "UID must be 7 bytes");
  if (!Number.isInteger(counter) || counter < 0 || counter > MAX_COUNTER) {
    throw new SunError("BAD_COUNTER", "counter must be a 24-bit unsigned integer");
  }
  const ctr = Buffer.alloc(3);
  ctr.writeUIntLE(counter, 0, 3);
  const sv2 = Buffer.concat([SV2_PREFIX, uid, ctr]); // 6 + 7 + 3 = 16 bytes, no padding
  return aesCmac(fileKey, sv2);
}

/** MACt truncation: bytes at odd indices 1,3,...,15 of the 16-byte CMAC. */
export function truncateMac(full: Buffer): Buffer {
  const out = Buffer.alloc(8);
  for (let i = 0; i < 8; i++) out[i] = full[2 * i + 1]!;
  return out;
}

/** SDMMAC (8 bytes) for the given UID / counter and MAC input (empty by default). */
export function computeSdmMac(
  fileKey: Buffer,
  uid: Buffer,
  counter: number,
  macInput: Buffer = Buffer.alloc(0),
): Buffer {
  const sessionKey = deriveSessionMacKey(fileKey, uid, counter);
  return truncateMac(aesCmac(sessionKey, macInput));
}

export type VerifySunResult =
  | { ok: true; uid: string; counter: number }
  | { ok: false; reason: "MALFORMED" | "BAD_CMAC" };

/**
 * Full SUN verification. `macInput` is the ASCII text of the URL that lies
 * between SDMMACInputOffset and SDMMACOffset (omit / empty when both are equal,
 * which is BuffetApp's recommended configuration).
 *
 * Does NOT check the counter against the last seen value: callers must do it
 * with `checkCounter` against the value stored for the tag.
 */
export function verifySun(params: {
  piccData: string;
  cmac: string;
  metaKey: Buffer;
  fileKey: Buffer;
  macInput?: string;
}): VerifySunResult {
  let uid: string;
  let counter: number;
  let received: Buffer;
  try {
    received = parseHex(params.cmac, 8, "BAD_CMAC_HEX");
    ({ uid, counter } = decryptPiccData(params.piccData, params.metaKey));
  } catch (e) {
    if (e instanceof SunError) return { ok: false, reason: "MALFORMED" };
    throw e;
  }

  const expected = computeSdmMac(
    params.fileKey,
    Buffer.from(uid, "hex"),
    counter,
    Buffer.from(params.macInput ?? "", "ascii"),
  );
  if (!timingSafeEqual(expected, received)) return { ok: false, reason: "BAD_CMAC" };
  return { ok: true, uid, counter };
}

/** Anti-replay: the SDMReadCtr must strictly increase on every accepted tap. */
export function checkCounter(counter: number, lastCounter: number): boolean {
  return Number.isInteger(counter) && Number.isFinite(lastCounter) && counter > lastCounter;
}
