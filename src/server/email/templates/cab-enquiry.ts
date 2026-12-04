import "server-only";
import type { EmailMessage } from "../send-email";
import { FOOTER, formatDay, formatReceived, linkRow, phoneLinks, renderEmail, row, siteLink, type Row } from "./layout";

/** What the admin needs to know about a new cab enquiry. */
export type CabEnquiryEmailData = {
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
  /** "+91" */
  countryCode: string;
  /** 10 digits */
  phone: string;
  /** Cab page slug it was sent from, if known. */
  page?: string;
  receivedAt: Date;
};

/** Email to the admin about a new cab enquiry (cab page form). */
export function cabEnquiryEmail(e: CabEnquiryEmailData): EmailMessage {
  const fullPhone = `${e.countryCode} ${e.phone}`;
  const phone = phoneLinks(`${e.countryCode}${e.phone}`);
  const day = formatDay(e.date);

  const rows: Row[] = [
    row("Route", `${e.pickup} → ${e.drop}`),
    row("Pickup", `${day}, ${e.time}`),
    row("Vehicle", e.vehicle),
    row("Name", e.name),
    linkRow("Phone", fullPhone, phone.tel),
    linkRow("WhatsApp", "Open chat", phone.whatsapp),
    linkRow("Email", e.email, `mailto:${e.email}`),
    ...(e.page ? [linkRow("Sent from", `/cars/${e.page}/`, siteLink(`/cars/${e.page}/`))] : []),
    row("Received", formatReceived(e.receivedAt)),
    row("Enquiry id", e.id),
  ];

  const { html, text } = renderEmail({
    heading: "New cab enquiry",
    intro: `${e.name} wants a ${e.vehicle} from ${e.pickup} to ${e.drop}.`,
    rows,
    footer: FOOTER,
  });

  return {
    subject: `New cab enquiry: ${e.pickup} → ${e.drop}, ${day} – ${e.name}`,
    html,
    text,
  };
}
