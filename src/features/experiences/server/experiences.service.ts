import "server-only";
import { isValidObjectId } from "mongoose";
import { isDeepStrictEqual } from "node:util";
import { cacheLife, cacheTag, revalidateTag } from "next/cache";
import { experienceSchema, type Experience, type ExperienceCard } from "@/content/experiences/schema";
import type { AuditChange } from "@/features/audit/audit.types";
import { recordAudit } from "@/features/audit/server/audit.service";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { pagedAdminList } from "@/server/db/admin-list";
import { connectDb, ensureIndexes } from "@/server/db/mongodb";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { isDuplicateKeyError } from "@/server/utils/with-error-handler";
import {
  checkExperience,
  createExperienceSchema,
  EXPERIENCE_STATUS_LIST,
  experienceStatusSchema,
  issueFields,
  saveExperienceSchema,
  type AdminExperienceStatus,
} from "../experiences-admin.schema";
import type { AdminExperience, AdminExperienceRow } from "../experiences-admin.types";
import { fromPrice, toCard } from "../pricing";
import { ExperienceModel } from "./experiences.model";

/**
 * Experiences: what the website reads, and what the admin changes.
 *
 * Website reads are cached ("use cache") and tagged `experiences`. Every admin
 * save expires that tag, so the pages show the change on the next visit, with no
 * rebuild. The cache also refreshes itself every hour, which picks up changes made
 * outside the admin (the import script).
 */

/** Cache tag on every website read of experiences. */
export const EXPERIENCES_TAG = "experiences";

const SLUG = /^[a-z0-9-]+$/;

// ─── Website ─────────────────────────────────────────────────────────────────

/** One published experience, or null (unknown slug, draft, or data that fails the check). */
export async function getExperience(slug: string): Promise<Experience | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(EXPERIENCES_TAG);
  if (!SLUG.test(slug)) return null;
  await connectDb();
  const doc = await ExperienceModel.findOne({ slug, status: "published" }, { content: 1 }).lean();
  if (!doc) return null;
  const parsed = experienceSchema.safeParse({ ...(doc.content as object), slug });
  if (!parsed.success) {
    // Saved data is checked on every save, so this means someone edited the database by hand.
    console.error(`[experiences] "${slug}" fails the experience check and is hidden:`, issueFields(parsed.error));
    return null;
  }
  return parsed.data;
}

/** Slugs of every published experience, A–Z. */
export async function listLiveExperienceSlugs(): Promise<string[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(EXPERIENCES_TAG);
  await connectDb();
  const docs = await ExperienceModel.find({ status: "published" }, { slug: 1 }).sort({ slug: 1 }).lean();
  return docs.map((d) => d.slug);
}

/** Cards for the given slugs, skipping unknown and unpublished ones, in the given order. */
export async function getExperienceCards(slugs: readonly string[]): Promise<ExperienceCard[]> {
  const items = await Promise.all(slugs.map((s) => getExperience(s)));
  return items.filter((e): e is Experience => e !== null).map(toCard);
}

/** After any change: the website's cached experiences are dropped at once. */
function refreshWebsite(): void {
  revalidateTag(EXPERIENCES_TAG, { expire: 0 });
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

type StoredExperience = {
  _id: unknown;
  slug: string;
  status: string;
  content: unknown;
  updatedBy?: { id: string; name: string } | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
};

const statusOf = (s: string): AdminExperienceStatus => ((EXPERIENCE_STATUS_LIST as readonly string[]).includes(s) ? (s as AdminExperienceStatus) : "draft");

/** One page of experiences for the admin list, with a count per status. */
export async function listExperiencesAdmin(user: SessionUser, query: ListQuery<AdminExperienceStatus>): Promise<Paged<AdminExperienceRow>> {
  if (!hasPermission(user, "experiences:view")) throw ApiError.forbidden();
  await connectDb();
  await ensureIndexes(ExperienceModel);
  return pagedAdminList(ExperienceModel, {
    query,
    statuses: EXPERIENCE_STATUS_LIST,
    searchFields: ["slug", "content.title", "content.location.name"],
    toItem: (d) => toRow(d as unknown as StoredExperience),
  });
}

/** Every experience's slug and title (drafts too), A–Z, for "related" hints in the editor. */
export async function experienceOptions(user: SessionUser): Promise<{ slug: string; title: string }[]> {
  if (!hasPermission(user, "experiences:view")) throw ApiError.forbidden();
  await connectDb();
  const docs = await ExperienceModel.find({}, { slug: 1, "content.title": 1 }).sort({ slug: 1 }).lean();
  return docs.map((d) => ({ slug: d.slug, title: titleOf(d as unknown as StoredExperience) }));
}

/** One experience for the edit screen (drafts too), or 404. */
export async function getExperienceAdmin(user: SessionUser, id: string): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:view")) throw ApiError.forbidden();
  const doc = await findById(id);
  return toAdmin(doc);
}

