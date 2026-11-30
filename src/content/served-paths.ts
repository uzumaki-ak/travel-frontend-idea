/**
 * Which original URLs this app serves (everything else still lives on the
 * WordPress site). Kept free of server-only imports so both the route resolver
 * and `src/proxy.ts` can use it. Add a path group here when its pages are rebuilt.
 */
import cabBooking from "./cab-booking/data.json";
import cabIndex from "./cabs/index.json";
import tourArchive from "./tour-archive.json";
import meghalaya from "./destinations/data/meghalaya.json";
import { attractionPath, destinationPath, destinationSectionPath, destinationSlugs, liveDestinationSections } from "./destinations/slugs";
import { experiencePath, experienceSlugs } from "./experiences/slugs";
import pageIndex from "./pages/index.json";
import tourIndex from "./tours/index.json";

const archivePages = Array.from({ length: Math.max(0, tourArchive.lastPagedUrl - 1) }, (_, i) => `/tours/page/${i + 2}/`);

export const servedPaths: ReadonlySet<string> = new Set<string>([
  "/",
  "/tours/",
  ...archivePages,
  ...tourIndex.tours.map((t) => `/tours/${t.slug}/`),
  "/cars/",
  "/cab-search/",
  "/taxi-packages/",
  ...cabBooking.packages.map((p) => `/taxi-packages/${p.slug}/`),
  ...cabIndex.slugs.map((s) => `/cars/${s}/`),
  ...experienceSlugs.map(experiencePath),
  ...destinationSlugs.map(destinationPath),
  ...destinationSlugs.flatMap((slug) => liveDestinationSections.map((s) => destinationSectionPath(slug, s))),
  ...meghalaya.attractions.map((a) => attractionPath(meghalaya.slug, a.slug)),
  // Every remaining page of the old site (guides, package lists, taxi pages, about/contact/legal, /places/).
  ...pageIndex.pages.map((p) => p.url),
]);

export const isServedPath = (path: string) => servedPaths.has(path);
