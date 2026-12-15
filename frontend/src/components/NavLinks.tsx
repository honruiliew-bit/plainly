"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/dashboard/stories", "All stories"],
  ["/dashboard/ideas", "Ideas"],
  ["/dashboard/explain", "Explain"],
];

/** The three main features, on the ruled bar under the masthead. The current one gets the marker. */
export default function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map(([href, label], k) => {
        const on = path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`relative whitespace-nowrap px-4 sm:px-8 py-3 sm:py-3.5 font-display font-bold text-[18px] sm:text-[24px] leading-none tracking-[-0.02em] transition-colors ${
              on ? "text-ink" : "text-[#8f8677] hover:text-ink"
            } ${k ? "before:absolute before:left-0 before:top-1/2 before:-ml-[3px] before:-mt-[3px] before:h-1.5 before:w-1.5 before:rounded-full before:bg-vermilion" : ""}`}
          >
            <span className={on ? "bg-[linear-gradient(transparent_60%,#F6D94E_60%,#F6D94E_92%,transparent_92%)]" : ""}>{label}</span>
          </Link>
        );
      })}
    </>
  );
}

export function HomeLink() {
  const on = usePathname() === "/dashboard";
  return (
    <Link
      href="/dashboard"
      aria-label="Home"
      aria-current={on ? "page" : undefined}
      className={`grid h-10 w-10 place-items-center rounded-full transition-colors ${on ? "text-paper ring-[1.5px] ring-inset ring-[#4a4338]" : "text-paper/70 hover:bg-[#2a251d] hover:text-paper"}`}
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3 11l9-7 9 7" />
        <path d="M5 10v10h5v-6h4v6h5V10" />
      </svg>
    </Link>
  );
}
