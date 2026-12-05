import "server-only";
import { isValidObjectId } from "mongoose";
import { after } from "next/server";
import { home } from "@/content/home";
import { tourTitle } from "@/content/tours";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { diffFields, recordAudit } from "@/features/audit/server/audit.service";
import { pagedAdminList } from "@/server/db/admin-list";
import { connectDb, ensureIndexes } from "@/server/db/mongodb";
import { notifyAdmin } from "@/server/email/send-email";
import { enquiryEmail } from "@/server/email/templates/enquiry";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { formSubmissionLimit, MIN_FILL_MS } from "@/server/utils/rate-limit";
import { isDatabaseDown, isDuplicateKeyError } from "@/server/utils/with-error-handler";
import { ENQUIRY_STATUS_LIST, enquiryAdminErrors, updateEnquiryAdminSchema, type EnquiryStatus } from "../enquiry-admin.schema";
import { enquirySchema, fieldErrors } from "../enquiry.schema";
import type { AdminEnquiry } from "../enquiry.types";
import { EnquiryModel } from "./enquiry.model";

const SENT_MESSAGE = "Thank you for your message. It has been sent.";
const PHONE_FALLBACK = `Please WhatsApp or call us on ${home.contact.call.value}.`;

export type CreateEnquiryResult = {
  /**
   * MongoDB id of the enquiry. `null` when a bot was caught, or when a repeated
   * form's id could not be looked up. Keep it on the server: a `null` here would
   * tell a bot that it was caught.
   */
  id: string | null;
  message: string;
};

/**
 * Business logic for the general and tour query forms.
 *
 * Steps: validate → stop bots → rate limit → look up the tour → save → email the admin (after the reply).
 * Fails by throwing ApiError; the route's withErrorHandler turns that into the
 * standard error response.
 *
 * @param raw       the parsed JSON body, not trusted yet
 * @param clientKey who is sending (the client IP), used for rate limiting
 */
export async function createEnquiry(raw: unknown, clientKey: string): Promise<CreateEnquiryResult> {
  // 1. Validate with the same zod schema the form uses in the browser.
  //    The browser check can be skipped (Postman, bots), so this is the real gate.
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(fieldErrors(parsed.error));
  const input = parsed.data;

  // 2. Honeypot (a hidden field people never see) or time trap (sent faster than a
  //    person can type): a bot sent this. Answer exactly like a success so the bot
  //    learns nothing, but save nothing.
  if (input.website || input.elapsedMs < MIN_FILL_MS) return { id: null, message: SENT_MESSAGE };

  // 3. Rate limit. The reply also says how long to wait (Retry-After).
  const limit = formSubmissionLimit.take(clientKey);
  if (!limit.allowed) {
    throw ApiError.rateLimited(limit.retryAfterSec, `Too many enquiries in a short time. ${PHONE_FALLBACK}`);
  }

  // 4. The browser only says which tour (a slug). The title comes from our own data,
  //    so nobody can submit a made-up tour name. Unknown slugs are dropped.
  const title = input.tourSlug ? tourTitle(input.tourSlug) : null;

  // 5. Connect. Any failure here means we cannot save.
  try {
    await connectDb();
  } catch (error) {
    throw cannotSave(error);
  }
  // The unique submissionId index must exist, or a double click saves twice.
  await ensureIndexes(EnquiryModel);

  // 6. Save. Only the fields listed here are saved.
  try {
    const enquiry = await EnquiryModel.create({
      submissionId: input.submissionId,
      name: input.name,
      email: input.email,
      phone: input.phone,
      travelDate: input.travelDate,
      adults: input.adults,
      children: input.children,
      message: input.message,
      ...(title ? { tourSlug: input.tourSlug, tourTitle: title } : {}),
    });

    // 7. Tell the admin, after the reply has gone to the visitor. notifyAdmin never throws,
    //    and an email problem is only logged: the enquiry is already saved.
    //    Repeats (below) and bots (above) send nothing.
    after(() =>
      notifyAdmin(
        enquiryEmail({
          id: enquiry.id,
          name: enquiry.name,
          email: enquiry.email,
          phone: enquiry.phone,
          travelDate: enquiry.travelDate,
          adults: enquiry.adults,
          children: enquiry.children,
          message: enquiry.message,
          tourSlug: enquiry.tourSlug ?? undefined,
          tourTitle: enquiry.tourTitle ?? undefined,
          receivedAt: enquiry.createdAt,
        }),
        { replyTo: enquiry.email, idempotencyKey: `enquiry/${input.submissionId}` },
      ),
    );

    return { id: enquiry.id, message: SENT_MESSAGE };
  } catch (error) {
    // Same submissionId saved before: a double click, or a retry after a lost reply.
    // The enquiry IS saved, so answer with success.
    if (isDuplicateSubmission(error)) {
      const existing = await EnquiryModel.exists({ submissionId: input.submissionId }).catch(() => null);
      return { id: existing ? String(existing._id) : null, message: SENT_MESSAGE };
    }
    if (isDatabaseDown(error)) throw cannotSave(error);
    throw error; // anything else → withErrorHandler
  }
}

