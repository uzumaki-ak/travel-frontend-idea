import Link from "next/link";
import { ADMIN_PATHS } from "@/config/admin";
import { BUSINESS_TIME_ZONE } from "@/ui/business-date";
import { ArrowRightIcon, CarIcon, MailIcon } from "@/ui/icons";

type Counts = { new: number; total: number } | null;

/** The dashboard's content. Data comes from the page; this only draws it. */
export function Dashboard({ name, enquiries, cabEnquiries, now }: { name: string; enquiries: Counts; cabEnquiries: Counts; now: Date }) {
  const firstName = name.split(/\s+/)[0] || name;
  const cards = [
    enquiries ? { key: "enquiries", label: "Tour enquiries", icon: MailIcon, counts: enquiries, href: ADMIN_PATHS.enquiries } : null,
    cabEnquiries ? { key: "cab", label: "Cab enquiries", icon: CarIcon, counts: cabEnquiries, href: ADMIN_PATHS.cabEnquiries } : null,
  ].filter((c) => c !== null);

  return (
    <div className="mx-auto max-w-6xl">
      <p className="label text-moss">{todayLabel(now)}</p>
      <h1 className="mt-2 font-display text-[clamp(1.9rem,3.4vw,2.6rem)] leading-tight font-bold tracking-[-0.03em]">
        {greeting(now)}, {firstName}
      </h1>
      <p className="mt-2 max-w-xl text-moss">
        {cards.length
          ? "Here's what has come in from the website."
          : "You don't have access to any sections yet. Ask the site admin to give you the ones you need."}
      </p>

      {cards.length ? (
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map(({ key, label, icon: Icon, counts, href }) => (
            <li key={key} className="group relative overflow-clip rounded-2xl border border-ink/10 bg-white p-6 transition-[border-color,translate] hover:-translate-y-0.5 hover:border-ink/25">
              <div className="flex items-center gap-3 text-moss">
                <span className="grid size-9 place-items-center rounded-xl bg-fog text-[1.1rem] text-river">
                  <Icon />
                </span>
                <Link href={href} className="text-[0.95rem] font-medium text-ink after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:rounded-2xl focus-visible:after:outline-2 focus-visible:after:outline-mandarin">
                  {label}
                </Link>
              </div>
              <p className="mt-6 flex items-baseline gap-3">
                <span className="font-display text-[3rem] leading-none font-bold tracking-[-0.04em] tabular-nums">{counts.new}</span>
                <span className="text-moss">new</span>
              </p>
              <p className="mt-2 flex items-center justify-between font-mono text-[0.78rem] text-moss">
                {counts.total} in total
                <span className="inline-flex items-center gap-1 font-sans text-[0.85rem] text-river opacity-0 transition-opacity group-hover:opacity-100">
                  Open <ArrowRightIcon />
                </span>
              </p>
              {counts.new > 0 ? <span aria-hidden="true" className="absolute top-6 right-6 size-2.5 rounded-full bg-mandarin shadow-[0_0_0_4px_rgb(11_160_85/0.15)]" /> : null}
            </li>
          ))}
        </ul>
      ) : null}

      <section aria-labelledby="coming-next" className="mt-12 rounded-2xl border border-dashed border-ink/15 p-6">
        <h2 id="coming-next" className="font-display text-[1.15rem] font-semibold">
          Being added to the admin
        </h2>
        <ul className="mt-4 grid gap-3 text-[0.95rem] text-moss sm:grid-cols-2">
          <li>Editing destinations</li>
          <li>Editing tours</li>
          <li>Editing cab pages and other pages</li>
          <li>Uploading photos</li>
        </ul>
      </section>
    </div>
  );
}

/** India time: "Good morning" before 12, "Good afternoon" before 17, then "Good evening". */
function greeting(now: Date): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: BUSINESS_TIME_ZONE }).format(now));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Friday, 4 December" in India time. */
function todayLabel(now: Date): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: BUSINESS_TIME_ZONE }).format(now);
}
