import { buildSearchIndex } from "@/features/search/search-index";

/** The site search's list of pages. Built with the site; the search drawer loads it on first open. */
export async function GET() {
  return Response.json(await buildSearchIndex(), {
    headers: { "cache-control": "public, max-age=3600" },
  });
}
