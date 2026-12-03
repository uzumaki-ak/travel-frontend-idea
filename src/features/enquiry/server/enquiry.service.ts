import "server-only";
import { home } from "@/content/home";
import { tourTitle } from "@/content/tours";
import { connectDb } from "@/server/db/mongodb";
import { ApiError } from "@/server/utils/api-error";
import { isDatabaseDown, isDuplicateKeyError } from "@/server/utils/with-error-handler";
import { enquirySchema, fieldErrors } from "../enquiry.schema";
import { EnquiryModel } from "./enquiry.model";
import { takeRateLimit } from "./request-guards";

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
 * Steps: validate → stop bots → rate limit → look up the tour → save.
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

  // 2. Honeypot: a hidden field people never see. If it's filled, a bot sent this.
  //    Answer exactly like a success so the bot learns nothing, but save nothing.
  if (input.website) return { id: null, message: SENT_MESSAGE };

  // 3. Rate limit. The reply also says how long to wait (Retry-After).
  const limit = takeRateLimit(clientKey);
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

    // Later: tell the admin and send the customer a confirmation here.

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
