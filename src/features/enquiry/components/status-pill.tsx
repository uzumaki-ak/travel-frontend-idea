import { ENQUIRY_STATUS_LABELS, type EnquiryStatus } from "../enquiry-admin.schema";

const DOTS: Record<EnquiryStatus, string> = {
  new: "bg-mandarin shadow-[0_0_0_3px_rgb(11_160_85/0.18)]",
  contacted: "bg-river",
  closed: "bg-moss/40",
};

/** New / Contacted / Closed, with a coloured dot. Used for tour and cab enquiries. */
export function StatusPill({ status }: { status: EnquiryStatus }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[0.85rem] whitespace-nowrap ${status === "new" ? "font-medium text-ink" : "text-moss"}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${DOTS[status]}`} />
      {ENQUIRY_STATUS_LABELS[status]}
    </span>
  );
}
