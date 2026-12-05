import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

/** /robots.txt: everything open to crawlers except internal endpoints and the admin. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/cab-search/", "/admin/", "/wp-admin/"] }],
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