function isDuplicateSubmission(error: unknown): boolean {
  return isDuplicateKeyError(error) && error.keyValue?.submissionId !== undefined;
}

function cannotSave(error: unknown): ApiError {
  console.error("[enquiry] MongoDB is not available:", error);
  return ApiError.serviceUnavailable(`We couldn't save your query just now. ${PHONE_FALLBACK}`);
}

/**
 * Admin dashboard: how many enquiries are new, and how many in total.
 * Checks the user itself, so a page that forgets its guard still can't read this.
 */
export async function enquiryCounts(user: SessionUser): Promise<{ new: number; total: number }> {
  if (!hasPermission(user, "enquiries:view")) throw ApiError.forbidden();
  await connectDb();
  const [newCount, total] = await Promise.all([EnquiryModel.countDocuments({ status: "new" }), EnquiryModel.estimatedDocumentCount()]);
  return { new: newCount, total };
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

/** One page of enquiries for the admin list, with a count per status. */
export async function listEnquiries(user: SessionUser, query: ListQuery<EnquiryStatus>): Promise<Paged<AdminEnquiry>> {
  if (!hasPermission(user, "enquiries:view")) throw ApiError.forbidden();
  await connectDb();
  await ensureIndexes(EnquiryModel);
  return pagedAdminList(EnquiryModel, {
    query,
    statuses: ENQUIRY_STATUS_LIST,
    searchFields: ["name", "email", "phone", "tourTitle"],
    toItem: toAdminEnquiry,
  });
}

/** One enquiry, or 404. */
export async function getEnquiry(user: SessionUser, id: string): Promise<AdminEnquiry> {
  if (!hasPermission(user, "enquiries:view")) throw ApiError.forbidden();
  if (!isValidObjectId(id)) throw ApiError.notFound("No enquiry with this id.");
  await connectDb();
  const doc = await EnquiryModel.findById(id).lean();
  if (!doc) throw ApiError.notFound("No enquiry with this id.");
  return toAdminEnquiry(doc);
}

/** Changes the status and/or the private note. An empty note removes it. */
export async function updateEnquiry(user: SessionUser, id: string, raw: unknown): Promise<AdminEnquiry> {
  if (!hasPermission(user, "enquiries:edit")) throw ApiError.forbidden();
  const parsed = updateEnquiryAdminSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(enquiryAdminErrors(parsed.error));
  if (!isValidObjectId(id)) throw ApiError.notFound("No enquiry with this id.");
  const { status, adminNote } = parsed.data;

  await connectDb();
  const update: Record<string, Record<string, unknown>> = { $set: {} };
  if (status !== undefined) update.$set.status = status;
  if (adminNote !== undefined) {
    if (adminNote) update.$set.adminNote = adminNote;
    else update.$unset = { adminNote: "" };
  }
  const before = await EnquiryModel.findById(id).lean();
  const doc = before ? await EnquiryModel.findByIdAndUpdate(id, update, { returnDocument: "after", runValidators: true }).lean() : null;
  if (!doc) throw ApiError.notFound("No enquiry with this id.");

  const changes = diffFields(before as Record<string, unknown>, doc as Record<string, unknown>, ["status", "adminNote"]);
  if (changes.length) await recordAudit(user, { action: "enquiry.update", target: { type: "enquiry", id, label: doc.name }, changes });

  return toAdminEnquiry(doc);
}

type StoredEnquiry = {
  _id: unknown;
  name: string;
  email: string;
  phone: string;
  travelDate: string;
  adults: number;
  children?: number | null;
  message: string;
  tourSlug?: string | null;
  tourTitle?: string | null;
  status: string;
  adminNote?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
};

function toAdminEnquiry(d: StoredEnquiry): AdminEnquiry {
  return {
    id: String(d._id),
    name: d.name,
    email: d.email,
    phone: d.phone,
    travelDate: d.travelDate,
    adults: d.adults,
    children: d.children ?? 0,
    message: d.message,
    tourSlug: d.tourSlug ?? null,
    tourTitle: d.tourTitle ?? null,
    status: (ENQUIRY_STATUS_LIST as readonly string[]).includes(d.status) ? (d.status as EnquiryStatus) : "new",
    adminNote: d.adminNote ?? "",
    createdAt: (d.createdAt ?? new Date(0)).toISOString(),
    updatedAt: (d.updatedAt ?? d.createdAt ?? new Date(0)).toISOString(),
  };
}
