"use client";

import { useState } from "react";
import { apiFetch } from "@/lib/api";
import type { Item } from "@/lib/types";
import { headline, timeAgo, readMinutes } from "@/lib/types";
import DeepDive from "./DeepDive";

const MONEY: Record<string, string> = { housing: "Rent and mortgages", prices: "Prices", debt: "Debt and savings", jobs: "Jobs and pay" };
const DOT: Record<string, string> = { good: "bg-good", bad: "bg-bad", mixed: "bg-mixed", unclear: "bg-mute" };

export default function ExplainCard({
  item,
  index = 0,
  defaultOpen = false,
  compact = false,
  saved = false,
  onToggleSave,
}: {
  item: Item;
  index?: number;
  defaultOpen?: boolean;
  /** Headline and notes only; What happened, Why and the source show once opened. */
  compact?: boolean;
  saved?: boolean;
  onToggleSave?: (item: Item, on: boolean) => void;
}) {
  const [it, setIt] = useState(item);
  const [open, setOpen] = useState(defaultOpen);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const e = it.explanation;
  const hasDive = (e.sections?.length ?? 0) > 0;

  async function start() {
    if (hasDive) {
      setOpen(true);
      return;
    }
    setLoading(true);
    setErr(null);
    try {
      const full = await apiFetch<Item>("/deepdive", { method: "POST", body: JSON.stringify({ id: it.id }) });
      setIt(full);
      setOpen(true);
    } catch (error) {
      const m = error instanceof Error ? error.message : "";
      setErr(m.match(/"detail":"([^"]+)"/)?.[1] || "Could not write that just now. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <article
      className={`rise border-t-4 border-ink pt-4 ${open ? "lg:col-span-2" : ""}`}
      style={{ ["--i" as string]: index }}
    >
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2 text-xs text-mute min-w-0">
          <span className="uppercase tracking-[0.14em] font-semibold text-red-ink">{MONEY[e.money_topic ?? ""] ?? e.topic}</span>
          {it.source && <span className="truncate">· {it.source}</span>}
          {it.published_at && <span className="shrink-0">· {timeAgo(it.published_at)}</span>}
          {it.match && (
            <span className="shrink-0 rounded-full bg-marker/40 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-ink">
              Your interests
            </span>
          )}
        </div>
        {hasDive && onToggleSave && (
          <button
            onClick={() => onToggleSave(it, !saved)}
            aria-pressed={saved}
            className={`press shrink-0 text-xs font-medium rounded-full px-3 py-1 border ${
              saved ? "bg-ink text-paper border-ink" : "border-line text-mute hover:border-ink hover:text-ink"
            }`}
          >
            {saved ? "Saved" : "Save"}
          </button>
        )}
      </div>

      <h3 className={`font-display opsz font-semibold leading-[1.08] tracking-[-0.02em] ${open ? "text-[34px] sm:text-[44px]" : "text-[26px] sm:text-[30px]"}`}>
        <span className="hl">{headline(e)}</span>
      </h3>

      {e.impact.length > 0 && (
        <section className="mt-4 max-w-3xl" aria-label="What it means for you">
          <ul className="space-y-2">
            {e.impact.slice(0, 3).map((m, k) => (
              <li key={k} className="flex gap-3">
                <span className={`mt-[9px] h-2 w-2 rounded-full shrink-0 ${DOT[m.direction]}`} />
                <p className="text-[15.5px] leading-relaxed">
                  <strong className="font-semibold">{m.who.replace(/[.:]$/, "")}:</strong> {m.effect}
                </p>
              </li>
            ))}
          </ul>
          {e.money_topic && <p className="mt-2 text-xs text-mute">Written for readers in the US</p>}
        </section>
      )}

      {(!compact || open) && (
      <dl className="mt-5 max-w-3xl space-y-3 border-t border-line pt-4">
        <div>
          <dt className="text-[11px] uppercase tracking-[0.14em] font-semibold text-red-ink">What happened</dt>
          <dd className="mt-1 font-display text-[17px] leading-[1.55]">{e.tldr}</dd>
        </div>
        {e.mechanism && (
          <div>
            <dt className="text-[11px] uppercase tracking-[0.14em] font-semibold text-red-ink">Why</dt>
            <dd className="mt-1 font-display text-[17px] leading-[1.55]">{e.mechanism}</dd>
          </div>
        )}
      </dl>
      )}

      {!open && (
        <>
          <div className="mt-5 flex items-center gap-3">
            <button
              onClick={start}
              disabled={loading}
              className="step press bg-ink text-paper rounded-full px-5 py-2.5 text-sm font-medium hover:bg-black disabled:opacity-60"
            >
              {loading ? "Writing the full story..." : `Read more · ${readMinutes(e)} min`}
            </button>
            {loading && <span className="text-xs text-mute">About 15 seconds the first time</span>}
          </div>
          {err && <p role="alert" className="mt-3 text-sm text-bad">{err}</p>}
        </>
      )}

      {open && (
        <>
          <DeepDive item={it} />
          <button onClick={() => setOpen(false)} className="press mt-6 text-sm text-mute hover:text-ink">
            Close
          </button>
        </>
      )}

      {(!compact || open) && (it.kind === "feed" || it.url) && (
        <footer className="mt-6 border-t border-line pt-3 text-sm text-mute max-w-3xl">
          {it.kind === "feed" && (
            <p className="line-clamp-2">
              <span className="text-[11px] uppercase tracking-[0.14em] font-semibold mr-2">Original headline</span>
              <span className="strike">{it.title}</span>
            </p>
          )}
          {it.url && (
            <a
              href={it.url}
              target="_blank"
              rel="noopener noreferrer"
              className="press mt-1 inline-flex items-center gap-1 hover:text-ink underline underline-offset-4 decoration-line hover:decoration-ink"
            >
              {it.source ? `Read it on ${it.source}` : "Read the original"} <span aria-hidden>↗</span>
            </a>
          )}
        </footer>
      )}
    </article>
  );
}

export function CardSkeleton() {
  return (
    <div className="border-t-4 border-line pt-4 space-y-3" aria-hidden>
      <div className="skeleton h-3 w-24" />
      <div className="skeleton h-6 w-4/5" />
      <div className="skeleton h-4 w-full" />
      <div className="skeleton h-4 w-2/3" />
    </div>
  );
}
