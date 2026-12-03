import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";
import { isRealIsoDate } from "@/ui/business-date";
import { ENQUIRY_LIMITS } from "../enquiry.schema";

/**
 * How an enquiry is saved in MongoDB (collection: `enquiries`).
 *
 * The form is checked first by `enquirySchema` (zod), which also has rules that
 * only make sense when sending, such as "the date hasn't passed". The rules here
 * are the last check before saving, and stay true when an old enquiry is updated.
 */
export const ENQUIRY_STATUSES = ["new", "contacted", "closed"] as const;

const wholeNumber = { validator: Number.isInteger, message: "Must be a whole number." };

const enquiryDbSchema = new Schema(
  {
    /** Made by the browser for each submission. Unique, so a double click can't save it twice. */
    submissionId: { type: String, required: true, unique: true, immutable: true },
    name: { type: String, required: true, trim: true, maxlength: ENQUIRY_LIMITS.name },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: ENQUIRY_LIMITS.email },
    /** Kept as typed, e.g. "+91 98765-43210". The form schema checks the digits. */
    phone: { type: String, required: true, trim: true },
    /** YYYY-MM-DD, as in the form. Text, so a time zone can never shift the day. */
    travelDate: {
      type: String,
      required: true,
      validate: { validator: isRealIsoDate, message: "Must be a real date (YYYY-MM-DD)." },
    },
    adults: { type: Number, required: true, min: 1, max: ENQUIRY_LIMITS.travellers, validate: wholeNumber },
    children: { type: Number, default: 0, min: 0, max: ENQUIRY_LIMITS.travellers, validate: wholeNumber },
    message: { type: String, required: true, trim: true, maxlength: ENQUIRY_LIMITS.message },
    /** Only for enquiries sent from a tour page. */
    tourSlug: { type: String },
    tourTitle: { type: String },
    
    /** Admin workflow. */
    adminNote: { type: String, trim: true },
    status: { type: String, enum: ENQUIRY_STATUSES, default: "new", required: true },
  },
  { timestamps: true, 
    collection: "enquiries"
  }, 
);

// Admin list: filter by status, newest first.
enquiryDbSchema.index({ status: 1, createdAt: -1 });

export type EnquiryRecord = InferSchemaType<typeof enquiryDbSchema>;

// `next dev` reloads this file after each edit, and Mongoose refuses to create the
// same model twice, so reuse it. Restart `npm run dev` after changing the schema.
export const EnquiryModel: Model<EnquiryRecord> =
  (mongoose.models.Enquiry as Model<EnquiryRecord> | undefined) ?? mongoose.model<EnquiryRecord>("Enquiry", enquiryDbSchema);
