import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";
import { servedPaths } from "@/content/served-paths";

/**
 * /sitemap.xml: every page the old site listed, at the same URLs. The old Yoast
 * sitemaps (/sitemap_index.xml, /page-sitemap.xml, …) 301 here (src/proxy.ts).
 * Sample pages that are not indexed yet (destinations, experiences, the cab
 * search and taxi packages) are left out.
 */
const NOT_INDEXED = /^\/(destinations|experiences|cab-search|taxi-packages)\//;

export default function sitemap(): MetadataRoute.Sitemap {
  return [...servedPaths]
    .filter((path) => !NOT_INDEXED.test(path))
    .sort()
    .map((path) => ({ url: `${siteConfig.url}${path}` }));
}
