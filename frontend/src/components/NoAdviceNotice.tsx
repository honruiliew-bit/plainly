"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

// Bump the version to show the notice again to everyone after the wording changes.
const KEY = "plainly-no-advice-v1";

/** Shown once per browser before anything else: Plainly explains the news and never gives financial advice. */
export default function NoAdviceNotice() {
  const path = usePathname();
  const [show, setShow] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (path.startsWith("/embed")) return; // embedded cards sit inside other sites
    try {
      setShow(!localStorage.getItem(KEY));
    } catch {
      setShow(true);
    }
  }, [path]);

  useEffect(() => {
    if (!show) return;
    btn.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [show]);

  if (!show) return null;
  const accept = () => {
    try {
      localStorage.setItem(KEY, new Date().toISOString());
    } catch {}
    setShow(false);
  };

  return (
    <div className="notice-scrim fixed inset-0 z-50 grid place-items-center bg-paper/80 px-5 backdrop-blur-md">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="notice-h"
        aria-describedby="notice-b"
        onKeyDown={(e) => e.key === "Tab" && (e.preventDefault(), btn.current?.focus())}
        className="notice-card w-full max-w-[460px] rounded-2xl bg-card p-7 pt-[34px] shadow-[inset_0_6px_0_#16130E,0_24px_60px_rgba(22,19,14,.22)] sm:p-9 sm:pt-[42px]"
      >
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-red-ink">Before you read</p>
        <h2 id="notice-h" className="mt-3 font-display opsz text-[36px] font-extrabold leading-[1.05] tracking-[-0.03em]">
          Plainly <span className="hl hl-in" style={{ ["--d" as string]: 300 }}>doesn&apos;t give financial advice.</span>
        </h2>
        <div id="notice-b" className="mt-5 space-y-3.5 text-[17px] leading-relaxed text-ink">
          <p>We explain <b className="font-semibold">what the news means</b> and who it affects, in plain English. That&apos;s all.</p>
          <p>
            Nothing here tells you what to buy, sell, borrow or do with your money, and nothing here is a recommendation.{" "}
            <b className="font-semibold">Decisions about your own money are yours.</b>
          </p>
        </div>
        <button
          ref={btn}
          onClick={accept}
          className="step mt-7 w-full rounded-full bg-ink py-3.5 font-medium text-paper hover:bg-black active:scale-[0.97]"
        >
          I understand
        </button>
      </div>
    </div>
  );
}
