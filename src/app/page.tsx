import Image from "next/image";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { StatTile } from "@/components/ui";
import { HomeHeader } from "@/components/home/HomeHeader";
import { HomeIcon } from "@/components/home/HomeIcon";
import { AwardBadge, FermentTile, PathwayCard, type PathwayTone } from "@/components/home/HomeVisuals";

// Server component. The only client island is <HomeHeader> (mobile-menu toggle).
// Session is read here so the members button is right on first paint.
// force-dynamic: auth() reads cookies; declaring it up front means the try/catch
// below can never swallow Next's static-render bailout and freeze a logged-out page.
export const dynamic = "force-dynamic";

async function isSignedIn(): Promise<boolean> {
  try {
    const session = await auth();
    return !!session?.user;
  } catch {
    // DB hiccup must never take the public homepage down — fall back to "Member Login".
    return false;
  }
}

// Numbers match /bot (bot knowledge base) and the Brusaders Academy (learning modules).
const ACADEMY = { modules: 290, badges: 98, tiers: 5 };

const ferments = [
  { icon: "🍺", label: "Beer" },
  { icon: "🍯", label: "Mead" },
  { icon: "🍏", label: "Cider" },
  { icon: "🫖", label: "Kombucha" },
  { icon: "🌶️", label: "Hot sauce" },
  { icon: "🍞", label: "Sourdough" },
  { icon: "🥬", label: "Kraut" },
  { icon: "🥒", label: "Pickles" },
];

const botStats = [
  { value: "300+", label: "Yeast strains", icon: "🧫" },
  { value: "140+", label: "Hop varieties", icon: "🌿" },
  { value: "90", label: "Grains", icon: "🌾" },
  { value: "155+", label: "Science modules", icon: "🔬" },
];

const perks = ["Group buys", "Competition support", "Industry discounts", "Pro-brewery collabs"];

const pathways: { name: string; icon: string; tone: PathwayTone; tagline: string; focus: string[] }[] = [
  { name: "Technical", icon: "🔬", tone: "blue", tagline: "The science of brewing", focus: ["Water chemistry", "Fermentation science"] },
  { name: "Creative", icon: "🎨", tone: "purple", tagline: "Push the recipe", focus: ["Adjuncts", "Barrel aging", "Wild fermentation"] },
  { name: "Competition", icon: "🏅", tone: "orange", tagline: "Chase the medals", focus: ["BJCP prep", "Scoresheets", "Medal chasing"] },
];

const taplistLinks = [
  {
    tag: "Docs",
    icon: "📁",
    title: "Community Documents",
    desc: "Bylaws, officer docs, shared planning files.",
    href: "https://drive.google.com/drive/folders/0AH3fezsxCD4DUk9PVA",
  },
  {
    tag: "Learn",
    icon: "📚",
    title: "Brewing Knowledge Base",
    desc: "Process, ingredients, and technique.",
    href: "https://drive.google.com/drive/folders/1VPpxxr5sz-cREJiWNC7fRq46N7tewWC_",
  },
  {
    tag: "Recipes",
    icon: "📜",
    title: "Recipe Library",
    desc: "House recipes, medal winners, member brews.",
    href: "https://drive.google.com/drive/folders/1b-7-hMPgU6gBNqnNmIxSNROgUILW1jwc",
  },
  {
    tag: "Train",
    icon: "🎓",
    title: "Brusaders Academy (LMS)",
    desc: "Structured courses to level up your brewing.",
    href: "https://academy.wcbrusaders.com/",
  },
];

const taplistSupportingLinks = [
  { icon: "🧪", title: "Workshop Guides", desc: "Off-flavor classes, water labs, seasonal projects.", href: "https://drive.google.com/drive/folders/1_I7Po8n9d1gBCze9xphoB5cVTZrLtBhf" },
  { icon: "📝", title: "Meeting Agendas & Notes", desc: "Decisions and follow-ups from each meetup.", href: "https://drive.google.com/drive/folders/1Jysdr3jXicNqMgtFRuUBcmDG9_djtWqw" },
  { icon: "👕", title: "Buy Merch", desc: "Grab a club shirt and rep the Brusaders.", href: "https://www.paypal.com/ncp/payment/FCVUVRTUH3VH6" },
  { icon: "🎖️", title: "Master Homebrewer Program", desc: "External certification track.", href: "https://www.masterhomebrewerprogram.com/" },
  { icon: "🤝", title: "Southeastern Homebrewers Association", desc: "Regional association (SEHBA) and resources.", href: "https://www.southeasternhomebrewersassociation.com/competitions" },
];

