import type { ApiBody } from "@/server/utils/api-response";


//  The reply both enquiry forms read. Same shape as every other API. 
export type EnquiryResponse = ApiBody;

/** A tour/general enquiry as the admin sees it. Dates are ISO strings. */
export type AdminEnquiry = {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD */
  travelDate: string;
  adults: number;
  children: number;
  message: string;
  tourSlug: string | null;
  tourTitle: string | null;
  status: "new" | "contacted" | "closed";
  adminNote: string;
  createdAt: string;
  updatedAt: string;
};
