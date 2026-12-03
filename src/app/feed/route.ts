import { rss } from "@/features/pages/server/rss";

/** /feed/: the blog feed, as on the old WordPress site. */
export async function GET() {
  return rss("posts");
}
