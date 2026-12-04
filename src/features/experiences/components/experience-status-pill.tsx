import { EXPERIENCE_STATUS_LABELS, type AdminExperienceStatus } from "../experiences-admin.schema";

/** Published / Draft, with a coloured dot. */
export function ExperienceStatusPill({ status }: { status: AdminExperienceStatus }) {
  return (
    <span className={`inline-flex items-center gap-2 text-[0.85rem] whitespace-nowrap ${status === "published" ? "font-medium text-ink" : "text-moss"}`}>
      <span aria-hidden="true" className={`size-2 rounded-full ${status === "published" ? "bg-mandarin shadow-[0_0_0_3px_rgb(11_160_85/0.18)]" : "bg-moss/40"}`} />
      {EXPERIENCE_STATUS_LABELS[status]}
    </span>
  );
}
