import "server-only";
import type { EmailMessage } from "../send-email";
import { FOOTER, formatDay, formatReceived, linkRow, phoneLinks, renderEmail, row, siteLink, type Row } from "./layout";

/** What the admin needs to know about a new general or tour enquiry. */
export type EnquiryEmailData = {
  id: string;
  name: string;
  email: string;
  phone: string;
  /** YYYY-MM-DD */
  travelDate: string;
  adults: number;
  children: number;
  message: string;
  tourSlug?: string;
  tourTitle?: string;
  receivedAt: Date;
};

/** Email to the admin about a new enquiry (general or tour query form). */
export function enquiryEmail(e: EnquiryEmailData): EmailMessage {
  const phone = phoneLinks(e.phone);
  const travellers = `${e.adults} adult${e.adults === 1 ? "" : "s"}${e.children ? `, ${e.children} child${e.children === 1 ? "" : "ren"}` : ""}`;

  const rows: Row[] = [
    row("Name", e.name),
    linkRow("Phone", e.phone, phone.tel),
    linkRow("WhatsApp", "Open chat", phone.whatsapp),
    linkRow("Email", e.email, `mailto:${e.email}`),
    row("Travel date", formatDay(e.travelDate)),
    row("Travellers", travellers),
    ...(e.tourSlug && e.tourTitle ? [linkRow("Tour", e.tourTitle, siteLink(`/tours/${e.tourSlug}/`))] : []),
    row("Message", e.message),
    row("Received", formatReceived(e.receivedAt)),
    row("Enquiry id", e.id),
  ];

  const { html, text } = renderEmail({
    heading: "New enquiry",
    intro: e.tourTitle ? `${e.name} asked about ${e.tourTitle}.` : `${e.name} sent a query from the website.`,
    rows,
    footer: FOOTER,
  });

  return {
    subject: e.tourTitle ? `New enquiry: ${e.tourTitle} – ${e.name}` : `New enquiry from ${e.name}`,
    html,
    text,
  };
}
