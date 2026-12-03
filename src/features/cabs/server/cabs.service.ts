import "server-only";
import { serverEnv } from "@/config/server-env";
import { cabForm } from "@/content/cabs";
import { home } from "@/content/home";
import { recallOutcome, rememberOutcome, takeRateLimit } from "@/features/enquiry/server/request-guards";
import { ApiError } from "@/server/utils/api-error";
import { cabFieldErrors, makeCabEnquirySchema } from "../cabs.schema";
import { postToCf7 } from "./cf7-gateway";

const CALL_US = `Please WhatsApp or call us on ${home.contact.call.value}.`;

const schema = makeCabEnquirySchema({
  locations: cabForm.pickup.options,
  times: cabForm.time.options,
  vehicles: cabForm.vehicle.options,
  countryCodes: cabForm.countryCodes,
  maxYearsAhead: cabForm.dateRule.maxYearsAhead,
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `2026-11-14` → `14-Nov-2026`, the format the live cab date picker submits (jQuery UI "dd-M-yy"). */
function toCabDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}-${MONTHS[Number(m) - 1]}-${y}`;
}

/** Cab booking form (CF7 291) — same fields and values as the live form. */
export async function submitCabEnquiry(raw: unknown, clientKey: string): Promise<string> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw ApiError.validation(cabFieldErrors(parsed.error));
  const b = parsed.data;

  // Only bots fill the hidden field: pretend it worked, but send nothing.
  if (b.website) return "Thank you for your message.";

  // The same form sent again gets the first answer, not a second booking.
  const previous = recallOutcome<string | ApiError>(b.submissionId);
  if (previous instanceof ApiError) throw previous;
  if (previous) return previous;

  const limit = takeRateLimit(clientKey);
  if (!limit.allowed) throw ApiError.rateLimited(limit.retryAfterSec, `Too many enquiries in a short time. ${CALL_US}`);

  if (!serverEnv.ENQUIRY_CF7_ORIGIN) throw ApiError.serviceUnavailable(`Online enquiries aren't connected yet. ${CALL_US}`);

  const delivery = await postToCf7(
    { origin: serverEnv.ENQUIRY_CF7_ORIGIN, formId: serverEnv.ENQUIRY_CF7_CAB_FORM_ID },
    {
      "pickup-location": b.pickup,
      "drop-location": b.drop,
      "preferred-date": toCabDate(b.date),
      "pickup-time": b.time,
      "your-name": b.name,
      "your-email": b.email,
      "country-code": b.countryCode,
      "phone-number": b.phone,
      "vehicle-type": b.vehicle,
    },
    {
      "pickup-location": "pickup",
      "drop-location": "drop",
      "preferred-date": "date",
      "pickup-time": "time",
      "your-name": "name",
      "your-email": "email",
      "country-code": "countryCode",
      "phone-number": "phone",
      "vehicle-type": "vehicle",
    },
  );

  switch (delivery.status) {
    case "sent": {
      const message = delivery.message || "Thank you for your message. It has been sent.";
      rememberOutcome(b.submissionId, message);
      return message;
    }
    case "rejected":
      throw ApiError.validation(delivery.fields, delivery.message || undefined);
    case "unknown": {
      const unsure = new ApiError(504, "SERVICE_UNAVAILABLE", `Your query may have been received, but we couldn't confirm it. ${CALL_US}`);
      rememberOutcome(b.submissionId, unsure);
      throw unsure;
    }
    case "unavailable":
      throw new ApiError(502, "SERVICE_UNAVAILABLE", `We couldn't send your query just now. ${CALL_US}`);
  }
}
