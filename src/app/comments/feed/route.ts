import { rss } from "@/features/pages/server/rss";

/** /comments/feed/: kept from the old WordPress site (no comments here, so it is empty). */
export async function GET() {
  return rss("comments");
}
