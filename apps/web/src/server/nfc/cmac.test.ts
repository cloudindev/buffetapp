import { describe, expect, it } from "vitest";
import { aesCmac, generateSubkeys } from "./cmac";

// RFC 4493 §4 test vectors (AES-128).
const K = Buffer.from("2b7e151628aed2a6abf7158809cf4f3c", "hex");
const M64 = Buffer.from(
  "6bc1bee22e409f96e93d7e117393172a" +
    "ae2d8a571e03ac9c9eb76fac45af8e51" +
    "30c81c46a35ce411e5fbc1191a0a52ef" +
    "f69f2445df4f9b17ad2b417be66c3710",
  "hex",
);

describe("aesCmac (RFC 4493)", () => {
  it("generates subkeys K1/K2", () => {
    const { k1, k2 } = generateSubkeys(K);
    expect(k1.toString("hex")).toBe("fbeed618357133667c85e08f7236a8de");
    expect(k2.toString("hex")).toBe("f7ddac306ae266ccf90bc11ee46d513b");
  });

  it.each([
    [0, "bb1d6929e95937287fa37d129b756746"],
    [16, "070a16b46b4d4144f79bdd9dd04a287c"],
    [40, "dfa66747de9ae63030ca32611497c827"],
    [64, "51f0bebf7e3b9d92fc49741779363cfe"],
  ])("Example with len=%i", (len, mac) => {
    expect(aesCmac(K, M64.subarray(0, len)).toString("hex")).toBe(mac);
  });

  it("does not mutate the input", () => {
    const msg = Buffer.from(M64.subarray(0, 40));
    const copy = Buffer.from(msg);
    aesCmac(K, msg);
    expect(msg.equals(copy)).toBe(true);
  });

  it("rejects non AES-128 keys", () => {
    expect(() => aesCmac(Buffer.alloc(32), Buffer.alloc(0))).toThrow();
  });
});
