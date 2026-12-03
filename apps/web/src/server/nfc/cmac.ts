import "server-only";
import { createCipheriv } from "node:crypto";

/**
 * AES-128-CMAC as specified in RFC 4493 (a.k.a. NIST SP 800-38B with AES-128).
 * Implemented on top of node:crypto AES-128-ECB (single-block encryptions).
 */

const BLOCK = 16;
const RB = 0x87;

function aesEncryptBlock(key: Buffer, block: Buffer): Buffer {
  const cipher = createCipheriv("aes-128-ecb", key, null);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(block), cipher.final()]);
}

/** Left-shift a 16-byte buffer by one bit (returns a new buffer). */
function shiftLeft1(input: Buffer): Buffer {
  const out = Buffer.alloc(input.length);
  let carry = 0;
  for (let i = input.length - 1; i >= 0; i--) {
    const b = input[i]!;
    out[i] = ((b << 1) & 0xff) | carry;
    carry = (b & 0x80) >>> 7;
  }
  return out;
}

/** RFC 4493 §2.3 Generate_Subkey. */
export function generateSubkeys(key: Buffer): { k1: Buffer; k2: Buffer } {
  const l = aesEncryptBlock(key, Buffer.alloc(BLOCK));
  const k1 = shiftLeft1(l);
  if (l[0]! & 0x80) k1[BLOCK - 1] = k1[BLOCK - 1]! ^ RB;
  const k2 = shiftLeft1(k1);
  if (k1[0]! & 0x80) k2[BLOCK - 1] = k2[BLOCK - 1]! ^ RB;
  return { k1, k2 };
}

function xor(a: Buffer, b: Buffer): Buffer {
  const out = Buffer.alloc(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i]! ^ b[i]!;
  return out;
}

/** RFC 4493 §2.4 AES-CMAC. Returns the full 16-byte MAC. */
export function aesCmac(key: Buffer, message: Buffer): Buffer {
  if (key.length !== 16) throw new Error("aesCmac: key must be 16 bytes (AES-128)");
  const { k1, k2 } = generateSubkeys(key);

  const n = message.length === 0 ? 1 : Math.ceil(message.length / BLOCK);
  const lastComplete = message.length > 0 && message.length % BLOCK === 0;

  let last: Buffer;
  const lastStart = (n - 1) * BLOCK;
  if (lastComplete) {
    last = xor(message.subarray(lastStart, lastStart + BLOCK), k1);
  } else {
    const padded = Buffer.alloc(BLOCK);
    const rem = message.subarray(lastStart);
    rem.copy(padded);
    padded[rem.length] = 0x80;
    last = xor(padded, k2);
  }

  // CBC-MAC over all blocks (zero IV), with the modified last block.
  const cipher = createCipheriv("aes-128-cbc", key, Buffer.alloc(BLOCK));
  cipher.setAutoPadding(false);
  const body = Buffer.concat([message.subarray(0, lastStart), last]);
  const out = Buffer.concat([cipher.update(body), cipher.final()]);
  return out.subarray(out.length - BLOCK);
}