/** Adds a new experience as a draft. Its slug can't be changed later. */
export async function createExperience(user: SessionUser, raw: unknown): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:edit")) throw ApiError.forbidden();
  const body = createExperienceSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const checked = checkExperience(body.data.experience);
  if (!checked.ok) throw ApiError.validation(checked.fields);
  const { slug, ...content } = checked.experience;

  await connectDb();
  await ensureIndexes(ExperienceModel);
  let doc;
  try {
    doc = await ExperienceModel.create({ slug, status: "draft", content, updatedBy: { id: user.id, name: user.name } });
  } catch (error) {
    if (isDuplicateKeyError(error)) throw ApiError.validation({ slug: "An experience with this address already exists." });
    throw error;
  }

  await recordAudit(user, {
    action: "experience.create",
    target: { type: "experience", id: String(doc._id), label: content.title },
    changes: [{ field: "status", before: null, after: "draft" }],
  });
  // A draft isn't shown, but the list of live slugs is unaffected either way; nothing to refresh.
  return toAdmin(doc.toObject() as unknown as StoredExperience);
}

/**
 * Saves the whole experience. `version` must match the saved record, so two
 * people editing at once can't silently overwrite each other (409 instead).
 */
export async function saveExperience(user: SessionUser, id: string, raw: unknown): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:edit")) throw ApiError.forbidden();
  const body = saveExperienceSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const before = await findById(id);
  const { slug } = before;
  // The address is fixed: whatever slug the body carries, the saved slug is kept.
  const checked = checkExperience({ ...(body.data.experience as object), slug });
  if (!checked.ok) throw ApiError.validation(checked.fields);
  const content = withoutSlug(checked.experience);

  const version = new Date(body.data.version);
  if (Number.isNaN(version.getTime())) throw ApiError.validation({ version: "Bad version. Reload the page and try again." });

  const doc = await ExperienceModel.findOneAndUpdate(
    { _id: before._id, updatedAt: version },
    { $set: { content, updatedBy: { id: user.id, name: user.name } } },
    { returnDocument: "after", runValidators: true },
  ).lean();
  if (!doc) throw ApiError.conflict("Someone else saved this experience after you opened it. Reload the page to see their changes, then make yours again.");

  const changes = contentChanges(before.content as Record<string, unknown>, content);
  if (changes.length) {
    await recordAudit(user, { action: "experience.update", target: { type: "experience", id, label: content.title }, changes });
  }
  if (before.status === "published") refreshWebsite();
  return toAdmin(doc as unknown as StoredExperience);
}

