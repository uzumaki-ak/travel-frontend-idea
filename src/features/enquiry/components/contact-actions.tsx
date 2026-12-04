import { MailIcon, PhoneIcon, WhatsAppIcon } from "@/ui/icons";

/**
 * Call / WhatsApp / Email buttons for an enquiry. `phone` may hold spaces, dashes
 * or a leading +; a plain 10-digit number is taken as Indian (+91), like the forms.
 */
export function ContactActions({ phone, email, subject }: { phone: string; email: string; subject: string }) {
  const digits = phone.replace(/\D/g, "");
  const full = digits.length === 10 ? `91${digits}` : digits;
  const btn =
    "inline-flex h-10 items-center gap-2 rounded-xl border border-ink/15 bg-white px-3.5 text-[0.9rem] font-medium transition-colors hover:border-ink/35";
  return (
    <div className="flex flex-wrap gap-2">
      <a href={`tel:+${full}`} className={btn}>
        <PhoneIcon /> Call
      </a>
      <a href={`https://wa.me/${full}`} target="_blank" rel="noopener noreferrer" className={btn}>
        <WhatsAppIcon /> WhatsApp
      </a>
      <a href={`mailto:${email}?subject=${encodeURIComponent(subject)}`} className={btn}>
        <MailIcon /> Email
      </a>
    </div>
  );
}
