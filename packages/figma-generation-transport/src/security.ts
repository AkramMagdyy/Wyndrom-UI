import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const PAIRING_CODE_LENGTH = 8;

const normalizeCode = (value: string): string =>
  value.trim().replace(/[^A-Z0-9]/gi, "").toUpperCase();

export const createPairingCode = (): string => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = randomBytes(PAIRING_CODE_LENGTH);
  let code = "";

  for (let index = 0; index < PAIRING_CODE_LENGTH; index += 1) {
    code += alphabet[(bytes.at(index) ?? 0) % alphabet.length];
  }

  return code;
};

export const hashPairingCode = (value: string): string =>
  createHash("sha256").update(normalizeCode(value)).digest("hex");

export const pairingCodesMatch = (
  expectedHash: string,
  candidateCode: string
): boolean => {
  const expected = Buffer.from(expectedHash, "hex");
  const received = Buffer.from(hashPairingCode(candidateCode), "hex");

  return expected.length === received.length &&
    timingSafeEqual(expected, received);
};

export const createPluginSessionId = (): string => randomBytes(12).toString("hex");
export const createManifestDigest = (value: string): string =>
  createHash("sha256").update(value).digest("hex");
