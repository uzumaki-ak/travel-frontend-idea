import { card } from "@/features/admin-shell/components/ui";
import type { SessionUser } from "@/features/auth/server/auth.service";
import type { AuditTargetType } from "../audit.types";
import { auditFor } from "../server/audit.service";
import { AuditTimeline } from "./audit-timeline";

/** "History" card on a record's page: its last 30 changes. Server component. */
export async function HistoryPanel({ user, type, id }: { user: SessionUser; type: AuditTargetType; id: string }) {
  const entries = await auditFor(user, type, id);
  return (
    <section aria-labelledby={`history-${id}`} className={`${card} p-6`}>
      <h2 id={`history-${id}`} className="label mb-4 text-moss">
        History
      </h2>
      <AuditTimeline entries={entries} emptyText="No changes yet. Changes to the status, note or details will be listed here." />
    </section>
  );
}
