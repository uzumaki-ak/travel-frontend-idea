/**
 * Shared class names for admin forms and buttons, so every admin screen looks the
 * same. Plain strings (no component library): the site's own colour tokens only.
 */

export const card = "rounded-2xl border border-ink/10 bg-white";

export const labelClass = "text-[0.9rem] font-medium";

export const inputClass = (invalid = false) =>
  `h-12 w-full rounded-xl border bg-white px-4 text-[1rem] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-moss/60 focus:border-river focus:shadow-[0_0_0_3px_rgb(11_160_85/0.18)] disabled:cursor-not-allowed disabled:bg-fog disabled:text-moss ${
    invalid ? "border-alert/60" : "border-ink/15 hover:border-ink/30"
  }`;

const buttonBase =
  "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-[0.95rem] font-semibold transition-[transform,background-color,opacity,border-color] disabled:cursor-not-allowed disabled:opacity-60";

/** The one main action on a screen. */
export const primaryButton = `${buttonBase} bg-mandarin font-display text-ink hover:-translate-y-0.5 disabled:translate-y-0`;

/** Secondary actions: outline. */
export const secondaryButton = `${buttonBase} border border-ink/15 bg-white text-ink hover:border-ink/35`;

/** Actions that lock someone out (deactivate). */
export const dangerButton = `${buttonBase} border border-alert/30 bg-white text-alert hover:border-alert/60 hover:bg-alert/[0.04]`;

export const errorBox = "rounded-xl border border-alert/25 bg-alert/[0.06] px-4 py-3 text-[0.92rem] text-alert";
export const successBox = "rounded-xl border border-mandarin/30 bg-mandarin/10 px-4 py-3 text-[0.92rem] text-river";

/** Small spinning ring for buttons that are waiting. */
export const spinner = "size-4 animate-spin rounded-full border-2 border-current/25 border-t-current";
