import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { isRealIsoDate } from "@/ui/business-date";
import { CAB_LIMITS } from "../cabs.schema";

/**
 * How a cab enquiry (the "Send Query" form on cab pages) is saved in MongoDB
 * (collection: `cab_enquiries`).
 *
 * The form is checked first by `makeCabEnquirySchema` (zod), which also checks
 * that each dropdown value is one of today's options in `content/cabs/form.json`
 * and that the date hasn't passed. Those rules are not repeated here: options can
 * change, and an old enquiry must still save when an admin updates it. The rules
 * here are the last check on the shape of the data before saving.
 */
export const CAB_ENQUIRY_STATUSES = ["new", "contacted", "closed"] as const;

/** Longest dropdown value we accept (locations, vehicle names). Today's longest is ~25. */
const OPTION_MAX = 100;

/** A dropdown value: pickup, drop or vehicle. */
const option = () => ({ type: String, required: true, trim: true, maxlength: OPTION_MAX });

const cabEnquiryDbSchema = new Schema(
  {
    /** Made by the browser for each submission. Unique, so a double click can't save it twice. */
    submissionId: { type: String, required: true, unique: true, immutable: true },

    // Trip
    pickup: option(),
    drop: option(),
    /** Pickup day, YYYY-MM-DD as in the form. Text, so a time zone can never shift the day. */
    date: {
      type: String,
      required: true,
      validate: { validator: isRealIsoDate, message: "Must be a real date (YYYY-MM-DD)." },
    },
    /** Pickup time as shown in the form, e.g. "08:15 AM" (India time). */
    time: { type: String, required: true, match: [/^(0[1-9]|1[0-2]):[0-5]\d (AM|PM)$/, "Must look like 08:15 AM."] },
    vehicle: option(),

    // Customer
    name: { type: String, required: true, trim: true, maxlength: CAB_LIMITS.name },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: CAB_LIMITS.email },
    /** Dialling code, e.g. "+91". */
    countryCode: { type: String, required: true, match: [/^\+\d{1,4}$/, "Must look like +91."] },
    /** Exactly 10 digits, without the country code. */
    phone: { type: String, required: true, trim: true, match: [/^\d{10}$/, "Must be 10 digits."] },

    /** Which cab page the form was sent from (slug), if known. */
    page: { type: String, match: [/^[a-z0-9-]{1,120}$/, "Unknown page."] },

    /** Admin workflow. */
    adminNote: { type: String, trim: true },
    status: { type: String, enum: CAB_ENQUIRY_STATUSES, default: "new", required: true },
  },
  { timestamps: true, collection: "cab_enquiries" },
);

// Admin list: filter by status, newest first.
cabEnquiryDbSchema.index({ status: 1, createdAt: -1 });

export type CabEnquiryRecord = InferSchemaType<typeof cabEnquiryDbSchema>;

// `next dev` reloads this file after each edit, and Mongoose refuses to create the
// same model twice, so reuse it. Restart `npm run dev` after changing the schema.
export const CabEnquiryModel: Model<CabEnquiryRecord> =
  (mongoose.models.CabEnquiry as Model<CabEnquiryRecord> | undefined) ??
  mongoose.model<CabEnquiryRecord>("CabEnquiry", cabEnquiryDbSchema);
