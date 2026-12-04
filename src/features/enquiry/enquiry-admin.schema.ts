/**
 * What staff can change on an enquiry (tour or cab) in the admin: its status and
 * a private note. Shared by the browser and the API. Uses `zod/mini`.
 */
import * as z from "zod/mini";

/** The same three steps for tour and cab enquiries. */
export const ENQUIRY_STATUS_LIST = ["new", "contacted", "closed"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUS_LIST)[number];

export const ENQUIRY_STATUS_LABELS: Record<EnquiryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  closed: "Closed",
};

export const ADMIN_NOTE_MAX = 2000;

/** Change the status and/or the note; at least one. An empty note clears it. */
export const updateEnquiryAdminSchema = z
  .object({
    status: z.optional(z.enum(ENQUIRY_STATUS_LIST, "Choose New, Contacted or Closed.")),
    adminNote: z.optional(z.string().check(z.trim(), z.maxLength(ADMIN_NOTE_MAX, `Keep the note under ${ADMIN_NOTE_MAX} characters.`))),
  })
  .check(z.refine((v) => v.status !== undefined || v.adminNote !== undefined, "Nothing to change."));

export type UpdateEnquiryAdminInput = z.input<typeof updateEnquiryAdminSchema>;

/** One message per field; form-level issues under "form". */
export function enquiryAdminErrors(error: z.core.$ZodError): Partial<Record<"status" | "adminNote" | "form", string>> {
  const out: Partial<Record<"status" | "adminNote" | "form", string>> = {};
  for (const issue of error.issues) {
    const key = (issue.path[0] as "status" | "adminNote" | undefined) ?? "form";
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
