"use client";

/**
 * Shows a new temporary password ONCE, after adding someone or resetting their
 * password. The server keeps only its hash, so it can't be shown again.
 * Offers the password alone, or a ready-to-send message with the login link.
 */
import { useState } from "react";
import { ADMIN_PATHS } from "@/config/admin";
import { CheckIcon, KeyIcon } from "@/ui/icons";

export function TemporaryPassword({ name, email, password, title }: { name: string; email: string; password: string; title: string }) {
  const [copied, setCopied] = useState<"password" | "message" | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);

  const message = () =>
    [
      `Hi ${name.split(/\s+/)[0] || name},`,
      "",
      "Your Kajaawa admin login:",
      `Link: ${window.location.origin}${ADMIN_PATHS.login}`,
      `Email: ${email}`,
      `Temporary password: ${password}`,
      "",
      "You'll be asked to choose your own password when you log in.",
    ].join("\n");

  const copy = async (what: "password" | "message") => {
    try {
      await navigator.clipboard.writeText(what === "password" ? password : message());
      setCopied(what);
      setCopyFailed(false);
      setTimeout(() => setCopied((c) => (c === what ? null : c)), 2500);
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <div className="rounded-2xl border border-mandarin/35 bg-mandarin/[0.07] p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-mandarin text-[1.2rem] text-ink">
          <KeyIcon />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[1.15rem] font-semibold">{title}</p>
          <p className="mt-1 text-[0.92rem] text-ink/75">
            Send this to {name} privately. <strong className="font-semibold">It won&apos;t be shown again.</strong> They must change it when they log in.
          </p>
        </div>
      </div>

      <p className="mt-5 rounded-xl border border-ink/10 bg-white px-4 py-4 text-center font-mono text-[1.35rem] tracking-[0.04em] select-all sm:text-[1.5rem]" aria-label="Temporary password">
        {password}
      </p>

      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" onClick={() => copy("password")} className="inline-flex h-10 items-center gap-2 rounded-xl bg-river px-4 text-[0.9rem] font-semibold text-cloud hover:bg-river-deep">
          {copied === "password" ? <CheckIcon /> : null}
          {copied === "password" ? "Copied" : "Copy password"}
        </button>
        <button
          type="button"
          onClick={() => copy("message")}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-ink/15 bg-white px-4 text-[0.9rem] font-semibold hover:border-ink/35"
        >
          {copied === "message" ? <CheckIcon /> : null}
          {copied === "message" ? "Copied" : "Copy login message"}
        </button>
      </div>
      <p role="status" aria-live="polite" className="mt-2 min-h-5 text-[0.82rem] text-moss">
        {copyFailed ? "Couldn't copy here. Select the password above and copy it by hand." : copied === "message" ? "Includes the login link, their email and this password." : ""}
      </p>
    </div>
  );
}
