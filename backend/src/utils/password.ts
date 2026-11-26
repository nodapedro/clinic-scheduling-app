import {
  argon2id,
  hash,
  verify,
  needsRehash,
} from "argon2";

const PASSWORD_HASH_OPTIONS = {
  type: argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  hashLength: 32,
} as const;

export async function hashPassword(
  password: string,
): Promise<string> {
  return hash(password, PASSWORD_HASH_OPTIONS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  return verify(passwordHash, password);
}

export function passwordNeedsRehash(
  passwordHash: string,
): boolean {
  return needsRehash(
    passwordHash,
    PASSWORD_HASH_OPTIONS,
  );
}