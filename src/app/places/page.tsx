import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLegacyPage } from "@/content/pages";
import { legacyMetadata } from "@/features/pages/server/legacy-metadata";
import { LegacyPageView } from "@/features/pages/components/legacy-page-view";

/** /places/: the old site's places archive. */
export async function generateMetadata(): Promise<Metadata> {
  const page = await getLegacyPage("/places/");
  return page ? legacyMetadata(page) : {};
}

export default async function PlacesArchiveRoute() {
  const page = await getLegacyPage("/places/");
  if (!page) notFound();
  return <LegacyPageView page={page} />;
}
