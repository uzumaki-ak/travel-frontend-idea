"use client";

/**
 * Status (New / Contacted / Closed) and a private team note for one enquiry, tour
 * or cab. Saves only what changed with PATCH to `endpoint`. Users who may only
 * view see the same information read-only.
 */
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { errorBox, primaryButton, spinner, successBox } from "@/features/admin-shell/components/ui";
import type { ApiBody } from "@/server/utils/api-response";
import { CheckIcon } from "@/ui/icons";
import { ADMIN_NOTE_MAX, ENQUIRY_STATUS_LABELS, ENQUIRY_STATUS_LIST, type EnquiryStatus } from "../enquiry-admin.schema";
import { StatusPill } from "./status-pill";

type Status = { kind: "idle" } | { kind: "saving" } | { kind: "saved"; message: string } | { kind: "failed"; message: string };

const HINTS: Record<EnquiryStatus, string> = {
  new: "Nobody has replied yet.",
  contacted: "Someone has called, messaged or emailed them.",
  closed: "Booked, not interested, or no reply. Nothing left to do.",
};

export function EnquiryStatusEditor({
  endpoint,
  status: savedStatus,
  adminNote: savedNote,
  canEdit,
}: {
  endpoint: string;
  status: EnquiryStatus;
  adminNote: string;
  canEdit: boolean;
}) {
  const uid = useId();
  const router = useRouter();
  const [status, setStatus] = useState<EnquiryStatus>(savedStatus);
  const [note, setNote] = useState(savedNote);
  const [saved, setSaved] = useState({ status: savedStatus, note: savedNote });
  const [state, setState] = useState<Status>({ kind: "idle" });

  if (!canEdit) {
    return (
      <div className="flex flex-col gap-5">
        <div>
          <p className="label text-moss">Status</p>
          <div className="mt-2">
            <StatusPill status={savedStatus} />
          </div>
        </div>
        <div>
          <p className="label text-moss">Team note</p>
          <p className="mt-2 whitespace-pre-wrap text-[0.95rem]">{savedNote || <span className="text-moss">No note.</span>}</p>
        </div>
        <p className="text-[0.85rem] text-moss">You can view enquiries but not change them. Ask an admin for edit access.</p>
      </div>
    );
  }

  const dirty = status !== saved.status || note.trim() !== saved.note;

  const save = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (state.kind === "saving") return;
    if (!dirty) {
      setState({ kind: "saved", message: "Nothing to save: no changes." });
      return;
    }
    const body: Record<string, string> = {};
    if (status !== saved.status) body.status = status;
    if (note.trim() !== saved.note) body.adminNote = note;

    setState({ kind: "saving" });
    try {
      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      const reply = (await res.json()) as ApiBody<{ status: EnquiryStatus; adminNote: string }>;
      if (!reply.ok) {
        if (reply.error.code === "UNAUTHORIZED") window.location.assign(ADMIN_PATHS.login);
        setState({ kind: "failed", message: reply.error.fields?.adminNote ?? reply.error.fields?.status ?? reply.error.message });
        return;
      }
      if (reply.data) {
        setSaved({ status: reply.data.status, note: reply.data.adminNote });
        setStatus(reply.data.status);
        setNote(reply.data.adminNote);
      }
      setState({ kind: "saved", message: "Saved." });
      router.refresh();
    } catch {
      setState({ kind: "failed", message: "Couldn't reach the server. Nothing was saved. Try again." });
    }
  };

  const saving = state.kind === "saving";

  return (
    <form onSubmit={save} noValidate className="flex flex-col gap-6">
      <fieldset disabled={saving}>
        <legend className="label mb-3 text-moss">Status</legend>
        <div role="radiogroup" className="grid grid-cols-3 gap-1 rounded-xl bg-fog p-1">
          {ENQUIRY_STATUS_LIST.map((s) => {
            const checked = status === s;
            return (
              <label
                key={s}
                className={`cursor-pointer rounded-lg px-2 py-2 text-center text-[0.9rem] transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-mandarin ${
                  checked ? "bg-river font-medium text-cloud" : "text-moss hover:text-ink"
                }`}
              >
                <input
                  type="radio"
                  name={`${uid}-status`}
                  value={s}
                  checked={checked}
                  onChange={() => {
                    setStatus(s);
                    if (state.kind !== "saving") setState({ kind: "idle" });
                  }}
                  className="sr-only"
                />
                {ENQUIRY_STATUS_LABELS[s]}
              </label>
            );
          })}
        </div>
        <p className="mt-2 text-[0.85rem] text-moss">{HINTS[status]}</p>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${uid}-note`} className="label text-moss">
          Team note
        </label>
        <textarea
          id={`${uid}-note`}
          value={note}
          onChange={(e) => {
            setNote(e.target.value);
            if (state.kind !== "saving") setState({ kind: "idle" });
          }}
          disabled={saving}
          rows={5}
          maxLength={ADMIN_NOTE_MAX}
          placeholder="Only staff see this. e.g. Called on 5 Dec, sending a quote for 3 nights."
          className="w-full resize-y rounded-xl border border-ink/15 bg-white px-4 py-3 text-[0.95rem] leading-relaxed outline-none transition-[border-color,box-shadow] placeholder:text-moss/60 hover:border-ink/30 focus:border-river focus:shadow-[0_0_0_3px_rgb(11_160_85/0.18)] disabled:opacity-60"
        />
        <p className="text-right font-mono text-[0.72rem] text-moss">
          {note.length} / {ADMIN_NOTE_MAX}
        </p>
      </div>

      <div role="status" aria-live="polite" className="empty:hidden">
        {state.kind === "failed" ? <p className={errorBox}>{state.message}</p> : null}
        {state.kind === "saved" ? (
          <p className={`${successBox} flex items-center gap-2`}>
            <CheckIcon className="shrink-0" />
            {state.message}
          </p>
        ) : null}
      </div>

      <button type="submit" disabled={saving || !dirty} className={`${primaryButton} w-full`}>
        {saving ? <span aria-hidden="true" className={spinner} /> : null}
        {saving ? "Saving…" : dirty ? "Save changes" : "No changes to save"}
      </button>
    </form>
  );
}
