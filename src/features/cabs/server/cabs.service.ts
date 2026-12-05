import "server-only";
import { isValidObjectId } from "mongoose";
import { after } from "next/server";
import { cabForm } from "@/content/cabs";
import { home } from "@/content/home";
import type { SessionUser } from "@/features/auth/server/auth.service";
import { hasPermission } from "@/server/auth/permissions";
import { diffFields, recordAudit } from "@/features/audit/server/audit.service";
import { pagedAdminList } from "@/server/db/admin-list";
import { connectDb, ensureIndexes } from "@/server/db/mongodb";
import { notifyAdmin } from "@/server/email/send-email";
import { cabEnquiryEmail } from "@/server/email/templates/cab-enquiry";
import { ApiError } from "@/server/utils/api-error";
import type { ListQuery, Paged } from "@/server/utils/list-query";
import { formSubmissionLimit, MIN_FILL_MS } from "@/server/utils/rate-limit";
import { isDatabaseDown, isDuplicateKeyError } from "@/server/utils/with-error-handler";
import { ENQUIRY_STATUS_LIST, enquiryAdminErrors, updateEnquiryAdminSchema, type EnquiryStatus } from "@/features/enquiry/enquiry-admin.schema";
import { cabFieldErrors, makeCabEnquirySchema } from "../cabs.schema";
import type { AdminCabEnquiry } from "../cabs.types";
import { CabEnquiryModel } from "./cabs.model";

const SENT_MESSAGE = "Thank you for your message. It has been sent.";
const PHONE_FALLBACK = `Please WhatsApp or call us on ${home.contact.call.value}.`;

/** The same rules the form uses in the browser, with today's dropdown options. */
const schema = makeCabEnquirySchema({
  locations: cabForm.pickup.options,
  times: cabForm.time.options,
  vehicles: cabForm.vehicle.options,
  countryCodes: cabForm.countryCodes,
  maxYearsAhead: cabForm.dateRule.maxYearsAhead,
});

export type CreateCabEnquiryResult = {
  /**
   * MongoDB id of the cab enquiry. `null` when a bot was caught, or when a repeated
   * form's id could not be looked up. Keep it on the server: a `null` here would
   * tell a bot that it was caught.
   */
  id: string | null;
  message: string;
};

/**
 * Business logic for the cab enquiry form on cab pages ("Send Query").
 *
 * Steps: validate → stop bots → rate limit → save → email the admin (after the reply).
 * Fails by throwing ApiError; the route's withErrorHandler turns that into the
 * standard error response.
 *
 * @param raw       the parsed JSON body, not trusted yet
 * @param clientKey who is sending (the client IP), used for rate limiting
 */
export async function createCabEnquiry(raw: unknown, clientKey: string): Promise<CreateCabEnquiryResult> {
  // 1. Validate with the same zod schema the form uses in the browser.
  //    The browser check can be skipped (Postman, bots), so this is the real gate.
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(cabFieldErrors(parsed.error));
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

  // 4. Connect. Any failure here means we cannot save.
  try {
    await connectDb();
  } catch (error) {
    throw cannotSave(error);
  }
  // The unique submissionId index must exist, or a double click saves twice.
  await ensureIndexes(CabEnquiryModel);

  // 5. Save. Only the fields listed here are saved.
  try {
    const enquiry = await CabEnquiryModel.create({
      submissionId: input.submissionId,
      pickup: input.pickup,
      drop: input.drop,
      date: input.date,
      time: input.time,
      vehicle: input.vehicle,
      name: input.name,
      email: input.email,
      countryCode: input.countryCode,
      phone: input.phone,
      // The form may send an empty page; the model only accepts a real slug.
      ...(input.page ? { page: input.page } : {}),
    });

    // 6. Tell the admin, after the reply has gone to the visitor. notifyAdmin never throws,
    //    and an email problem is only logged: the enquiry is already saved.
    //    Repeats (below) and bots (above) send nothing.
    after(() =>
      notifyAdmin(
        cabEnquiryEmail({
          id: enquiry.id,
          pickup: enquiry.pickup,
          drop: enquiry.drop,
          date: enquiry.date,
          time: enquiry.time,
          vehicle: enquiry.vehicle,
          name: enquiry.name,
          email: enquiry.email,
          countryCode: enquiry.countryCode,
          phone: enquiry.phone,
          page: enquiry.page ?? undefined,
          receivedAt: enquiry.createdAt,
        }),
        { replyTo: enquiry.email, idempotencyKey: `cab-enquiry/${input.submissionId}` },
      ),
    );

    return { id: enquiry.id, message: SENT_MESSAGE };
  } catch (error) {
    // Same submissionId saved before: a double click, or a retry after a lost reply.
    // The enquiry IS saved, so answer with success.
    if (isDuplicateSubmission(error)) {
      const existing = await CabEnquiryModel.exists({ submissionId: input.submissionId }).catch(() => null);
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
  console.error("[cab-enquiry] MongoDB is not available:", error);
  return ApiError.serviceUnavailable(`We couldn't save your query just now. ${PHONE_FALLBACK}`);
}

/**
 * Admin dashboard: how many cab enquiries are new, and how many in total.
 * Checks the user itself, so a page that forgets its guard still can't read this.
 */
export async function cabEnquiryCounts(user: SessionUser): Promise<{ new: number; total: number }> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  await connectDb();
  const [newCount, total] = await Promise.all([CabEnquiryModel.countDocuments({ status: "new" }), CabEnquiryModel.estimatedDocumentCount()]);
  return { new: newCount, total };
}

// ─── Admin ───────────────────────────────────────────────────────────────────
// Each function checks the user's permission itself: view to read, edit to change.

/** One page of cab enquiries for the admin list, with a count per status. */
export async function listCabEnquiries(user: SessionUser, query: ListQuery<EnquiryStatus>): Promise<Paged<AdminCabEnquiry>> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  await connectDb();
  await ensureIndexes(CabEnquiryModel);
  return pagedAdminList(CabEnquiryModel, {
    query,
    statuses: ENQUIRY_STATUS_LIST,
    searchFields: ["name", "email", "phone", "pickup", "drop", "vehicle"],
    toItem: toAdminCabEnquiry,
  });
}

