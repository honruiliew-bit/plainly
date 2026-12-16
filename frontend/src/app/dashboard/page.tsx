"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import type { Item } from "@/lib/types";
import { headline, timeAgo } from "@/lib/types";
import { byRank, hours } from "@/components/StoriesView";
import ExplainCard, { CardSkeleton } from "@/components/ExplainCard";
import { useShell, EXPLAIN_HANDOFF } from "@/components/Shell";

type Counts = { topic: string; count: number }[];
const d = (ms: number) => ({ ["--d" as string]: ms });

export default function HomePage() {
  const { guest } = useShell();
  const [counts, setCounts] = useState<Counts>([]);

  useEffect(() => {
    if (guest) return;
    apiFetch<{ topics: Counts }>("/interests").then((r) => setCounts(r.topics)).catch(() => {});
  }, [guest]);

  return (
    <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-x-11 gap-y-14 pt-8">
      <div className="min-w-0">
        <Today />
      </div>
      <Rail counts={counts} />
    </div>
  );
}

function SectionHead({ title, children, delay = 0 }: { title: string; children?: React.ReactNode; delay?: number }) {
  return (
    <div className="up flex flex-wrap items-baseline justify-between gap-3 border-b-[3px] border-ink pb-2.5" style={d(delay)}>
      <h2 className="font-display opsz font-extrabold text-[30px] leading-none tracking-[-0.03em]">{title}</h2>
      {children && <div className="text-[13px] text-mute">{children}</div>}
    </div>
  );
}

/* ── Today: one lead story for each part of your money, then the rest ──── */

const TOPICS = [
  ["housing", "Rent and mortgages"],
  ["prices", "Prices and groceries"],
  ["debt", "Debt and savings rates"],
  ["jobs", "Jobs and pay"],
] as const;

