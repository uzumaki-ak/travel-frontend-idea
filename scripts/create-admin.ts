/**
 * Creates the FIRST admin user (role "admin"), so someone can log in to <ADMIN_BASE>/.
 * Every later admin or staff member is added from the admin's Staff page.
 *
 *   npm run admin:create
 *   npm run admin:create -- --email owner@example.com --name "Owner Name"
 *
 * Asks for anything not given, then for the password twice (nothing is shown while
 * typing). For automation only: `--password-stdin` reads the password from the
 * first line of standard input instead (never put a password on the command line).
 *
 * Refuses when an admin already exists, or when the email is already used.
 * Reads MONGODB_URI and MONGODB_DB_NAME from .env.local (or .env), like the app.
 */
import { existsSync } from "node:fs";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

const NAME_MAX = 80;
const MAX_TRIES = 3;

class Refused extends Error {}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      name: { type: "string" },
      "password-stdin": { type: "boolean", default: false },
    },
  });

  // Load the same settings file as the app, before any app code reads them.
  for (const file of [".env.local", ".env"]) if (existsSync(file)) process.loadEnvFile(file);

  // App code is imported only now, after the env is loaded.
  const mongoose = (await import("mongoose")).default;
  const { connectDb, ensureIndexes } = await import("@/server/db/mongodb");
  const { hashPassword } = await import("@/server/auth/password");
  const { UserModel } = await import("@/features/auth/server/user.model");
  const { loginSchema, newPasswordSchema } = await import("@/features/auth/auth.schema");
  const { ADMIN_PATHS } = await import("@/config/admin");

  const fromStdin = values["password-stdin"];
  const ask = fromStdin ? null : createInterface({ input: stdin, output: stdout });

  try {
    // 1. Email and name (from the flags, or asked).
    const email = await askValid("Email", values.email, ask, (v) => {
      const r = loginSchema.shape.email.safeParse(v);
      return r.success ? { ok: r.data } : { error: r.error.issues[0]?.message ?? "Enter a valid email address." };
    });
    const name = await askValid("Name", values.name, ask, (v) => {
      const t = v.trim();
      return t && t.length <= NAME_MAX ? { ok: t } : { error: `Enter a name of 1 to ${NAME_MAX} characters.` };
    });

    // 2. Check the database before asking for a password.
    console.log("Connecting to MongoDB…");
    await connectDb();
    await ensureIndexes(UserModel);

    const admin = await UserModel.findOne({ role: "admin" }).select("email").lean();
    if (admin) throw new Refused(`An admin already exists (${admin.email}). Add more people from the admin's Staff page.`);
    if (await UserModel.exists({ email })) throw new Refused(`${email} is already used by another admin user.`);

    // 3. Password.
    ask?.close();
    const password = fromStdin ? await readPasswordFromStdin(newPasswordSchema) : await askNewPassword(newPasswordSchema);

    // 4. Save. The owner chose this password, so no forced change on first login.
    const now = new Date();
    try {
      await UserModel.create({
        email,
        name,
        passwordHash: await hashPassword(password),
        role: "admin",
        permissions: [],
        active: true,
        mustChangePassword: false,
        passwordChangedAt: now,
      });
    } catch (error) {
      // Someone created the same email between the check and now.
      if ((error as { code?: number }).code === 11000) throw new Refused(`${email} is already used by another admin user.`);
      throw error;
    }

    console.log(`\nAdmin created: ${name} <${email}>. Log in at ${ADMIN_PATHS.login}`);
  } finally {
    ask?.close();
    await mongoose.disconnect().catch(() => {});
  }
}

type Check<T> = (value: string) => { ok: T } | { error: string };
type SafeParser = { safeParse(v: unknown): { success: true; data: string } | { success: false; error: { issues: { message: string }[] } } };

/** Uses the flag value if given (one try), otherwise asks up to MAX_TRIES times. */
async function askValid<T>(label: string, given: string | undefined, ask: ReturnType<typeof createInterface> | null, check: Check<T>): Promise<T> {
  if (given !== undefined || !ask) {
    if (given === undefined) throw new Refused(`--${label.toLowerCase()} is required with --password-stdin.`);
    const r = check(given);
    if ("error" in r) throw new Refused(`${label}: ${r.error}`);
    return r.ok;
  }
  for (let i = 0; i < MAX_TRIES; i++) {
    const r = check(await ask.question(`${label}: `));
    if ("ok" in r) return r.ok;
    console.log(`  ${r.error}`);
  }
  throw new Refused(`No valid ${label.toLowerCase()} given.`);
}

/** Asks for the new password twice, hidden, and checks the password rules. */
async function askNewPassword(schema: SafeParser): Promise<string> {
  if (!stdin.isTTY) throw new Refused("No terminal to type the password in. Run this in a terminal, or use --password-stdin.");
  console.log("Password: at least 12 characters. Nothing is shown while you type.");
  for (let i = 0; i < MAX_TRIES; i++) {
    const first = await askHidden("Password: ");
    const r = schema.safeParse(first);
    if (!r.success) {
      console.log(`  ${r.error.issues[0]?.message ?? "Not a valid password."}`);
      continue;
    }
    if ((await askHidden("Same password again: ")) !== first) {
      console.log("  The two passwords don't match.");
      continue;
    }
    return r.data;
  }
  throw new Refused("No valid password given.");
}

/** First line of standard input, checked against the password rules. */
async function readPasswordFromStdin(schema: SafeParser): Promise<string> {
  let text = "";
  for await (const chunk of stdin) text += chunk;
  const line = text.split(/\r?\n/)[0] ?? "";
  const r = schema.safeParse(line);
  if (!r.success) throw new Refused(`Password: ${r.error.issues[0]?.message ?? "Not a valid password."}`);
  return r.data;
}

/** Reads one line from the terminal without showing it. Ctrl+C cancels. */
function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    let value = "";
    const finish = () => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n") {
          finish();
          resolve(value);
          return;
        }
        if (ch === "\u0003") {
          finish();
          reject(new Refused("Cancelled."));
          return;
        }
        if (ch === "\u007f" || ch === "\b") value = [...value].slice(0, -1).join("");
        else if (ch >= " ") value += ch; // ignore other control keys (arrows etc.)
      }
    };
    stdin.on("data", onData);
  });
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    if (error instanceof Refused) console.error(`\n${error.message}`);
    else console.error("\nCould not create the admin:", error);
    process.exit(1);
  },
);
