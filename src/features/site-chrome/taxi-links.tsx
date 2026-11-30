import { home } from "@/content/home";
import { resolveSitePath } from "@/content/routes";
import { ArrowUpRightIcon } from "@/ui/icons";

/**
 * "Our Taxi Service": the old site's footer links (Shillong Taxi Service, Shillong
 * Airport Taxi, …), kept just above the footer on the pages carried over from the
 * old site so their internal links are not lost. New pages leave it out.
 */
export function TaxiLinks() {
  const { title, links } = home.footer.taxiService;
  return (
    <nav aria-labelledby="taxi-links-title" className="border-t border-ink/10 bg-cloud py-10 md:py-12">
      <div className="wrap flex flex-col gap-5 md:flex-row md:items-center md:gap-10">
        <h2 id="taxi-links-title" className="shrink-0 font-display text-[1.15rem] font-bold tracking-[-0.01em]">
          {title}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {links.map((l) => (
            <li key={l.href}>
              <a
                href={resolveSitePath(l.href)}
                className="group inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-fog px-4 py-2 text-[0.92rem] font-medium transition-colors hover:border-river hover:text-river"
              >
                {l.label}
                <ArrowUpRightIcon className="text-[0.85em] text-moss transition-colors group-hover:text-river" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
