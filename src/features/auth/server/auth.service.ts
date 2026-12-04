import "server-only";
import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { cache } from "react";
import { recordAudit } from "@/features/audit/server/audit.service";
import { hashPassword, needsRehash, verifyPassword } from "@/server/auth/password";
import { describeAccess, normalizePermissions, type Permission, type Role } from "@/server/auth/permissions";
import { clearSessionCookie, createSessionToken, hashSessionToken, readSessionToken, sessionExpiry, setSessionCookie } from "@/server/auth/session";
import { connectDb, ensureIndexes } from "@/server/db/mongodb";
import { ApiError } from "@/server/utils/api-error";
import { createRateLimiter } from "@/server/utils/rate-limit";
import { authFieldErrors, changePasswordSchema, loginSchema, type ChangePasswordField, type LoginField } from "../auth.schema";
import { SessionModel } from "./session.model";
import { UserModel } from "./user.model";

/**
 * Admin login, logout, "who is logged in", and changing your own password.
 * Database sessions: see src/server/auth/session.ts for the cookie side.
 *
 * Fails by throwing ApiError; the route's withErrorHandler turns that into the
 * standard error response. A database that is down becomes a 503 there too.
 */

/** The logged-in admin, as the rest of the app sees it. Never includes the password hash. */
export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  permissions: Permission[];
  /** Always true here: inactive users have no session user. Kept so `hasPermission()` can take this object. */
  active: true;
  mustChangePassword: boolean;
  /** This browser's session row, so a password change can keep it and log out the others. */
  sessionId: string;
};

export type LoginMeta = { ip: string; userAgent: string | null };

const WRONG_LOGIN = "Wrong email or password.";
const MINUTE = 60_000;

/** Any login attempts from one IP: 20 per 15 minutes. */
const loginsPerIp = createRateLimiter("admin-login-ip", { windowMs: 15 * MINUTE, max: 20 });
/** Failed logins for one email: 5 per 15 minutes. Cleared by a successful login. */
const failuresPerEmail = createRateLimiter("admin-login-email", { windowMs: 15 * MINUTE, max: 5 });
/** Wrong "current password" when changing it: 5 per 15 minutes per user. */
const passwordChangeFailures = createRateLimiter("admin-password-change", { windowMs: 15 * MINUTE, max: 5 });

/** Update a session's `lastSeenAt` at most this often, to keep writes rare. */
const TOUCH_EVERY_MS = 5 * MINUTE;

async function ready(): Promise<void> {
  await connectDb();
  await Promise.all([ensureIndexes(UserModel), ensureIndexes(SessionModel)]);
}

/**
 * A real hash of a random password, made once. When the email is unknown we still
 * check the password against this, so the reply takes the same time whether or
 * not the account exists.
 */
let dummyHash: Promise<string> | undefined;
const getDummyHash = () => (dummyHash ??= hashPassword(randomBytes(18).toString("base64url")));

const minutes = (seconds: number) => Math.max(1, Math.ceil(seconds / 60));

/**
 * Logs in with email and password: checks the form, limits attempts, checks the
 * password, saves a session and sets the cookie. Route Handlers / Server Functions only.
 *
 * Wrong email, wrong password and a deactivated account all get the same reply,
 * so nobody can find out which emails exist.
 */
export async function login(raw: unknown, meta: LoginMeta): Promise<{ user: SessionUser }> {
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(authFieldErrors<LoginField>(parsed.error));
  const { email, password } = parsed.data;

  const byIp = loginsPerIp.take(meta.ip);
  if (!byIp.allowed) throw ApiError.rateLimited(byIp.retryAfterSec, `Too many login attempts. Try again in ${minutes(byIp.retryAfterSec)} minutes.`);
  const byEmail = failuresPerEmail.peek(email);
  if (!byEmail.allowed) throw ApiError.rateLimited(byEmail.retryAfterSec, `Too many failed logins. Try again in ${minutes(byEmail.retryAfterSec)} minutes.`);

  await ready();

  const user = await UserModel.findOne({ email }).select("+passwordHash").lean();
  const passwordOk = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !passwordOk || !user.active) {
    failuresPerEmail.take(email);
    throw ApiError.unauthorized(WRONG_LOGIN);
  }
  failuresPerEmail.reset(email);

  const now = new Date();
  const { token, tokenHash } = createSessionToken();
  const expiresAt = sessionExpiry(now);
  const session = await SessionModel.create({
    tokenHash,
    userId: user._id,
    expiresAt,
    lastSeenAt: now,
    ip: meta.ip.slice(0, 64),
    ...(meta.userAgent ? { userAgent: meta.userAgent.slice(0, 300) } : {}),
  });

  // Save a stronger hash if the cost settings were raised since this password was set.
  const rehash = needsRehash(user.passwordHash) ? { passwordHash: await hashPassword(password) } : {};
  await UserModel.updateOne({ _id: user._id }, { $set: { lastLoginAt: now, ...rehash } });

  // Logging in again from the same browser: end its previous session instead of leaving it to expire.
  const previous = await readSessionToken();
  if (previous) await SessionModel.deleteOne({ tokenHash: hashSessionToken(previous) });

  await setSessionCookie(token, expiresAt);

  return { user: toSessionUser(user, String(session._id)) };
}

