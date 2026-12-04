import "server-only";
import { siteConfig } from "@/config/site";
import { BUSINESS_TIME_ZONE } from "@/ui/business-date";

/**
 * Shared pieces for the email templates: escaping, a simple table layout, and
 * date and phone formatting. Plain HTML strings with inline styles, because many
 * inboxes ignore <style> tags. To move to React Email later, replace this file and
 * the templates; nothing else changes.
 */

/** Every value from a form goes through this before it is put in HTML. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** One table row. `html` is already-safe HTML (built from escaped values). */
export type Row = { label: string; html: string; text: string };

/** A row from a plain value: escaped, line breaks kept. */
export function row(label: string, value: string): Row {
  return { label, html: escapeHtml(value).replace(/\r?\n/g, "<br>"), text: value };
}

/** A row whose value is a link. */
export function linkRow(label: string, value: string, href: string): Row {
  return { label, html: `<a href="${escapeHtml(href)}" style="color:#0f5f57;">${escapeHtml(value)}</a>`, text: value };
}

/** Wraps rows in a full email: heading, table, footer. Returns HTML and plain text. */
export function renderEmail({ heading, intro, rows, footer }: { heading: string; intro: string; rows: Row[]; footer: string }) {
  const tableRows = rows
    .map(
      (r) =>
        `<tr><th align="left" valign="top" style="padding:10px 12px;border-bottom:1px solid #e4ebe9;width:34%;font-weight:600;color:#40514e;">${escapeHtml(r.label)}</th>` +
        `<td valign="top" style="padding:10px 12px;border-bottom:1px solid #e4ebe9;color:#13201e;">${r.html}</td></tr>`,
    )
    .join("");

  const html = `<!doctype html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f3f6f5;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#13201e;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:8px;">
    <tr><td style="padding:24px 24px 8px;">
      <h1 style="margin:0 0 8px;font-size:20px;color:#0f5f57;">${escapeHtml(heading)}</h1>
      <p style="margin:0;color:#40514e;">${escapeHtml(intro)}</p>
    </td></tr>
    <tr><td style="padding:16px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${tableRows}</table>
    </td></tr>
    <tr><td style="padding:8px 24px 24px;font-size:13px;color:#6b7a77;">${escapeHtml(footer)}</td></tr>
  </table>
</body>
</html>`;

  const width = Math.max(...rows.map((r) => r.label.length));
  const text = [heading, "", intro, "", ...rows.map((r) => `${r.label.padEnd(width)} : ${r.text.replace(/\r?\n/g, `\n${" ".repeat(width + 3)}`)}`), "", footer].join("\n");

  return { html, text };
}

/** "2027-01-15" → "Fri, 15 Jan 2027". */
export function formatDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).formatToParts(
    new Date(Date.UTC(y, m - 1, d)),
  );
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("weekday")}, ${part("day")} ${part("month")} ${part("year")}`;
}

/** When it was received, in India time: "4 Dec 2026, 10:38 am IST". */
export function formatReceived(at: Date): string {
  const time = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: BUSINESS_TIME_ZONE }).format(at);
  return `${time} IST`;
}

/**
 * Phone links. `phone` may hold spaces, dashes or a leading +. A plain 10-digit
 * number is taken as Indian (+91), matching the forms.
 */
export function phoneLinks(phone: string): { tel: string; whatsapp: string } {
  const digits = phone.replace(/\D/g, "");
  const full = digits.length === 10 ? `91${digits}` : digits;
  return { tel: `tel:+${full}`, whatsapp: `https://wa.me/${full}` };
}

/** Full link to a page on the public site. */
export const siteLink = (path: string) => `${siteConfig.url}${path}`;

export const FOOTER = `Sent by the ${siteConfig.name} website. Press Reply to answer the customer directly.`;
