import "server-only";
import { isValidObjectId } from "mongoose";
import { diffFields, recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { SessionModel } from "@/features/auth/server/session.model";
import { UserModel } from "@/features/auth/server/user.model";
import { generateTemporaryPassword, hashPassword } from "@/server/auth/password";
import { isPermission, normalizePermissions, type Role } from "@/server/auth/permissions";
import { connectDb, ensureIndexes } from "@/server/db/mongodb";
import { ApiError } from "@/server/utils/api-error";
import { isDuplicateKeyError } from "@/server/utils/with-error-handler";
import { createStaffSchema, staffFieldErrors, updateStaffSchema } from "../staff.schema";
import type { StaffMember, TemporaryPasswordReply } from "../staff.types";

/**
 * Staff management: list, add, edit, deactivate, reset password. Admins only.
 *
 * Every function takes the logged-in admin (`actor`) and checks the role itself,
 * so a route that forgets its guard still can't use it.
 *
 * Safety rules:
 *  - You can't change your own role, deactivate yourself or reset your own
 *    password here (use the account page for your password).
 *  - The last active admin can't be demoted or deactivated, so the admin can
 *    never be locked out. (Two admins demoting each other at the same instant
 *    could still both succeed; rare enough to accept for now.)
 *  - Deactivating someone or resetting their password logs them out at once.
 *  - Admins can do everything, so their saved permission list is kept empty.
 */

async function ready(): Promise<void> {
  await connectDb();
  await Promise.all([ensureIndexes(UserModel), ensureIndexes(SessionModel)]);
}

function assertAdmin(actor: SessionUser): void {
  if (actor.role !== "admin") throw ApiError.forbidden();
}

/** Every admin user, active first, then by name. */
export async function listStaff(actor: SessionUser): Promise<StaffMember[]> {
  assertAdmin(actor);
  await ready();
  const users = await UserModel.find().sort({ active: -1, name: 1 }).lean();
  return users.map((u) => toStaffMember(u, actor));
}

/** One staff member, or 404. */
export async function getStaff(actor: SessionUser, id: string): Promise<StaffMember> {
  assertAdmin(actor);
  await ready();
  return toStaffMember(await findOr404(id), actor);
}

/**
 * Adds a staff member (or another admin) with a generated temporary password.
 * They must change it at first login. The password is returned once, for the
 * admin to pass on; only its hash is saved.
 */
export async function createStaff(actor: SessionUser, raw: unknown): Promise<TemporaryPasswordReply> {
  assertAdmin(actor);
  const parsed = createStaffSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(staffFieldErrors(parsed.error));
  const input = parsed.data;

  const permissions = checkedPermissions(input.role, input.permissions);
  const temporaryPassword = generateTemporaryPassword();

  await ready();
  try {
    const user = await UserModel.create({
      name: input.name,
      email: input.email,
      role: input.role,
      permissions,
      active: true,
      mustChangePassword: true,
      passwordHash: await hashPassword(temporaryPassword),
    });
    await recordAudit(actor, {
      action: "staff.create",
      target: { type: "staff", id: String(user._id), label: user.name },
      changes: diffFields({}, { role: user.role, permissions: user.permissions }, ["role", "permissions"]),
    });
    return { staff: toStaffMember(user.toObject(), actor), temporaryPassword };
  } catch (error) {
    if (isDuplicateKeyError(error) && error.keyValue?.email !== undefined) {
      throw new ApiError(409, "CONFLICT", "Someone already uses this email.", { email: "Someone already uses this email." });
    }
    throw error;
  }
}

/** Changes name, role, permissions and/or active. Applies the safety rules above. */
export async function updateStaff(actor: SessionUser, id: string, raw: unknown): Promise<StaffMember> {
  assertAdmin(actor);
  const parsed = updateStaffSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(staffFieldErrors(parsed.error));
  const input = parsed.data;

  await ready();
  const target = await findOr404(id);
  const isSelf = String(target._id) === actor.id;

  const nextRole: Role = input.role ?? target.role;
  const nextActive = input.active ?? target.active;

  if (isSelf && nextRole !== target.role) throw ApiError.forbidden("You can't change your own role. Ask another admin.");
  if (isSelf && !nextActive) throw ApiError.forbidden("You can't deactivate yourself. Ask another admin.");

  // Losing an active admin (demoted or deactivated): there must be another one left.
  const losesAdmin = target.role === "admin" && target.active && (nextRole !== "admin" || !nextActive);
  if (losesAdmin) {
    const otherAdmins = await UserModel.countDocuments({ _id: { $ne: target._id }, role: "admin", active: true });
    if (otherAdmins === 0) throw ApiError.conflict("This is the only active admin. Make someone else an admin first.");
  }

  const set: Record<string, unknown> = {};
  if (input.name !== undefined) set.name = input.name;
  if (input.role !== undefined) set.role = input.role;
  if (input.active !== undefined) set.active = input.active;
  // Permissions: given → checked and saved; becoming admin → cleared; otherwise unchanged.
  if (input.permissions !== undefined || nextRole === "admin") {
    set.permissions = checkedPermissions(nextRole, input.permissions ?? target.permissions);
  }

  const updated = await UserModel.findByIdAndUpdate(target._id, { $set: set }, { returnDocument: "after", runValidators: true }).lean();
  if (!updated) throw ApiError.notFound("This staff member no longer exists.");

  // Deactivated: log them out everywhere now.
  if (target.active && !updated.active) await SessionModel.deleteMany({ userId: target._id });

  const changes = diffFields(target as Record<string, unknown>, updated as Record<string, unknown>, ["name", "role", "permissions", "active"]);
  if (changes.length) await recordAudit(actor, { action: "staff.update", target: { type: "staff", id: String(target._id), label: updated.name }, changes });

  return toStaffMember(updated, actor);
}

/**
 * Sets a new generated temporary password, forces a change at next login, and
 * logs the person out everywhere. Returned once, for the admin to pass on.
 */
export async function resetStaffPassword(actor: SessionUser, id: string): Promise<TemporaryPasswordReply> {
  assertAdmin(actor);
  await ready();
  const target = await findOr404(id);
  if (String(target._id) === actor.id) throw ApiError.forbidden("Change your own password on your account page.");

  const temporaryPassword = generateTemporaryPassword();
  const updated = await UserModel.findByIdAndUpdate(
    target._id,
    { $set: { passwordHash: await hashPassword(temporaryPassword), mustChangePassword: true } },
    { returnDocument: "after" },
  ).lean();
  if (!updated) throw ApiError.notFound("This staff member no longer exists.");
  await SessionModel.deleteMany({ userId: target._id });
  await recordAudit(actor, { action: "staff.password_reset", target: { type: "staff", id: String(target._id), label: updated.name } });

  return { staff: toStaffMember(updated, actor), temporaryPassword };
}

// ─── helpers ─────────────────────────────────────────────────────────────────

async function findOr404(id: string) {
  if (!isValidObjectId(id)) throw ApiError.notFound("No staff member with this id.");
  const user = await UserModel.findById(id).lean();
  if (!user) throw ApiError.notFound("No staff member with this id.");
  return user;
}

/** Admins: always none. Staff: every value must be a real permission (else 422), saved cleaned. */
function checkedPermissions(role: Role, values: readonly string[]): string[] {
  if (role === "admin") return [];
  const unknown = values.filter((v) => !isPermission(v));
  if (unknown.length) throw ApiError.validation({ permissions: `Unknown permission: ${unknown.join(", ")}.` });
  return normalizePermissions(values);
}

type StoredUser = {
  _id: unknown;
  name: string;
  email: string;
  role: Role;
  permissions: string[];
  active: boolean;
  mustChangePassword: boolean;
  lastLoginAt?: Date | null;
  createdAt?: Date | null;
};

function toStaffMember(u: StoredUser, actor: SessionUser): StaffMember {
  const id = String(u._id);
  return {
    id,
    name: u.name,
    email: u.email,
    role: u.role,
    permissions: u.role === "admin" ? [] : normalizePermissions(u.permissions),
    active: u.active,
    mustChangePassword: u.mustChangePassword,
    lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
    createdAt: u.createdAt ? u.createdAt.toISOString() : null,
    isYou: id === actor.id,
  };
}
