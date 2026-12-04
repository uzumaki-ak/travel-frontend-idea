import "server-only";
import { randomBytes, randomInt, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Admin password hashing with Node's built-in scrypt (no package).
 *
 * Stored format: `scrypt$<N>$<r>$<p>$<salt>$<hash>` (salt and hash in base64url).
 * The cost settings travel with each hash, so they can be raised later: old hashes
 * still verify, and `needsRehash()` says when to save a fresh one after a login.
 *
 * Cost: N = 2^15, r = 8, p = 1 uses about 32 MB and roughly 50–100 ms per check.
 * That slows down password guessing without straining a small VPS.
 */

/**
 * Longest password we will hash or check. scrypt copes with long input, but a limit
 * stops huge requests wasting CPU. The password rules people see (12 to 128
 * characters) live in features/auth/auth.schema.ts, which the browser also uses.
 */
export const MAX_PASSWORD_LENGTH = 128;

const COST = { N: 2 ** 15, r: 8, p: 1 } as const;
const SALT_BYTES = 16;
const KEY_BYTES = 64;
/** Room for the largest cost we accept below (128 · N · r bytes), with headroom. */
const MAX_MEMORY = 256 * 1024 * 1024;
/** Refuse stored hashes that would take too long (a damaged or planted record). */
const MAX_N = 2 ** 20;

/** Hashes a password for saving. Each call uses a new random salt. */
export async function hashPassword(password: string): Promise<string> {
  if (password.length > MAX_PASSWORD_LENGTH) throw new Error(`Password longer than ${MAX_PASSWORD_LENGTH} characters.`);
  const salt = randomBytes(SALT_BYTES);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

/**
 * True when `password` matches `stored`. Never throws: a damaged or unknown hash
 * is simply "no match". Compares in constant time.
 */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parsed = parse(stored);
  if (!parsed) return false;
  if (password.length > MAX_PASSWORD_LENGTH) return false;
  try {
    const key = await derive(password, parsed.salt, parsed.cost);
    return key.length === parsed.key.length && timingSafeEqual(key, parsed.key);
  } catch {
    return false;
  }
}

/** True when `stored` was made with older (or different) settings and should be re-hashed after a successful login. */
export function needsRehash(stored: string): boolean {
  const parsed = parse(stored);
  return !parsed || parsed.cost.N !== COST.N || parsed.cost.r !== COST.r || parsed.cost.p !== COST.p || parsed.key.length !== KEY_BYTES;
}

type Parsed = { cost: { N: number; r: number; p: number }; salt: Buffer; key: Buffer };

function parse(stored: string): Parsed | null {
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  const isPowerOfTwo = Number.isInteger(N) && N > 1 && (N & (N - 1)) === 0;
  if (!isPowerOfTwo || N > MAX_N || !Number.isInteger(r) || r < 1 || r > 32 || !Number.isInteger(p) || p < 1 || p > 16) return null;
  const salt = Buffer.from(parts[4], "base64url");
  const key = Buffer.from(parts[5], "base64url");
  if (salt.length < 16 || key.length < 32) return null;
  return { cost: { N, r, p }, salt, key };
}

function derive(password: string, salt: Buffer, cost: { N: number; r: number; p: number }): Promise<Buffer> {
  // NFKC so the same password typed on different keyboards/devices gives the same bytes.
  const input = password.normalize("NFKC");
  const options: ScryptOptions = { N: cost.N, r: cost.r, p: cost.p, maxmem: MAX_MEMORY };
  return new Promise((resolve, reject) => {
    scrypt(input, salt, KEY_BYTES, options, (err, key) => (err ? reject(err) : resolve(key)));
  });
}

/** No look-alikes (0/O, 1/l/I), so it can be read out or typed from a message without mistakes. */
const TEMP_ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/**
 * A temporary password for a new or reset staff account, e.g. "Kx7m-Qp3v-Hn9t-Bw2c".
 * 16 random characters (about 92 bits), in groups of 4. The user must replace it
 * at first login (mustChangePassword), so it only has to survive being shared once.
 */
export function generateTemporaryPassword(): string {
  const groups = Array.from({ length: 4 }, () => Array.from({ length: 4 }, () => TEMP_ALPHABET[randomInt(TEMP_ALPHABET.length)]).join(""));
  return groups.join("-");
}