function Today() {
  const s = useShell();
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ items: Item[] }>("/feed?limit_n=100")
      .then((r) => setItems(r.items))
      .catch(() => setItems([]));
  }, []);

  const fresh = (items ?? []).filter((i) => hours(i) < 36);
  const leads = TOPICS.map(([t, name]) => ({ t, name, lead: byRank(fresh.filter((i) => i.explanation.money_topic === t))[0] }));
  const used = new Set(leads.map((l) => l.lead?.id));
  const rest = byRank(fresh.filter((i) => !used.has(i.id))).slice(0, 8);
  const opened = rest.find((i) => i.id === open);
  // Only once the feed has loaded in the browser, so the server's date format can't clash with the reader's.
  const date = items ? new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) : "";

  return (
    <>
      <section aria-labelledby="today-h">
        <div className="up flex flex-wrap items-baseline justify-between gap-3 border-b-[3px] border-ink pb-2.5" style={d(100)}>
          <h2 id="today-h" className="font-display opsz font-extrabold text-[30px] leading-none tracking-[-0.03em]">Today</h2>
          <div className="text-[13px] text-mute">{date}</div>
        </div>
        <p className="up mt-3.5 text-[13.5px] leading-relaxed text-mute" style={d(200)}>
          What today&apos;s news means for your money. Written for readers in the US.
        </p>

        {!items && (
          <div className="mt-6 grid lg:grid-cols-2 gap-10">
            <CardSkeleton />
            <CardSkeleton />
          </div>
        )}
        {items && (
          <div className="mt-6 grid lg:grid-cols-2 gap-x-10 gap-y-12 items-start">
            {leads.map(({ t, name, lead }, k) =>
              lead ? (
                <ExplainCard key={t} item={lead} index={k} compact saved={s.savedIds.has(lead.id)} onToggleSave={s.toggleSave} />
              ) : (
                <div key={t} className="rise border-t-4 border-line pt-4" style={{ ["--i" as string]: k }}>
                  <p className="text-xs uppercase tracking-[0.14em] font-semibold text-red-ink">{name}</p>
                  <p className="mt-3 font-display text-[20px] leading-snug text-mute">No big story about {name.toLowerCase()} today.</p>
                </div>
              ),
            )}
          </div>
        )}
      </section>

      {rest.length > 0 && (
        <section className="mt-14">
          <SectionHead title="More news">
            <Link href="/dashboard/stories" className="text-ink">
              <span className="u">All stories</span> →
            </Link>
          </SectionHead>
          <ol className="mt-2">
            {rest.map((i) => (
              <li key={i.id} className="border-b border-line">
                <button onClick={() => setOpen(open === i.id ? null : i.id)} aria-expanded={open === i.id} className="w-full py-3.5 text-left">
                  <span className="u font-display text-[18px] font-semibold leading-snug">{headline(i.explanation)}</span>
                  <span className="block mt-1 text-[12.5px] text-mute">
                    {i.source}
                    {i.published_at && ` · ${timeAgo(i.published_at)}`}
                  </span>
                </button>
                {opened?.id === i.id && (
                  <div className="pb-8">
                    <ExplainCard item={opened} saved={s.savedIds.has(opened.id)} onToggleSave={s.toggleSave} />
                  </div>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}

/* ── Side rail: explain, what you've saved ─────────────────────────────── */

function Rail({ counts }: { counts: Counts }) {
  const s = useShell();
  const router = useRouter();
  const [text, setText] = useState("");
  const max = Math.max(1, ...counts.map((c) => c.count));

  return (
    <aside className="up space-y-10 lg:sticky lg:top-6 self-start" style={d(900)}>
      <div className="bg-card border border-line rounded-2xl p-4">
        <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-red-ink">Explain anything</p>
        <p className="mt-2 font-display text-[20px] font-semibold leading-tight">Read something you didn&apos;t understand?</p>
        {s.guest ? (
          <>
            <p className="mt-2 text-sm text-mute leading-relaxed">Paste any headline, article or link and Plainly breaks it down for you.</p>
            <Link href="/signup" className="step mt-3 inline-flex bg-vermilion text-white rounded-full px-4 py-2.5 text-sm font-medium hover:bg-[#D53A22]">
              Sign up free
            </Link>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              sessionStorage.setItem(EXPLAIN_HANDOFF, text.trim());
              router.push("/dashboard/explain");
            }}
          >
            <label htmlFor="rail-q" className="sr-only">Headline, article or link</label>
            <textarea
              id="rail-q"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              maxLength={20000}
              placeholder="Paste a headline, an article or a link."
              className="mt-2.5 w-full bg-paper border border-line rounded-xl p-2.5 text-sm placeholder:text-mute/70 focus:outline-none focus:border-ink resize-none"
            />
            <button
              type="submit"
              disabled={!text.trim()}
              className="step mt-2 bg-vermilion text-white rounded-full px-4 py-2.5 text-sm font-medium hover:bg-[#D53A22] disabled:opacity-40"
            >
              Break it down
            </button>
          </form>
        )}
      </div>

      {!s.guest && counts.length > 0 && (
        <div>
          <SectionHead title="What you've learned" />
          <ul className="mt-3 space-y-2.5">
            {counts.slice(0, 5).map((c) => (
              <li key={c.topic} className="grid grid-cols-[84px_1fr_20px] gap-2 items-center text-[12.5px] capitalize">
                {c.topic}
                <span className="h-1.5 rounded bg-line overflow-hidden">
                  <span className="block h-full bg-ink rounded" style={{ width: `${(c.count / max) * 100}%` }} />
                </span>
                <span className="text-right tabular-nums">{c.count}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-mute leading-relaxed">Topics of the stories you&apos;ve saved.</p>
        </div>
      )}

      {!s.guest && (
        <div>
          <SectionHead title="Saved">
            <Link href="/dashboard/saved" className="text-ink">
              <span className="u">All</span> →
            </Link>
          </SectionHead>
          {s.saved.length === 0 ? (
            <p className="mt-3 text-sm text-mute leading-relaxed">Save any deep dive and it waits here.</p>
          ) : (
            <ul>
              {s.saved.slice(0, 3).map((it) => (
                <li key={it.id} className="py-3 border-b border-line">
                  <p className="text-[10px] uppercase tracking-[0.14em] font-semibold text-mute">{it.explanation.topic}</p>
                  <Link href="/dashboard/saved" className="mt-1 block font-display text-[16px] font-semibold leading-snug">
                    <span className="u">{headline(it.explanation)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </aside>
  );
}