/**
 * Logs this browser out: deletes its session row and clears the cookie. Never
 * fails: if the database is down the cookie is still cleared, and the row ends
 * on its own at `expiresAt`. Route Handlers / Server Functions only.
 */
export async function logout(): Promise<void> {
  const token = await readSessionToken();
  if (token) {
    try {
      await ready();
      await SessionModel.deleteOne({ tokenHash: hashSessionToken(token) });
    } catch (error) {
      console.error("[auth] Could not delete the session row on logout:", error);
    }
  }
  await clearSessionCookie();
}

/**
 * The logged-in admin for this request, or null. Checks the database every time,
 * so logout, deactivation and permission changes apply at once.
 *
 * React `cache()` only stops repeat lookups within one page render. It is not the
 * "use cache: private" directive, which could keep a logged-out user in the
 * browser's router cache for minutes.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = await readSessionToken();
  if (!token) return null;

  // Partial Prefetching renders pages ahead of time with the visitor's cookies, but
  // "now" (the expiry check below) and live database reads must not be fixed at that
  // moment. connection() makes everything after this line run at request time only.
  await connection();
  await ready();
  const session = await SessionModel.findOne({ tokenHash: hashSessionToken(token), expiresAt: { $gt: new Date() } }).lean();
  if (!session) return null;

  const user = await UserModel.findById(session.userId).lean();
  if (!user || !user.active) return null;

  return toSessionUser(user, String(session._id));
});

/**
 * Notes that the session was just used (`lastSeenAt`), at most once every 5 minutes.
 * Called by the API guards, never while rendering a page. Never fails.
 */
export async function touchSession(sessionId: string): Promise<void> {
  const now = Date.now();
  try {
    await SessionModel.updateOne({ _id: sessionId, lastSeenAt: { $lt: new Date(now - TOUCH_EVERY_MS) } }, { $set: { lastSeenAt: new Date(now) } });
  } catch (error) {
    console.error("[auth] Could not update lastSeenAt:", error);
  }
}

/**
 * Changes the logged-in user's own password. Needs the current password. Clears
 * "must change password", and logs out every other browser of this user (this one
 * stays logged in).
 */
export async function changeOwnPassword(user: SessionUser, raw: unknown): Promise<{ otherSessionsEnded: number }> {
  const parsed = changePasswordSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(authFieldErrors<ChangePasswordField>(parsed.error));
  const { currentPassword, newPassword } = parsed.data;

  const limit = passwordChangeFailures.peek(user.id);
  if (!limit.allowed) throw ApiError.rateLimited(limit.retryAfterSec, `Too many wrong passwords. Try again in ${minutes(limit.retryAfterSec)} minutes.`);

  await ready();
  const stored = await UserModel.findById(user.id).select("+passwordHash").lean();
  if (!stored || !stored.active) throw ApiError.unauthorized();

  if (!(await verifyPassword(currentPassword, stored.passwordHash))) {
    passwordChangeFailures.take(user.id);
    throw ApiError.validation({ currentPassword: "Your current password is wrong." });
  }
  passwordChangeFailures.reset(user.id);

  await UserModel.updateOne(
    { _id: user.id },
    { $set: { passwordHash: await hashPassword(newPassword), passwordChangedAt: new Date(), mustChangePassword: false } },
  );
  const ended = await SessionModel.deleteMany({ userId: user.id, _id: { $ne: user.sessionId } });
  await recordAudit(user, { action: "account.password_change", target: { type: "staff", id: user.id, label: user.name } });
  return { otherSessionsEnded: ended.deletedCount };
}

/** The logged-in user's own details, for the account page. */
export type AccountDetails = {
  name: string;
  email: string;
  roleLabel: string;
  /** One line per section they can open. Empty for staff with no access yet. */
  access: { section: string; access: string }[];
  isAdmin: boolean;
  mustChangePassword: boolean;
  lastLoginAt: Date | null;
  passwordChangedAt: Date | null;
  createdAt: Date | null;
};

/** Details for the account page. Only ever the user's own record. */
export async function getAccountDetails(user: SessionUser): Promise<AccountDetails> {
  await ready();
  const stored = await UserModel.findById(user.id).select("lastLoginAt passwordChangedAt createdAt").lean();
  return {
    name: user.name,
    email: user.email,
    roleLabel: user.role === "admin" ? "Admin" : "Staff",
    access: describeAccess(user),
    isAdmin: user.role === "admin",
    mustChangePassword: user.mustChangePassword,
    lastLoginAt: stored?.lastLoginAt ?? null,
    passwordChangedAt: stored?.passwordChangedAt ?? null,
    createdAt: stored?.createdAt ?? null,
  };
}

type StoredUser = {
  _id: unknown;
  email: string;
  name: string;
  role: Role;
  permissions: string[];
  mustChangePassword: boolean;
};

function toSessionUser(user: StoredUser, sessionId: string): SessionUser {
  return {
    id: String(user._id),
    email: user.email,
    name: user.name,
    role: user.role,
    permissions: normalizePermissions(user.permissions),
    active: true,
    mustChangePassword: user.mustChangePassword,
    sessionId,
  };
}