// Subscribable club calendars (Google + iCal/webcal for Apple & Outlook)
const CLUB_CAL_ID = "club%40wcbrusaders.com";
const COMP_CAL_ID = "c_f9713ce58c0973c9d1228c2e66c0e5a276c4f4539765744f0e41bf69636194af%40group.calendar.google.com";
const calendars = [
  {
    name: "WCB Events",
    icon: "🍻",
    desc: "Meetings, workshops, club happenings",
    google: "https://calendar.google.com/calendar/render?cid=Y2x1YkB3Y2JydXNhZGVycy5jb20",
    ical: `webcal://calendar.google.com/calendar/ical/${CLUB_CAL_ID}/public/basic.ics`,
  },
  {
    name: "Competitions",
    icon: "🏅",
    desc: "Homebrew competitions and deadlines",
    google: `https://calendar.google.com/calendar/render?cid=${COMP_CAL_ID}`,
    ical: `webcal://calendar.google.com/calendar/ical/${COMP_CAL_ID}/public/basic.ics`,
  },
];
const CALENDAR_EMBED =
  `https://calendar.google.com/calendar/embed?src=${CLUB_CAL_ID}&src=${COMP_CAL_ID}` +
  "&ctz=America%2FNew_York&mode=AGENDA&showTitle=0&showNav=1&showPrint=0&showTabs=0&showCalendars=0&bgcolor=%231a1a1a";

// Footer resources
const resources = [
  { title: "Knowledge Base", href: "https://drive.google.com/drive/folders/1VPpxxr5sz-cREJiWNC7fRq46N7tewWC_" },
  { title: "Recipe Library", href: "https://drive.google.com/drive/folders/1b-7-hMPgU6gBNqnNmIxSNROgUILW1jwc" },
  { title: "Workshop Guides", href: "https://drive.google.com/drive/folders/1_I7Po8n9d1gBCze9xphoB5cVTZrLtBhf" },
  { title: "Meeting Notes", href: "https://drive.google.com/drive/folders/1Jysdr3jXicNqMgtFRuUBcmDG9_djtWqw" },
];

const sectionTitle = "text-2xl md:text-3xl font-bold";

