"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  ["/dashboard", "Today"],
  ["/dashboard/stories", "All stories"],
  ["/dashboard/explain", "Explain"],
];

/** The three main features, on the ruled bar under the masthead. The current one gets the marker. */
export default function NavLinks() {
  const path = usePathname();
  return (
    <>
      {LINKS.map(([href, label], k) => {
        const on = href === "/dashboard" ? path === href : path.startsWith(href);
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
