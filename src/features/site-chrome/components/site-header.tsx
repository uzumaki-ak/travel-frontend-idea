import Image from "next/image";
import Link from "next/link";
import { resolveSitePath } from "@/content/routes";
import { home } from "@/content/home";
import { HeaderShell } from "./header-shell";

export function SiteHeader({ section }: { section: string }) {
  const { nav, brand } = home;

  return (
    <HeaderShell>
      <div className="wrap flex h-(--header-h) items-center justify-between gap-6">
        <Link href="/" aria-label={`${brand.name} home`} className="shrink-0">
          <Image src={brand.logo} alt={brand.name} width={300} height={59} preload className="h-auto w-28 sm:w-32" />
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-6">
          <ul className="flex items-center gap-1 sm:gap-6">
            {nav.map((item) => (
              <li key={item.href}>
                <a
                  href={resolveSitePath(item.href)}
                  aria-current={item.href === section ? (section === "/" ? "page" : "true") : undefined}
                  className="relative px-2 py-2 font-display text-[0.95rem] font-medium after:absolute after:inset-x-2 after:bottom-1 after:h-px after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-500 after:ease-out-expo hover:after:scale-x-100 aria-[current]:after:scale-x-100"
                >
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </HeaderShell>
  );
}