/** Publishes or unpublishes (draft = hidden from the website, its URL answers 404). */
export async function setExperienceStatus(user: SessionUser, id: string, raw: unknown): Promise<AdminExperience> {
  if (!hasPermission(user, "experiences:edit")) throw ApiError.forbidden();
  const body = experienceStatusSchema.safeParse(raw);
  if (!body.success) throw ApiError.validation(issueFields(body.error));
  const { status } = body.data;

  const before = await findById(id);
  if (before.status === status) return toAdmin(before);
  if (status === "published") {
    // Never publish something the website would refuse to show.
    const checked = checkExperience({ ...(before.content as object), slug: before.slug });
    if (!checked.ok) throw ApiError.validation(checked.fields, "This experience has errors. Fix them before publishing.");
  }

  const doc = await ExperienceModel.findOneAndUpdate(
    { _id: before._id },
    { $set: { status, updatedBy: { id: user.id, name: user.name } } },
    { returnDocument: "after", runValidators: true },
  ).lean();
  if (!doc) throw ApiError.notFound("No experience with this id.");

  await recordAudit(user, {
    action: "experience.update",
    target: { type: "experience", id, label: titleOf(before) },
    changes: [{ field: "status", before: before.status, after: status }],
  });
  refreshWebsite();
  return toAdmin(doc as unknown as StoredExperience);
}

async function findById(id: string): Promise<StoredExperience> {
  if (!isValidObjectId(id)) throw ApiError.notFound("No experience with this id.");
  await connectDb();
  const doc = await ExperienceModel.findById(id).lean();
  if (!doc) throw ApiError.notFound("No experience with this id.");
  return doc as unknown as StoredExperience;
}

const titleOf = (d: StoredExperience) => String((d.content as { title?: unknown } | null)?.title ?? d.slug);

function toRow(d: StoredExperience): AdminExperienceRow {
  const c = (d.content ?? {}) as Partial<Experience>;
  return {
    id: String(d._id),
    slug: d.slug,
    title: titleOf(d),
    location: c.location?.name ?? "",
    status: statusOf(d.status),
    packageCount: Array.isArray(c.packages) ? c.packages.length : 0,
    fromPrice: Array.isArray(c.packages) ? fromPrice({ packages: c.packages }).price : 0,
    updatedAt: (d.updatedAt ?? d.createdAt ?? new Date(0)).toISOString(),
    updatedBy: d.updatedBy?.name ?? null,
  };
}

function toAdmin(d: StoredExperience): AdminExperience {
  const updatedAt = d.updatedAt ?? d.createdAt ?? new Date(0);
  // The editor gets the data even if it fails the check (e.g. hand-edited), so it can be fixed.
  const raw = { ...(d.content as object), slug: d.slug };
  const parsed = experienceSchema.safeParse(raw);
  return {
    id: String(d._id),
    slug: d.slug,
    status: statusOf(d.status),
    experience: parsed.success ? parsed.data : (raw as Experience),
    version: updatedAt.toISOString(),
    createdAt: (d.createdAt ?? updatedAt).toISOString(),
    updatedAt: updatedAt.toISOString(),
    updatedBy: d.updatedBy?.name ?? null,
  };
}

/**
 * What changed, one entry per top-level field, for the audit log. Text and
 * numbers show before → after; lists show their size; nested parts that kept
 * their size are listed as "edited".
 */
function contentChanges(before: Record<string, unknown>, after: Record<string, unknown>): AuditChange[] {
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after)])];
  return keys.flatMap((field): AuditChange[] => {
    const b = before?.[field];
    const a = after[field];
    if (isDeepStrictEqual(b, a)) return [];
    if (isPlain(b) && isPlain(a)) return [{ field, before: plain(b), after: plain(a) }];
    if (Array.isArray(b) && Array.isArray(a) && b.length !== a.length) {
      return [{ field, before: count(b.length), after: count(a.length) }];
    }
    return [{ field, before: null, after: "edited" }];
  });
}

/** What is stored in `content`: the experience without its slug (kept beside it). */
function withoutSlug(experience: Experience): Omit<Experience, "slug"> {
  const content: Partial<Experience> = { ...experience };
  delete content.slug;
  return content as Omit<Experience, "slug">;
}

const isPlain = (v: unknown) => v === undefined || v === null || ["string", "number", "boolean"].includes(typeof v);
const plain = (v: unknown) => (v === undefined || v === null || v === "" ? null : String(v));
const count = (n: number) => `${n} item${n === 1 ? "" : "s"}`;
