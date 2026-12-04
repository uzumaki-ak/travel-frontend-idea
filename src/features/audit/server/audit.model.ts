import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { AUDIT_ACTIONS, AUDIT_TARGET_TYPES } from "../audit.types";

/**
 * Audit log (collection: `audit_log`): one row per change made in the admin.
 * Rows are only ever added, never edited. Who did it is stored as a snapshot
 * (name and email at the time), so the history still reads correctly after a
 * rename. Passwords and hashes are never stored.
 */
const changeSchema = new Schema(
  {
    field: { type: String, required: true, maxlength: 60 },
    before: { type: String, default: null, maxlength: 600 },
    after: { type: String, default: null, maxlength: 600 },
  },
  { _id: false },
);

const auditDbSchema = new Schema(
  {
    at: { type: Date, required: true, default: () => new Date(), immutable: true },
    actor: {
      id: { type: Schema.Types.ObjectId, ref: "AdminUser", required: true },
      name: { type: String, required: true, maxlength: 80 },
      email: { type: String, required: true, maxlength: 254 },
    },
    action: { type: String, enum: AUDIT_ACTIONS, required: true },
    target: {
      type: { type: String, enum: AUDIT_TARGET_TYPES, required: true },
      id: { type: Schema.Types.ObjectId, required: true },
      label: { type: String, required: true, maxlength: 200 },
    },
    changes: { type: [changeSchema], default: [] },
  },
  { collection: "audit_log", versionKey: false },
);

// Activity page: newest first, optionally by target type.
auditDbSchema.index({ at: -1 });
auditDbSchema.index({ "target.type": 1, at: -1 });
// History of one record (an enquiry, a staff member).
auditDbSchema.index({ "target.type": 1, "target.id": 1, at: -1 });
// Everything one person did.
auditDbSchema.index({ "actor.id": 1, at: -1 });

export type AuditRecord = InferSchemaType<typeof auditDbSchema>;

export const AuditModel: Model<AuditRecord> =
  (mongoose.models.AuditLog as Model<AuditRecord> | undefined) ?? mongoose.model<AuditRecord>("AuditLog", auditDbSchema);
