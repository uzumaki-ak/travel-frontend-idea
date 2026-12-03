import "server-only";
import { siteConfig } from "@/config/site";
import { getLegacyPage, legacyPageUrls } from "@/content/pages";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** RSS 2.0, the same channel the old WordPress feed had ("Kajaawa" / "Enjoy Travel"). */
export async function rss(kind: "posts" | "comments") {
  const self = `${siteConfig.url}${kind === "posts" ? "/feed/" : "/comments/feed/"}`;
  const items =
    kind === "posts"
      ? await Promise.all(
          legacyPageUrls()
            .filter((u) => /^\/blog\/[^/]+\/$/.test(u))
            .map(async (u) => {
              const page = await getLegacyPage(u);
              const title = page?.blocks.find((b) => b.type === "heading" && b.level === 1);
              const name = title && title.type === "heading" ? title.text : (page?.seo.title ?? u);
              return `<item><title>${esc(name)}</title><link>${siteConfig.url}${u}</link><guid>${siteConfig.url}${u}</guid><description>${esc(page?.seo.description ?? "")}</description></item>`;
            }),
        )
      : [];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>${kind === "posts" ? "Kajaawa" : "Comments for Kajaawa"}</title>
<atom:link href="${self}" rel="self" type="application/rss+xml" />
<link>${siteConfig.url}/</link>
<description>Enjoy Travel</description>
<language>en-US</language>
${items.join("\n")}
</channel></rss>
`;
  return new Response(body, { headers: { "content-type": "application/rss+xml; charset=UTF-8" } });
}
