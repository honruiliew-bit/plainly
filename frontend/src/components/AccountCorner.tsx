"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PROFILES_ON, useProfile } from "@/lib/profileContext";
import { useShell } from "./Shell";
import SignOutButton from "./SignOutButton";

const item = "flex justify-between rounded-[9px] px-2.5 py-2 text-[14.5px] hover:bg-paper";

/** Signed-in corner: Saved (only once a profile exists, while profiles are on) and an initial that opens the account menu. */
export default function AccountCorner({ name }: { name: string }) {
  const { saved } = useShell();
  const { profile, loaded } = useProfile();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const path = usePathname();

  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  const pro = !PROFILES_ON || !!profile;
  return (
    <div ref={box} className="relative flex items-center gap-2 sm:gap-3">
      {loaded && !pro && (
        <Link href="/dashboard/you" className="hidden sm:inline text-sm text-paper border-b-[1.5px] border-vermilion pb-px">
          Finish your profile
        </Link>
      )}
      {pro ? (
        <Link
          href="/dashboard/saved"
          aria-label={`Saved stories, ${saved.length}`}
          className={`relative grid h-10 w-10 place-items-center rounded-full hover:bg-[#2a251d] ${path === "/dashboard/saved" ? "text-paper" : "text-paper/75"}`}
        >
          <BookmarkIcon />
          {saved.length > 0 && (
            <span className="absolute right-0 top-0.5 min-w-[18px] h-[18px] rounded-full bg-marker px-[5px] text-center font-sans text-[11px] font-bold leading-[18px] text-ink">
              {saved.length}
            </span>
          )}
        </Link>
      ) : (
        <span title="Saved stories open up once you have a profile" className="grid h-10 w-10 place-items-center text-paper opacity-35">
          <BookmarkIcon />
        </span>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Your account"
        className="step relative grid h-10 w-10 place-items-center rounded-full border-[1.5px] border-paper font-display text-base font-bold text-paper"
      >
        {name.charAt(0).toUpperCase()}
        {loaded && !pro && <span className="absolute -right-px -top-px h-[11px] w-[11px] rounded-full border-2 border-ink bg-vermilion" />}
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-[calc(100%+14px)] z-30 w-[270px] rounded-[14px] border-[1.5px] border-ink bg-card p-2 text-left text-ink shadow-[0_12px_30px_rgba(22,19,14,.18)]">
          <p className="mb-1.5 border-b border-line px-2.5 pt-2 pb-2.5 text-[13px] text-mute">
            <b className="block font-display text-[17px] text-ink">{name}</b>
            {pro ? "Signed in" : "No profile yet"}
          </p>
          {pro ? (
            <>
              <Link role="menuitem" href="/dashboard/saved" className={item}>
                Saved stories <em className="not-italic text-[12.5px] text-mute">{saved.length}</em>
              </Link>
              {PROFILES_ON && (
                <Link role="menuitem" href="/dashboard/you" className={item}>
                  Your profile
                </Link>
              )}
            </>
          ) : (
            <>
              <Link role="menuitem" href="/dashboard/you" className={`${item} font-semibold text-red-ink`}>
                Build your profile, 2 min →
              </Link>
              <p className="px-2.5 py-1.5 text-[13px] text-mute">Saved stories open up once you have one.</p>
            </>
          )}
          <div className="mt-1.5 border-t border-line px-2.5 pt-2.5 pb-1.5 text-[14.5px]">
            <SignOutButton className="text-mute hover:text-ink" />
          </div>
        </div>
      )}
    </div>
  );
}

function BookmarkIcon() {
  return (
    <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M6 3h12v18l-6-4-6 4z" />
    </svg>
  );
}
