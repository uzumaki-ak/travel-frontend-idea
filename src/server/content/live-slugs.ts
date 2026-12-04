/**
 * For src/proxy.ts only: is this a published content page?
 *
 * The proxy never touches the database (by design, see proxy.ts), so it asks this
 * app's own /api/content/live-slugs/ route and keeps the answer in memory for
 * REFRESH_MS. After that a fresh one loads in the background; a request waits for
 * it only when the old answer would be "not found".
 *
 * So a page published in the admin is reachable at once, and an unpublished one
 * gets its 404 here within about REFRESH_MS (the page itself already answers 404
 * before that). If the lists can't be read (app starting, database
 * down), every slug counts as known: the page itself then decides (it shows the
 * not-found page if the record doesn't exist), which is better than 404-ing real
 * pages.
 *
 * No server-only imports: the proxy is bundled apart from the app.
 */

type LiveSlugs = { experiences: ReadonlySet<string> };
type Kind = keyof LiveSlugs;

const REFRESH_MS = 15_000;
const FETCH_TIMEOUT_MS = 3_000;

const store = globalThis as typeof globalThis & {
  __kajaawaLiveSlugs?: { at: number; slugs: LiveSlugs | null; loading: Promise<void> | null };
};
const state = (store.__kajaawaLiveSlugs ??= { at: 0, slugs: null, loading: null });

/**
 * True when `slug` is published, or when that can't be known right now.
 * `origin` is this app's own internal address (see proxy.ts for why plain http).
 */
export async function isLiveSlug(kind: Kind, slug: string, origin: string): Promise<boolean> {
  const stale = Date.now() - state.at > REFRESH_MS;
  if (stale && !state.loading) state.loading = load(origin);
  // Wait for the fresh answer only when the old one would say "not found" (or there is
  // none yet): a page published a moment ago must never get a false 404. A page
  // unpublished a moment ago may pass for a few seconds; its page then answers 404 itself.
  const known = state.slugs?.[kind].has(slug);
  if (!known && state.loading) await state.loading;
  return state.slugs ? state.slugs[kind].has(slug) : true;
}

async function load(origin: string): Promise<void> {
  try {
    const res = await fetch(new URL("/api/content/live-slugs/", origin), {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { experiences?: unknown };
    if (!Array.isArray(body.experiences)) throw new Error("Unexpected answer");
    state.slugs = { experiences: new Set(body.experiences.filter((s): s is string => typeof s === "string")) };
    state.at = Date.now();
  } catch (error) {
    // Keep the last good answer (or none); try again on the next request after a short pause.
    console.error("[proxy] Could not read the live content slugs:", error);
    state.at = Date.now() - REFRESH_MS + 2_000;
  } finally {
    state.loading = null;
  }
}
