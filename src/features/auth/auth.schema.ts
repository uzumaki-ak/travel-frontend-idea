/**
 * Admin login and change-password forms, shared by the browser (instant feedback)
 * and the server (the real gate). Uses `zod/mini` because it ships to the browser.
 */
import * as z from "zod/mini";

/** Rules for a NEW password (change password, staff temporary passwords). */
export const PASSWORD_LIMITS = { min: 12, max: 128 } as const;

const email = z.pipe(
  z.string().check(z.trim(), z.toLowerCase(), z.maxLength(254, "Enter a valid email address.")),
  z.email("Enter a valid email address."),
);

/**
 * Login only checks that something was typed. The length rules apply to new
 * passwords; an old password that breaks them must still be able to log in.
 */
const anyPassword = z.string().check(z.minLength(1, "Enter your password."), z.maxLength(PASSWORD_LIMITS.max, "Wrong email or password."));

export const newPasswordSchema = z
  .string()
  .check(
    z.minLength(PASSWORD_LIMITS.min, `Use at least ${PASSWORD_LIMITS.min} characters.`),
    z.maxLength(PASSWORD_LIMITS.max, `Use at most ${PASSWORD_LIMITS.max} characters.`),
    z.refine((v: string) => v.trim().length === v.length, "Don't start or end with a space."),
  );

export const loginSchema = z.object({
  email,
  password: anyPassword,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().check(z.minLength(1, "Enter your current password."), z.maxLength(PASSWORD_LIMITS.max, "Your current password is wrong.")),
    newPassword: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .check(
    z.refine((v) => v.newPassword === v.confirmPassword, { message: "The two new passwords don't match.", path: ["confirmPassword"] }),
    z.refine((v) => v.newPassword !== v.currentPassword, { message: "Choose a password you haven't been using.", path: ["newPassword"] }),
  );

export type LoginInput = z.input<typeof loginSchema>;
export type ChangePasswordInput = z.input<typeof changePasswordSchema>;
export type LoginField = keyof LoginInput;
export type ChangePasswordField = keyof ChangePasswordInput;

/** Maps validation issues to one message per field (the first one wins). */
export function authFieldErrors<F extends string>(error: z.core.$ZodError): Partial<Record<F, string>> {
  const out: Partial<Record<F, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0] as F | undefined;
    if (key && !(key in out)) out[key] = issue.message;
  }
  return out;
}
