/**
 * Experiences as the admin screens see them. Safe for the browser.
 */
import type { Experience } from "@/content/experiences/schema";
import type { AdminExperienceStatus } from "./experiences-admin.schema";

/** One row of the admin list. */
export type AdminExperienceRow = {
  id: string;
  slug: string;
  title: string;
  location: string;
  status: AdminExperienceStatus;
  packageCount: number;
  /** Cheapest price, in INR. */
  fromPrice: number;
  updatedAt: string;
  updatedBy: string | null;
};

/** One experience, for the edit screen. */
export type AdminExperience = {
  id: string;
  slug: string;
  status: AdminExperienceStatus;
  experience: Experience;
  /** Send back on save; a save is refused if the record changed since. */
  version: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
};
