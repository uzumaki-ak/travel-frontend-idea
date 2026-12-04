import "server-only";
import { isValidObjectId } from "mongoose";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { connectDb, ensureIndexes } from "@/server/db/mongodb";
import { ApiError } from "@/server/utils/api-error";
import { PAGE_SIZE, type ListQuery, type Paged } from "@/server/utils/list-query";
import { AUDIT_TARGET_TYPES, type AuditAction, type AuditChange, type AuditEntry, type AuditTargetType } from "../audit.types";
import { AuditModel } from "./audit.model";

/**
 * Writing and reading the audit log.
 *
 * Recording happens right after a change is saved. It never throws: the change
 * already happened, so a failure to record it is logged loudly instead of
 * failing the user's action. (Saving both in one transaction would close that
 * gap; not needed yet.)
 */

const VALUE_MAX = 500;

type NewEntry = {
  action: AuditAction;
  target: { type: AuditTargetType; id: string; label: string };
  changes?: AuditChange[];
};

/** Adds one entry. Never throws. Entries without changes are still recorded (e.g. a password reset). */
export async function recordAudit(actor: SessionUser, entry: NewEntry): Promise<void> {
  try {
    await connectDb();
    await ensureIndexes(AuditModel);
    await AuditModel.create({
      actor: { id: actor.id, name: actor.name, email: actor.email },
      action: entry.action,
      target: { type: entry.target.type, id: entry.target.id, label: entry.target.label.slice(0, 200) },
      changes: (entry.changes ?? []).map((c) => ({ field: c.field, before: clip(c.before), after: clip(c.after) })),
    });
  } catch (error) {
    console.error(`[audit] Could not record ${entry.action} on ${entry.target.type} ${entry.target.id}:`, error);
  }
}

/**
 * The fields that differ between `before` and `after`, as audit changes.
 * Arrays are compared as sets and shown comma-separated; booleans as "true"/"false".
 */
export function diffFields(before: Record<string, unknown>, after: Record<string, unknown>, fields: string[]): AuditChange[] {
  const show = (v: unknown): string | null => {
    if (v === undefined || v === null || v === "") return null;
    if (Array.isArray(v)) return v.length ? [...v].map(String).sort().join(", ") : null;
    return String(v);
  };
  return fields.flatMap((field) => {
    const b = show(before[field]);
    const a = show(after[field]);
    return b === a ? [] : [{ field, before: b, after: a }];
  });
}

/** Activity page: every entry, newest first, optionally one target type. Admins only. */
export async function listAudit(user: SessionUser, query: ListQuery<AuditTargetType>): Promise<Paged<AuditEntry>> {
  if (user.role !== "admin") throw ApiError.forbidden();
  await connectDb();
  await ensureIndexes(AuditModel);

  const filter = query.status === "all" ? {} : { "target.type": query.status };
  const [docs, total, grouped] = await Promise.all([
    AuditModel.find(filter)
      .sort({ at: -1, _id: -1 })
      .skip((query.page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    AuditModel.countDocuments(filter),
    AuditModel.aggregate<{ _id: string; n: number }>([{ $group: { _id: "$target.type", n: { $sum: 1 } } }]),
  ]);

  const counts: Record<string, number> = { all: 0 };
  for (const t of AUDIT_TARGET_TYPES) counts[t] = 0;
  for (const g of grouped) {
    counts[g._id] = g.n;
    counts.all += g.n;
  }
  return { items: docs.map(toEntry), total, page: query.page, pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)), counts };
}

/**
 * The history of one record (newest first, up to 30). The user must be allowed
 * to see that record: enquiries need view access, staff need the admin role.
 */
export async function auditFor(user: SessionUser, type: AuditTargetType, id: string): Promise<AuditEntry[]> {
  const allowed =
    type === "enquiry"
      ? hasPermission(user, "enquiries:view")
      : type === "cab_enquiry"
        ? hasPermission(user, "cab_enquiries:view")
        : type === "experience"
          ? hasPermission(user, "experiences:view")
          : user.role === "admin";
  if (!allowed) throw ApiError.forbidden();
  if (!isValidObjectId(id)) return [];
  await connectDb();
  await ensureIndexes(AuditModel);
  const docs = await AuditModel.find({ "target.type": type, "target.id": id }).sort({ at: -1, _id: -1 }).limit(30).lean();
  return docs.map(toEntry);
}

function clip(v: string | null): string | null {
  if (v === null) return null;
  return v.length > VALUE_MAX ? `${v.slice(0, VALUE_MAX - 1)}…` : v;
}

type StoredEntry = {
  _id: unknown;
  at: Date;
  // Nested objects are typed as optional by Mongoose; the schema requires them.
  actor?: { id?: unknown; name?: string; email?: string } | null;
  action: string;
  target?: { type?: string; id?: unknown; label?: string } | null;
  changes?: { field: string; before?: string | null; after?: string | null }[];
};

function toEntry(d: StoredEntry): AuditEntry {
  return {
    id: String(d._id),
    at: d.at.toISOString(),
    actor: { id: String(d.actor?.id ?? ""), name: d.actor?.name ?? "Unknown", email: d.actor?.email ?? "" },
    action: d.action as AuditAction,
    target: { type: (d.target?.type ?? "staff") as AuditTargetType, id: String(d.target?.id ?? ""), label: d.target?.label ?? "" },
    changes: (d.changes ?? []).map((c) => ({ field: c.field, before: c.before ?? null, after: c.after ?? null })),
  };
}
