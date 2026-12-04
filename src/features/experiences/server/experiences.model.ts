import "server-only";
import mongoose, { Schema, type InferSchemaType, type Model } from "mongoose";

/**
 * How an experience is saved in MongoDB (collection: `experiences`).
 *
 * `content` holds the whole experience exactly as `experienceSchema` (zod,
 * src/content/experiences/schema.ts) describes it, minus the slug. It is deeply
 * nested (packages → price options, itinerary days → stops, hotels, reviews…), so
 * zod is the one place that checks it: on every save, in the import script, and
 * again on every read. Mongoose only checks the outer fields.
 *
 * Only `published` experiences are shown on the website. New ones start as drafts.
 */
export const EXPERIENCE_STATUSES = ["published", "draft"] as const;
export type ExperienceStatus = (typeof EXPERIENCE_STATUSES)[number];

const experienceDbSchema = new Schema(
  {
    /** The page address: /experiences/<slug>/. Fixed once created (other pages link to it). */
    slug: { type: String, required: true, unique: true, immutable: true, match: /^[a-z0-9-]+$/ },
    status: { type: String, enum: EXPERIENCE_STATUSES, default: "draft", required: true },
    /** Everything else; checked by zod, not by Mongoose. */
    content: { type: Schema.Types.Mixed, required: true },
    /** Who saved it last (shown in the admin; the audit log has the full history). */
    updatedBy: {
      type: new Schema({ id: { type: String, required: true }, name: { type: String, required: true } }, { _id: false }),
      required: false,
    },
  },
  // minimize: false keeps empty objects and arrays inside `content` as they are.
  { timestamps: true, collection: "experiences", minimize: false },
);

// Admin list: filter by status, newest first. The website reads by slug (unique index).
experienceDbSchema.index({ status: 1, createdAt: -1 });

export type ExperienceRecord = InferSchemaType<typeof experienceDbSchema>;

// `next dev` reloads this file after each edit, and Mongoose refuses to create the
// same model twice, so reuse it. Restart `npm run dev` after changing the schema.
export const ExperienceModel: Model<ExperienceRecord> =
  (mongoose.models.Experience as Model<ExperienceRecord> | undefined) ?? mongoose.model<ExperienceRecord>("Experience", experienceDbSchema);
