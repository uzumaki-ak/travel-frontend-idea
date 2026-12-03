import "server-only";
import { z } from "zod";

/**
 * Server-only configuration, validated once. The only module that reads
 * private env vars.
 *
 * ENQUIRY_CF7_ORIGIN — WordPress site that receives cab bookings. Cab form only, until
 *   cab bookings are saved in MongoDB. Unset = the cab form asks visitors to call.
 * ENQUIRY_CF7_CAB_FORM_ID — CF7 cab booking form on /cars/ pages (live id 291).
 * MONGODB_URI — MongoDB connection string. It contains a password: never log it.
 * MONGODB_DB_NAME — database to use, e.g. kajaawa_dev.
 *   Both are optional here so the site builds without a database; src/server/db/mongodb.ts
 *   reports a clear error if one is missing when the database is used.
 */
const formId = z.string().regex(/^\d+$/);

const schema = z.object({
  ENQUIRY_CF7_ORIGIN: z.url().optional(),
  ENQUIRY_CF7_CAB_FORM_ID: formId.default("291"),
  MONGODB_URI: z.string().refine((v) => v.startsWith("mongodb://") || v.startsWith("mongodb+srv://"), "must start with mongodb:// or mongodb+srv://").optional(),
  MONGODB_DB_NAME: z.string().regex(/^[A-Za-z0-9_-]{1,38}$/).optional(),
});

export const serverEnv = schema.parse({
  ENQUIRY_CF7_ORIGIN: process.env.ENQUIRY_CF7_ORIGIN || undefined,
  ENQUIRY_CF7_CAB_FORM_ID: process.env.ENQUIRY_CF7_CAB_FORM_ID || undefined,
  MONGODB_URI: process.env.MONGODB_URI?.trim() || undefined,
  MONGODB_DB_NAME: process.env.MONGODB_DB_NAME?.trim() || undefined,
});