export default async function Home() {
  const signedIn = await isSignedIn();
  const membersHref = signedIn ? "/members" : "/login";
  const membersLabel = signedIn ? "Members Area" : "Member Login";

  return (
    <div className="min-h-screen bg-background overflow-x-clip">
      <HomeHeader signedIn={signedIn} />

      <main>
        {/* ===== HERO ===== */}
        <section className="py-20 md:py-32">
          <div className="max-w-3xl mx-auto px-6 text-center">
            <p className="text-accent font-medium tracking-wide uppercase text-sm mb-6">
              Holly Springs, NC — Est. 2023
            </p>
            <h1 className="text-4xl md:text-6xl font-bold mb-6 leading-tight">More than Just Beer</h1>
            <p className="text-xl md:text-2xl text-foreground/60 mb-8 leading-relaxed max-w-2xl mx-auto">
              A homebrewing community built on education, connection, and doing things your way.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 mb-8">
              <Link
                href="/join"
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-background font-semibold px-8 py-3.5 rounded-full transition-colors"
              >
                Become a Brusader
                <HomeIcon name="arrow" className="w-4 h-4" />
              </Link>
              <Link
                href={membersHref}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 border border-accent/50 text-accent hover:bg-accent/10 font-semibold px-8 py-3.5 rounded-full transition-colors"
              >
                {membersLabel}
              </Link>
            </div>

            <ul className="flex flex-wrap items-center justify-center gap-2 text-sm">
              <li className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-foreground/5 px-3 py-1.5 text-foreground/70">
                <span aria-hidden="true">🌐</span> 70% works without visiting Holly Springs
              </li>
              <li className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-foreground/5 px-3 py-1.5 text-foreground/70">
                <span aria-hidden="true">🙌</span> No experience required
              </li>
              <li>
                <Link
                  href="/code-of-conduct"
                  className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-foreground/5 px-3 py-1.5 text-foreground/70 hover:text-accent hover:border-accent/50 transition-colors"
                >
                  <span aria-hidden="true">🤝</span> Harassment-free · Code of Conduct
                </Link>
              </li>
            </ul>

            <a href="#taplist" className="inline-flex items-center gap-1.5 mt-6 text-sm text-foreground/50 hover:text-accent transition-colors">
              <span aria-hidden="true">🍺</span> Jump to the Taplist
            </a>
          </div>
        </section>

        {/* ===== CREDIBILITY: awards + stats ===== */}
        <section aria-label="Club awards and stats" className="py-10 border-y border-border/30 bg-card-bg/30">
          <div className="max-w-5xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            <div className="col-span-2 md:col-span-1">
              <AwardBadge title="Best Overall Club" detail="NCHI 2025 · chosen from 18 clubs" />
            </div>
            <div className="col-span-2 md:col-span-1">
              <AwardBadge title="Brewer’s Cup Winners" detail="NCHI 2024" />
            </div>
            <StatTile label="Growing" value="20%" sub="Growth phase, fresh energy" icon="📈" />
            <StatTile label="Founded" value="2023" sub="Holly Springs, NC" icon="📍" />
          </div>
        </section>

        {/* ===== MORE THAN BEER ===== */}
        <section className="py-20 md:py-28">
          <div className="max-w-4xl mx-auto px-6 text-center">
            <h2 className={`${sectionTitle} mb-3`}>Beer is just where it starts</h2>
            <p className="text-foreground/60 mb-10">If it ferments — drink or food — it has a home here.</p>
            <ul className="grid grid-cols-4 gap-2 sm:gap-3" aria-label="Things our members ferment">
              {ferments.map((f) => (
                <FermentTile key={f.label} icon={f.icon} label={f.label} />
              ))}
            </ul>
            <p className="mt-10 text-lg text-foreground/70">
              <span aria-hidden="true">🫂 </span>
              The best thing we make isn&apos;t in a glass — it&apos;s lifelong friends.
            </p>
          </div>
        </section>

        {/* ===== WHAT MEMBERS GET ===== */}
        <section id="benefits" className="py-20 md:py-28 border-t border-border/30 scroll-mt-20">
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center mb-10">
              <h2 className={`${sectionTitle} mb-3`}>What Members Get</h2>
              <p className="text-foreground/50 max-w-xl mx-auto">
                Deep Triangle roots — people, places, and pro-brewery collabs only a club can deliver.
              </p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
              <StatTile label="Monthly meetups" value="3rd Thu" sub="In-person or remote" icon="📅" />
              <StatTile label="Academy modules" value={ACADEMY.modules} sub={`${ACADEMY.tiers} tiers · Foundations → Expert`} icon="🎓" />
              <StatTile label="Badges to earn" value={ACADEMY.badges} sub="Optional — your pace" icon="🏅" />
              <StatTile label="WCB Bot" value="24/7" sub="AI brewing partner →" icon="🤖" href="/bot" />
            </div>

            <div className="mt-4 rounded-2xl border border-[#2c2c2c] bg-[linear-gradient(#1c1c1c,#161616)] p-4 md:p-5">
              <div className="flex items-center justify-between gap-3 mb-3">
                <p className="text-[11px] font-semibold uppercase tracking-widest text-foreground/45">Inside the WCB Bot</p>
                <Link href="/bot" className="text-sm text-accent hover:underline whitespace-nowrap">Learn more →</Link>
              </div>
              <ul className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {botStats.map((s) => (
                  <li key={s.label} className="flex items-center gap-3">
                    <span aria-hidden="true" className="text-2xl">{s.icon}</span>
                    <div>
                      <p className="text-xl font-bold tabular-nums leading-none">{s.value}</p>
                      <p className="text-xs text-foreground/50 mt-1">{s.label}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <span className="text-sm text-foreground/50 mr-1"><span aria-hidden="true">🎁</span> Member perks:</span>
              {perks.map((p) => (
                <span key={p} className="text-sm rounded-full border border-accent/30 bg-accent/5 text-foreground/80 px-3 py-1">{p}</span>
              ))}
            </div>
          </div>
        </section>

        {/* ===== PATHWAYS ===== */}
        <section id="pathways" className="py-20 md:py-28 border-t border-border/30 scroll-mt-20">
          <div className="max-w-5xl mx-auto px-6">
            <div className="text-center mb-10">
              <h2 className={`${sectionTitle} mb-3`}>
                {ACADEMY.modules} Modules. {ACADEMY.badges} Badges. Your Pace.
              </h2>
              <p className="text-foreground/50 max-w-xl mx-auto">
                Three Brusaders Academy pathways, {ACADEMY.tiers} tiers each. Badges optional.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {pathways.map((p) => (
                <PathwayCard key={p.name} {...p} tiers={ACADEMY.tiers} />
              ))}
            </div>

            <p className="text-center text-foreground/40 text-sm mt-8">
              Mix and match, or just hang out. There&apos;s no wrong way to be a Brusader.
            </p>
          </div>
        </section>

        {/* ===== TAPLIST ===== */}
        <section id="taplist" className="py-20 md:py-28 border-t border-border/30 scroll-mt-20">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="relative overflow-hidden rounded-3xl border border-border/40 bg-gradient-to-br from-card-bg/60 via-card-bg to-black/40 p-5 sm:p-8 md:p-12">
              <div aria-hidden="true" className="absolute inset-0 pointer-events-none">
                <div className="absolute -right-24 -top-24 h-64 w-64 rounded-full bg-accent/10 blur-3xl" />
                <div className="absolute -left-16 bottom-0 h-48 w-48 rounded-full bg-accent/5 blur-3xl" />
              </div>

              <div className="relative mb-8">
                <p className="text-xs uppercase tracking-[0.2em] text-foreground/50 mb-3">Taplist · curated by the club</p>
                <h2 className={`${sectionTitle} mb-2`}>Resources On Tap</h2>
                <p className="text-foreground/60">The club&apos;s most-used links, all in one place.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4 relative">
                {taplistLinks.map((item) => (
                  <a
                    key={item.title}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${item.title} (opens in a new tab)`}
                    className="group flex items-center gap-4 p-4 md:p-5 rounded-2xl border border-border/50 hover:border-accent/60 bg-card-bg/50 hover:bg-card-hover transition-colors"
                  >
                    <span aria-hidden="true" className="shrink-0 w-12 h-12 rounded-xl grid place-items-center text-2xl bg-accent/10">
                      {item.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] uppercase tracking-widest text-accent/80">{item.tag}</p>
                      <h3 className="font-semibold leading-tight">{item.title}</h3>
                      <p className="text-sm text-foreground/55 mt-0.5">{item.desc}</p>
                    </div>
                    <HomeIcon name="arrow" className="w-4 h-4 shrink-0 text-accent group-hover:translate-x-1 transition-transform" />
                  </a>
                ))}
              </div>

              <div className="relative mt-6">
                <p className="text-xs uppercase tracking-[0.2em] text-foreground/50 mb-3">More resources</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {taplistSupportingLinks.map((link) => (
                    <a
                      key={link.title}
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${link.title} (opens in a new tab)`}
                      className="group flex items-center gap-3 rounded-xl border border-border/60 hover:border-accent/60 bg-background/60 px-3 py-2.5 transition-colors"
                    >
                      <span aria-hidden="true" className="text-xl shrink-0">{link.icon}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground/90">{link.title}</p>
                        <p className="text-xs text-foreground/55">{link.desc}</p>
                      </div>
                      <HomeIcon name="external" className="w-4 h-4 shrink-0 text-foreground/40 group-hover:text-accent transition-colors" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ===== EVENTS ===== */}
        <section id="events" className="py-20 md:py-28 border-t border-border/30 scroll-mt-20">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="rounded-3xl border border-border bg-card-bg overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 md:p-6 border-b border-border/60">
                <div className="flex items-center gap-3">
                  <span aria-hidden="true" className="w-12 h-12 rounded-xl grid place-items-center text-2xl bg-accent/10 shrink-0">📅</span>
                  <div>
                    <h2 className="text-xl md:text-2xl font-bold leading-tight">Upcoming Events</h2>
                    <p className="text-sm text-foreground/50">Meetings, workshops &amp; competitions</p>
                  </div>
                </div>
                <a
                  href={calendars[0].google}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-background text-sm font-semibold px-5 py-2.5 rounded-full transition-colors whitespace-nowrap"
                >
                  <HomeIcon name="plus" className="w-4 h-4" />
                  Add to my calendar
                  <span className="sr-only"> (opens Google Calendar in a new tab)</span>
                </a>
              </div>

              <iframe
                title="Wake County Brusaders upcoming events and competitions calendar"
                src={CALENDAR_EMBED}
                loading="lazy"
                style={{ border: 0 }}
                className="block w-full h-[440px] md:h-[600px] bg-card-bg"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-border/60 border-t border-border/60">
                {calendars.map((cal) => (
                  <div key={cal.name} className="bg-card-bg p-4 flex flex-col gap-3">
                    <div className="flex items-center gap-2">
                      <span aria-hidden="true" className="text-xl">{cal.icon}</span>
                      <div>
                        <h3 className="font-semibold leading-tight text-sm">{cal.name}</h3>
                        <p className="text-xs text-foreground/50">{cal.desc}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <a
                        href={cal.google}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Add ${cal.name} to Google Calendar (opens in a new tab)`}
                        className="inline-flex items-center justify-center bg-foreground/5 hover:bg-foreground/10 text-foreground text-xs font-medium px-3 py-1.5 rounded-full border border-border transition-colors"
                      >
                        Google
                      </a>
                      <a
                        href={cal.ical}
                        aria-label={`Subscribe to ${cal.name} in Apple Calendar or Outlook`}
                        className="inline-flex items-center justify-center bg-foreground/5 hover:bg-foreground/10 text-foreground text-xs font-medium px-3 py-1.5 rounded-full border border-border transition-colors"
                      >
                        Apple / Outlook
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ===== FINAL CTA ===== */}
        <section className="py-20 md:py-28 border-t border-border/30">
          <div className="max-w-2xl mx-auto px-6 text-center">
            <span aria-hidden="true" className="text-5xl">🍻</span>
            <h2 className={`${sectionTitle} mt-4 mb-3`}>Ready to Join?</h2>
            <p className="text-foreground/60 mb-8">No experience required — Foundations starts from zero.</p>
            <Link
              href="/join"
              className="inline-flex items-center justify-center gap-2 bg-accent hover:bg-accent-hover text-background font-semibold px-10 py-4 rounded-full transition-colors text-lg"
            >
              Become a Brusader
              <HomeIcon name="arrow" className="w-5 h-5" />
            </Link>
            <p className="text-foreground/40 text-sm mt-6">
              Questions? <a href="mailto:club@wcbrusaders.com" className="text-accent hover:underline">club@wcbrusaders.com</a>
            </p>
          </div>
        </section>
      </main>

      {/* ===== FOOTER ===== */}
      <footer className="py-16 border-t border-border/30 bg-card-bg/30">
        <div className="max-w-5xl mx-auto px-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-12 md:gap-8">
            <div className="md:col-span-1">
              <Image
                src="/images/WCB - 500 dpi white on black BANNER.png"
                alt="Wake County Brusaders"
                width={120}
                height={35}
                className="h-7 w-auto mb-4"
              />
              <p className="text-sm text-foreground/40">Holly Springs, NC</p>
            </div>

            <div>
              <h2 className="font-medium text-sm text-foreground/70 mb-4">Resources</h2>
              <ul className="space-y-2">
                {resources.map((link) => (
                  <li key={link.title}>
                    <a href={link.href} target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/50 hover:text-foreground transition-colors">
                      {link.title}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="font-medium text-sm text-foreground/70 mb-4">Connect</h2>
              <ul className="space-y-2">
                <li>
                  <a href="https://www.facebook.com/groups/wakecountybrusaders" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/50 hover:text-foreground transition-colors">
                    Facebook Group
                  </a>
                </li>
                <li>
                  <a href="mailto:club@wcbrusaders.com" className="text-sm text-foreground/50 hover:text-foreground transition-colors">
                    club@wcbrusaders.com
                  </a>
                </li>
                <li>
                  <a href="https://photos.google.com/album/AF1QipM-ZK-nI0tw9r2q4SEpXUGbIxGRrrGeR1ERCb3C" target="_blank" rel="noopener noreferrer" className="text-sm text-foreground/50 hover:text-foreground transition-colors">
                    Photo Gallery
                  </a>
                </li>
                <li>
                  <Link href="/bot" className="text-sm text-foreground/50 hover:text-foreground transition-colors">
                    WCB Bot
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h2 className="font-medium text-sm text-foreground/70 mb-4">Partners</h2>
              <div className="flex flex-col gap-4">
                <a href="https://www.masterhomebrewerprogram.com/" target="_blank" rel="noopener noreferrer" className="opacity-50 hover:opacity-100 transition-opacity">
                  <Image src="/images/MHP.jpg" alt="Master Homebrewer Program" width={80} height={40} className="h-8 w-auto grayscale hover:grayscale-0 transition-all" />
                </a>
                <a href="https://www.southeasternhomebrewersassociation.com/competitions" target="_blank" rel="noopener noreferrer" className="opacity-50 hover:opacity-100 transition-opacity">
                  <Image src="/images/southeastern homebrewers association-wider.png" alt="Southeastern Homebrewers Association" width={80} height={40} className="h-8 w-auto grayscale hover:grayscale-0 transition-all" />
                </a>
              </div>
            </div>
          </div>

          <div className="mt-12 pt-8 border-t border-border/30 flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
            <p className="text-xs text-foreground/30">© {new Date().getFullYear()} Wake County Brusaders</p>
            <p className="text-xs text-foreground/40">Proud SHA member · Est. 2023</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