/** One cab enquiry, or 404. */
export async function getCabEnquiry(user: SessionUser, id: string): Promise<AdminCabEnquiry> {
  if (!hasPermission(user, "cab_enquiries:view")) throw ApiError.forbidden();
  if (!isValidObjectId(id)) throw ApiError.notFound("No cab enquiry with this id.");
  await connectDb();
  const doc = await CabEnquiryModel.findById(id).lean();
  if (!doc) throw ApiError.notFound("No cab enquiry with this id.");
  return toAdminCabEnquiry(doc);
}

/** Changes the status and/or the private note. An empty note removes it. */
export async function updateCabEnquiry(user: SessionUser, id: string, raw: unknown): Promise<AdminCabEnquiry> {
  if (!hasPermission(user, "cab_enquiries:edit")) throw ApiError.forbidden();
  const parsed = updateEnquiryAdminSchema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(enquiryAdminErrors(parsed.error));
  if (!isValidObjectId(id)) throw ApiError.notFound("No cab enquiry with this id.");
  const { status, adminNote } = parsed.data;

  await connectDb();
  const update: Record<string, Record<string, unknown>> = { $set: {} };
  if (status !== undefined) update.$set.status = status;
  if (adminNote !== undefined) {
    if (adminNote) update.$set.adminNote = adminNote;
    else update.$unset = { adminNote: "" };
  }
  const before = await CabEnquiryModel.findById(id).lean();
  const doc = before ? await CabEnquiryModel.findByIdAndUpdate(id, update, { returnDocument: "after", runValidators: true }).lean() : null;
  if (!doc) throw ApiError.notFound("No cab enquiry with this id.");

  const changes = diffFields(before as Record<string, unknown>, doc as Record<string, unknown>, ["status", "adminNote"]);
  if (changes.length) await recordAudit(user, { action: "cab_enquiry.update", target: { type: "cab_enquiry", id, label: `${doc.pickup} → ${doc.drop} (${doc.name})` }, changes });

  return toAdminCabEnquiry(doc);
}

type StoredCabEnquiry = {
  _id: unknown;
  pickup: string;
  drop: string;
  date: string;
  time: string;
  vehicle: string;
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  page?: string | null;
  status: string;
  adminNote?: string | null;
  createdAt?: Date | null;
  updatedAt?: Date | null;
};

function toAdminCabEnquiry(d: StoredCabEnquiry): AdminCabEnquiry {
  return {
    id: String(d._id),
    pickup: d.pickup,
    drop: d.drop,
    date: d.date,
    time: d.time,
    vehicle: d.vehicle,
    name: d.name,
    email: d.email,
    countryCode: d.countryCode,
    phone: d.phone,
    page: d.page ?? null,
    status: (ENQUIRY_STATUS_LIST as readonly string[]).includes(d.status) ? (d.status as EnquiryStatus) : "new",
    adminNote: d.adminNote ?? "",
    createdAt: (d.createdAt ?? new Date(0)).toISOString(),
    updatedAt: (d.updatedAt ?? d.createdAt ?? new Date(0)).toISOString(),
  };
}
