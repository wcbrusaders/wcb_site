"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HomeIcon } from "./HomeIcon";

// Public homepage header. The ONLY client-side piece of the homepage: it owns
// the mobile-menu toggle. Session state is resolved on the server (page.tsx)
// and passed in, so the members button renders correctly on first paint —
// no "Member Login" -> "Members Area" flicker.

const NAV: { href: string; label: string; route?: boolean }[] = [
  { href: "#benefits", label: "What You Get" },
  { href: "#pathways", label: "Pathways" },
  { href: "#taplist", label: "Taplist" },
  { href: "#events", label: "Events" },
  { href: "/bot", label: "WCB Bot", route: true },
  { href: "/code-of-conduct", label: "Code of Conduct", route: true },
  { href: "/board", label: "Board", route: true },
];

export function HomeHeader({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  const membersHref = signedIn ? "/members" : "/login";
  const membersLabel = signedIn ? "Members Area" : "Member Login";

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1024) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  const close = () => setOpen(false);

  return (
    <header className="sticky top-0 z-50 bg-background/90 backdrop-blur-lg border-b border-border/50">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center shrink-0" aria-label="Wake County Brusaders home">
          <Image
            src="/images/WCB - 500 dpi white on black BANNER.png"
            alt="Wake County Brusaders"
            width={140}
            height={40}
            className="h-8 w-auto"
            priority
          />
        </Link>

        <nav aria-label="Main" className="hidden lg:flex items-center gap-5">
          {NAV.map((item) =>
            item.route ? (
              <Link key={item.href} href={item.href} className="text-sm text-foreground/60 hover:text-foreground transition-colors whitespace-nowrap">
                {item.label}
              </Link>
            ) : (
              <a key={item.href} href={item.href} className="text-sm text-foreground/60 hover:text-foreground transition-colors whitespace-nowrap">
                {item.label}
              </a>
            ),
          )}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href={membersHref}
            className="hidden sm:inline-flex items-center justify-center border border-accent/50 text-accent hover:bg-accent/10 text-sm font-medium px-5 py-2 rounded-full transition-colors whitespace-nowrap"
          >
            {membersLabel}
          </Link>
          <Link
            href="/join"
            className="hidden sm:inline-flex items-center justify-center bg-accent hover:bg-accent-hover text-background text-sm font-medium px-5 py-2 rounded-full transition-colors whitespace-nowrap"
          >
            Become a Brusader
          </Link>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="lg:hidden p-2 text-foreground/70 hover:text-foreground"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="home-mobile-menu"
          >
            <HomeIcon name={open ? "x" : "menu"} className="w-6 h-6" />
          </button>
        </div>
      </div>

      {open && (
        <>
          {/* tap-outside-to-close overlay (below the header, above page content) */}
          <div aria-hidden="true" className="lg:hidden absolute inset-x-0 top-full h-[100dvh] z-40 bg-black/40" onClick={close} />
          <div id="home-mobile-menu" className="lg:hidden relative z-50 border-t border-border/50 bg-[#0a0a0a] shadow-xl">
            <nav aria-label="Mobile" className="flex flex-col px-6 py-4 gap-2">
              {NAV.map((item) =>
                item.route ? (
                  <Link key={item.href} href={item.href} onClick={close} className="text-foreground/70 hover:text-foreground py-2">
                    {item.label}
                  </Link>
                ) : (
                  <a key={item.href} href={item.href} onClick={close} className="text-foreground/70 hover:text-foreground py-2">
                    {item.label}
                  </a>
                ),
              )}
              <Link href={membersHref} onClick={close} className="border border-accent/50 text-accent text-center font-medium px-5 py-3 rounded-full mt-2">
                {membersLabel}
              </Link>
              <Link href="/join" onClick={close} className="bg-accent text-background text-center font-medium px-5 py-3 rounded-full">
                Become a Brusader
              </Link>
            </nav>
          </div>
        </>
      )}
    </header>
  );
}
