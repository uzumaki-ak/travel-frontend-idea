import type { Metadata } from "next";
import { siteConfig } from "@/config/site";
import type { LegacyPage } from "@/content/pages";

/** Same title, description, canonical and robots as the old page. */
export function legacyMetadata(page: LegacyPage): Metadata {
  const noindex = /noindex/i.test(page.seo.robots ?? "");
  return {
    title: page.seo.title,
    description: page.seo.description,
    alternates: { canonical: page.seo.canonical },
    ...(noindex && { robots: { index: false, follow: !/nofollow/i.test(page.seo.robots ?? "") } }),
    openGraph: {
      type: "article",
      url: page.seo.canonical,
      siteName: siteConfig.name,
      title: page.seo.title,
      description: page.seo.description,
      ...(page.hero && { images: [{ url: page.hero.src }] }),
      locale: "en_US",
    },
  };
}
