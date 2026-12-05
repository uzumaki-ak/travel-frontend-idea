import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { isPermission, ROLES } from "@/server/auth/permissions";

/**
 * Admin users (collection: `admin_users`): the owner and staff who log in to <ADMIN_BASE>/.
 * Not customers: those will get their own collection.
 *
 * Forms are checked first by zod (features/auth and features/staff schemas). The
 * rules here are the last check before saving.
 *
 * `passwordHash` is never returned by queries unless asked for with
 * `.select("+passwordHash")`, so it can't leak into a page or an API reply by accident.
 */
const userDbSchema = new Schema(
  {
    /** Login name. Saved in lower case, so "Asha@X.com" and "asha@x.com" are the same user. */
    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Must be an email address."],
    },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    /** From src/server/auth/password.ts: `scrypt$N$r$p$salt$hash`. */
    passwordHash: { type: String, required: true, select: false, match: [/^scrypt\$/, "Must be a scrypt hash."] },
    role: { type: String, enum: ROLES, required: true, default: "staff" },
    /**
     * What a `staff` user may do, e.g. ["enquiries:view", "enquiries:edit"].
     * Ignored for `admin`, who may do everything. Save through `normalizePermissions()`.
     */
    permissions: {
      type: [String],
      default: [],
      validate: {
        validator: (values: string[]) => values.every(isPermission) && new Set(values).size === values.length,
        message: "Unknown or repeated permission.",
      },
    },
    /** false = can't log in; their sessions are deleted when this is switched off. */
    active: { type: Boolean, required: true, default: true },
    /**
     * true = must choose a new password before using the admin. Set when staff are
     * created or reset with a temporary password; cleared when they change it.
     */
    mustChangePassword: { type: Boolean, required: true, default: true },
    lastLoginAt: { type: Date },
    passwordChangedAt: { type: Date },
  },
  { timestamps: true, collection: "admin_users" },
);

// Staff list and the "last active admin" safety rule: count by role and active.
userDbSchema.index({ role: 1, active: 1 });

export type UserRecord = InferSchemaType<typeof userDbSchema>;

// `next dev` reloads this file after each edit, and Mongoose refuses to create the
// same model twice, so reuse it. Restart `npm run dev` after changing the schema.
export const UserModel: Model<UserRecord> =
  (mongoose.models.AdminUser as Model<UserRecord> | undefined) ?? mongoose.model<UserRecord>("AdminUser", userDbSchema);
