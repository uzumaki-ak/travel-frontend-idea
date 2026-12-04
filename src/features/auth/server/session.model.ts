import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * Admin login sessions (collection: `admin_sessions`). One row per logged-in browser.
 *
 * The browser's cookie holds a random token; this row holds only its SHA-256 hash
 * (see src/server/auth/session.ts). Deleting a row logs that browser out at once:
 * used for logout, deactivating a user, and changing a password.
 */
const sessionDbSchema = new Schema(
  {
    /** SHA-256 of the cookie token, 64 hex characters. */
    tokenHash: { type: String, required: true, unique: true, immutable: true, match: [/^[a-f0-9]{64}$/, "Must be a SHA-256 hex hash."] },
    userId: { type: Schema.Types.ObjectId, ref: "AdminUser", required: true, immutable: true, index: true },
    /** When the login ends. MongoDB deletes the row soon after (TTL index below). */
    expiresAt: { type: Date, required: true },
    /** Last request seen with this session. */
    lastSeenAt: { type: Date },
    /** Where the login came from, for the user's own "where am I logged in" list later. */
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 300 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "admin_sessions" },
);

// TTL: MongoDB removes each row once `expiresAt` has passed (its check runs about once a minute).
// Code must still compare expiresAt itself, because the row can live up to a minute longer.
sessionDbSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type SessionRecord = InferSchemaType<typeof sessionDbSchema>;

// `next dev` reloads this file after each edit, and Mongoose refuses to create the
// same model twice, so reuse it. Restart `npm run dev` after changing the schema.
export const SessionModel: Model<SessionRecord> =
  (mongoose.models.AdminSession as Model<SessionRecord> | undefined) ?? mongoose.model<SessionRecord>("AdminSession", sessionDbSchema);
