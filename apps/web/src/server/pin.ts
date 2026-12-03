// Not "server-only" (used by seed); never import from client code.
import { hash, verify } from "@node-rs/argon2";
import { createHash } from "node:crypto";

export const pinLookup = (restaurantId: string, pin: string) => createHash("sha256").update(`${restaurantId}:${pin}`).digest("hex");
export const hashPin = (pin: string) => hash(pin, { memoryCost: 19456, timeCost: 2, parallelism: 1 });
export const verifyPin = (pinHash: string, pin: string) => verify(pinHash, pin);
export const isValidStaffPin = (pin: string) => /^\d{4,6}$/.test(pin);
