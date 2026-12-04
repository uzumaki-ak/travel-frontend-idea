"use client";

/**
 * The admin's own "Are you sure?" popup, instead of the browser's plain
 * window.confirm(). Wrap a screen in <ConfirmProvider>, then:
 *
 *   const confirm = useConfirm();
 *   if (await confirm({ title: "Remove this package?", confirmLabel: "Remove", danger: true })) …
 *
 * Esc, the Cancel button and clicking outside all answer "no".
 */
import * as Dialog from "@radix-ui/react-dialog";
import { createContext, use, useCallback, useRef, useState } from "react";
import { dangerButton, primaryButton, secondaryButton } from "./ui";

type Ask = {
  title: string;
  text?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Red confirm button (removing or losing something). */
  danger?: boolean;
};

type Confirm = (ask: Ask) => Promise<boolean>;

const ConfirmContext = createContext<Confirm | null>(null);

export function useConfirm(): Confirm {
  const confirm = use(ConfirmContext);
  if (!confirm) throw new Error("useConfirm() must be inside <ConfirmProvider>.");
  return confirm;
}

export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const answer = useRef<((yes: boolean) => void) | null>(null);

  const confirm = useCallback<Confirm>(
    (next) =>
      new Promise<boolean>((resolve) => {
        answer.current?.(false); // a previous question still open counts as "no"
        answer.current = resolve;
        setAsk(next);
      }),
    [],
  );

  const close = (yes: boolean) => {
    answer.current?.(yes);
    answer.current = null;
    setAsk(null);
  };

  return (
    <ConfirmContext value={confirm}>
      {children}
      <Dialog.Root open={ask !== null} onOpenChange={(open) => !open && close(false)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[70] bg-river-deep/50 backdrop-blur-[2px] motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]" />
          <Dialog.Content
            className="fixed top-1/2 left-1/2 z-[71] w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-ink/10 bg-white p-6 shadow-[0_30px_80px_-30px_rgb(8_44_41/0.55)] outline-none motion-safe:animate-[fade-in_0.2s_var(--ease-out-expo)]"
            aria-describedby={ask?.text ? "confirm-text" : undefined}
          >
            <Dialog.Title className="font-display text-[1.2rem] font-semibold tracking-[-0.01em]">{ask?.title}</Dialog.Title>
            {ask?.text ? (
              <Dialog.Description id="confirm-text" className="mt-2 text-[0.95rem] text-moss">
                {ask.text}
              </Dialog.Description>
            ) : null}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={() => close(false)} className={secondaryButton}>
                {ask?.cancelLabel ?? "Cancel"}
              </button>
              <button type="button" onClick={() => close(true)} className={ask?.danger ? dangerButton : primaryButton} autoFocus>
                {ask?.confirmLabel ?? "OK"}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </ConfirmContext>
  );
}
