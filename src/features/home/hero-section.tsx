import Image from "next/image";
import { home } from "@/content/home";
import { ArrowRightIcon, WhatsAppIcon } from "@/ui/icons";
import { HeroGallery } from "./hero-gallery";

/**
 * The headline is the page's own title ("Local Cabs and Hotel Service Provider
 * in Meghalaya"), set as four masked lines. The intro sequence is pure CSS
 * (see `.hero-line` / `.hero-slit` in globals.css) so it plays on first paint.
 */
const HEADLINE_LINES = [
  { text: "Local Cabs", className: "" },
  { text: "and Hotel", className: "pl-[8vw]" },
  { text: "Service Provider", className: "[font-stretch:78%]" },
  { text: "in Meghalaya", className: "text-river" },
] as const;

export function HeroSection() {
  const { hero, intro, contact, enquiry } = home;
  const [lead] = intro;

  return (
    <section aria-labelledby="hero-title" className="relative pt-[calc(var(--header-h)+3rem)] md:pt-[calc(var(--header-h)+4.5rem)]">
      <div className="wrap grid items-center gap-14 lg:grid-cols-12 lg:gap-8">
        <div className="flex flex-col gap-8 lg:col-span-7 md:gap-10">
          <h1
            id="hero-title"
            // Full width on phones/tablets; shares the row with the gallery from lg up.
            className="font-display text-hero font-bold tracking-[-0.045em] uppercase [font-variation-settings:'opsz'_96] lg:text-[clamp(3.5rem,6vw,7.75rem)]"
          >
            {HEADLINE_LINES.map((line, i) => (
              <span key={line.text} className={`hero-line ${line.className}`} style={{ "--i": i } as React.CSSProperties}>
                <span>{line.text}</span>
              </span>
            ))}
          </h1>

          <p
            className="hero-fade max-w-[34rem] text-[1.0625rem] leading-relaxed text-moss md:text-lg"
            style={{ "--delay": "650ms" } as React.CSSProperties}
          >
            {lead}
          </p>

          <div
            className="hero-fade hidden flex-wrap items-center gap-3 md:flex"
            style={{ "--delay": "780ms" } as React.CSSProperties}
          >
            <a
              href="#enquiry"
              className="group inline-flex items-center gap-3 rounded-full bg-ink py-3 pr-3 pl-6 font-display text-base font-semibold text-fog transition-colors hover:bg-river"
            >
              {enquiry.stickyButtonLabel}
              <span className="grid size-9 place-items-center rounded-full bg-mandarin text-lg text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-1">
                <ArrowRightIcon />
              </span>
            </a>
            <a
              href={contact.whatsapp.href}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-2.5 rounded-full border border-ink/20 px-5 py-3.5 text-[0.95rem] transition-colors hover:border-ink"
            >
              <WhatsAppIcon className="text-lg" />
              <span className="text-moss">{contact.whatsapp.label}</span>
              <span className="font-mono text-[0.8rem] tabular-nums">{contact.whatsapp.value}</span>
            </a>
          </div>
        </div>

        <div className="lg:col-span-5">
          <HeroGallery />
        </div>
      </div>

      {/* Phones: a banner that opens the enquiry popup, in place of the panorama. */}
      <div className="wrap mt-12 md:hidden">
        <a href="#enquiry" className="group flex items-center justify-between gap-4 rounded-xl bg-river p-5 text-fog">
          <span className="flex flex-col gap-1">
            <span className="font-display text-[1.2rem] leading-tight font-bold tracking-[-0.02em]">Couldn&apos;t find what you&apos;re looking for?</span>
            <span className="text-[0.88rem] text-fog/75">Tell us your plan and we&apos;ll call you back.</span>
          </span>
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-mandarin text-ink transition-transform duration-500 ease-out-expo group-hover:translate-x-1">
            <ArrowRightIcon />
          </span>
        </a>
      </div>

      {/* Panorama (tablet up): opens from a slit on load (CSS), then widens to full bleed on scroll (GSAP). */}
      <figure className="relative mt-14 hidden md:mt-20 md:block">
        <div
          data-motion="panorama"
          className="relative overflow-clip [clip-path:inset(0_var(--gutter-x)_0_var(--gutter-x)_round_28px)]"
        >
          <div className="hero-slit relative aspect-[4/3] w-full sm:aspect-[16/7] lg:aspect-[16/5.5]">
            <Image
              src={hero.src}
              alt={hero.alt}
              fill
              preload
              sizes="100vw"
              className="object-cover will-change-transform"
            />
            {/* Bottom edge: a soft blur that fades into the page, no hard line. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 backdrop-blur-md [mask-image:linear-gradient(to_bottom,transparent,black_75%)]" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-b from-transparent to-fog/70" />
          </div>
        </div>
        <figcaption className="wrap mt-4 flex items-center justify-between label text-moss">
          <span>{hero.alt}</span>
          <span aria-hidden="true">↓</span>
        </figcaption>
      </figure>
    </section>
  );
}
