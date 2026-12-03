import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLegacyPage } from "@/content/pages";
import { legacyMetadata } from "@/features/pages/server/legacy-metadata";
import { LegacyPageView } from "@/features/pages/components/legacy-page-view";

/** /blog/: the old site's blog page. */
export async function generateMetadata(): Promise<Metadata> {
  const page = await getLegacyPage("/blog/");
  return page ? legacyMetadata(page) : {};
}

export default async function BlogRoute() {
  const page = await getLegacyPage("/blog/");
  if (!page) notFound();
  return <LegacyPageView page={page} />;
}
