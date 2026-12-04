/** A cab enquiry as the admin sees it. Dates are ISO strings. */
export type AdminCabEnquiry = {
  id: string;
  pickup: string;
  drop: string;
  /** YYYY-MM-DD */
  date: string;
  /** "08:15 AM" */
  time: string;
  vehicle: string;
  name: string;
  email: string;
  countryCode: string;
  phone: string;
  page: string | null;
  status: "new" | "contacted" | "closed";
  adminNote: string;
  createdAt: string;
  updatedAt: string;
};
