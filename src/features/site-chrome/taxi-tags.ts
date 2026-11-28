import { home } from "@/content/home";
import { resolveSitePath } from "@/content/routes";

/**
 * The taxi-service links (they used to sit in the footer). Pages add them to
 * their tag block, so a page can show them or leave them out.
 */
export const taxiTagGroup = () => ({
  title: home.footer.taxiService.title,
  links: home.footer.taxiService.links.map((l) => ({ label: l.label, href: resolveSitePath(l.href) })),
});
