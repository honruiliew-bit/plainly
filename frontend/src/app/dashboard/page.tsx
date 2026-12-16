"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import type { BriefingResponse, Item, Profile } from "@/lib/types";
import { headline } from "@/lib/types";
import { useProfile } from "@/lib/profileContext";
import ExplainCard, { CardSkeleton } from "@/components/ExplainCard";
import { useShell, EXPLAIN_HANDOFF } from "@/components/Shell";

type Counts = { topic: string; count: number }[];
const d = (ms: number) => ({ ["--d" as string]: ms });
const detail = (e: unknown) => (e instanceof Error ? e.message : "").match(/"detail":"([^"]+)"/)?.[1];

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
        <Briefing counts={counts} />
        <Learn />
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

/* ── Your briefing ─────────────────────────────────────────────────────── */

const HOUSING: Record<Profile["housing"], string> = {
  rent: "rent",
  own_mortgage: "have a mortgage",
  own_outright: "own your home",
  family: "live with family",
  other: "",
};
const DEBT: Record<string, string> = { student: "a student loan", car: "a car loan", credit_card: "a credit card balance", personal: "a personal loan" };
// "Real wages" -> "real wages", but "AI spending" keeps its capitals
const lower = (t: string) => t.replace(/\b([A-Z])(?=[a-z])/g, (c) => c.toLowerCase());
const and = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

function WhyLine({ personal, counts }: { personal: boolean; counts: Counts }) {
  const { profile, guest } = useProfile();
  const link = "text-ink underline underline-offset-4 decoration-line hover:decoration-ink";
  if (guest)
    return (
      <>
        A general briefing.{" "}
        <Link href="/signup" className={link}>Sign up free</Link> and it&apos;s written around your situation.
      </>
    );
  if (!personal)
    return (
      <>
        This is the general briefing.{" "}
        <Link href="/dashboard/you" className={link}>Tell Plainly your situation</Link> and it&apos;s rewritten around you.
      </>
    );
  const parts: string[] = [];
  if (profile?.housing && HOUSING[profile.housing]) parts.push(HOUSING[profile.housing]);
  const debts = (profile?.debts ?? []).filter((x) => DEBT[x]).map((x) => DEBT[x]);
  if (debts.length) parts.push(`have ${and(debts)}`);
  const topics = counts.slice(0, 2).map((t) => t.topic);
  if (topics.length) parts.push(`follow ${and(topics)}`);
  return (
    <>
      Written for you because you {and(parts)}.{" "}
      <Link href="/dashboard/you" className={link}>Change</Link>
    </>
  );
}

function Briefing({ counts }: { counts: Counts }) {
  const s = useShell();
  const [data, setData] = useState<BriefingResponse | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let dead = false;
    let retry: ReturnType<typeof setTimeout>;
    const load = () =>
      apiFetch<BriefingResponse>("/briefing")
        .then((r) => !dead && setData(r))
        .catch((e) => {
          if (dead) return;
          if (String(e).includes("API error 409")) retry = setTimeout(load, 4000); // being written in another tab
          else setErr(detail(e) || "Could not load your briefing. Try again in a moment.");
        });
    load();
    return () => {
      dead = true;
      clearTimeout(retry);
    };
  }, []);

  const b = data?.briefing?.explanation;
  const date = data?.briefing?.published_at
    ? new Date(data.briefing.published_at).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })
    : "";
  const story = (id: string) => data?.stories.find((x) => x.id === id);
  const openStory = open ? story(open) : undefined;

  return (
    <section aria-labelledby="briefing-h">
      <SectionHead title="Your briefing" delay={100}>
        {date && `${date} · 3 min`}
      </SectionHead>

      {err && <p role="alert" className="mt-6 text-bad text-sm">{err}</p>}
      {!err && data === undefined && (
        <div className="mt-6" aria-live="polite">
          <p className="text-sm text-mute mb-4">Writing your briefing. About 15 seconds the first time each day.</p>
          <CardSkeleton />
        </div>
      )}
      {data && !b && (
        <p className="mt-6 text-mute leading-relaxed">Not enough stories in yet today. Your briefing is written once a few are in.</p>
      )}

      {data && b && (
        <>
          <p className="up mt-3.5 text-[13.5px] leading-relaxed text-mute" style={d(200)}>
            <WhyLine personal={data.personal} counts={counts} />
          </p>

          <div className="mt-6 grid xl:grid-cols-[minmax(0,1fr)_260px] gap-9">
            <div>
              <h3 id="briefing-h" className="font-display opsz font-semibold text-[clamp(34px,4vw,46px)] leading-[1.04] tracking-[-0.025em]">
                <span className="ln">
                  <span style={d(250)}>
                    <span className="hl hl-in" style={d(800)}>{b.headline}</span>
                  </span>
                </span>
              </h3>
              <div className="up mt-4 space-y-3 font-display text-[18px] leading-[1.65]" style={d(450)}>
                {b.body.split(/\n\s*\n/).filter(Boolean).map((p, k) => (
                  <p key={k}>{p}</p>
                ))}
              </div>
            </div>

            <aside className="up self-start border-[1.5px] border-ink rounded-2xl bg-card p-[18px]" style={d(600)}>
              <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-red-ink">Today&apos;s idea</p>
              <h4 className="mt-2.5 font-display opsz font-extrabold text-[30px] leading-none tracking-[-0.03em]">{b.idea.name}</h4>
              <p className="mt-2.5 text-[14.5px] leading-relaxed">{b.idea.definition}</p>
              <div className="mt-4 border-t-2 border-ink border-b border-b-ink pt-2.5 pb-3">
                <p className="text-[10.5px] uppercase tracking-[0.14em] font-semibold text-red-ink mb-1.5">Example</p>
                <p className="font-display text-[15px] leading-relaxed">{b.idea.example}</p>
              </div>
              {b.items?.[0] && story(b.items[0].id) && (
                <button onClick={() => setOpen(b.items[0].id)} className="mt-3 text-[13.5px] font-medium text-left">
                  <span className="u">Go deeper on {lower(b.idea.name)}</span> →
                </button>
              )}
            </aside>
          </div>

          <div className="up mt-7" style={d(700)}>
            <h4 className="pb-2.5 border-b border-ink text-[11px] uppercase tracking-[0.14em] font-semibold">
              Today&apos;s stories, in the order they matter to you
            </h4>
            <ol className="mt-4 grid sm:grid-cols-3 gap-6">
              {(b.items ?? []).slice(0, 3).map((it, k) => {
                const st = story(it.id);
                if (!st) return null;
                return (
                  <li key={it.id}>
                    <button
                      onClick={() => setOpen(open === it.id ? null : it.id)}
                      aria-expanded={open === it.id}
                      className="grid grid-cols-[26px_1fr] gap-0.5 text-left w-full"
                    >
                      <span className="font-display text-[26px] leading-none text-vermilion">{k + 1}</span>
                      <span>
                        <span className="u font-display text-[17px] font-semibold leading-snug">{headline(st.explanation)}</span>
                        <span className="block mt-1.5 text-[12.5px] text-mute">
                          Teaches <b className="font-semibold text-ink">{lower(it.teaches)}</b>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {(b.words ?? []).length > 0 && (
              <p className="mt-5 flex flex-wrap gap-x-2.5 gap-y-1.5 items-center text-[13px] text-mute">
                Words you&apos;ll learn today:
                {b.words.map((w) => (
                  <span key={w} className="text-ink font-medium border-b-2 border-marker">{w}</span>
                ))}
              </p>
            )}
          </div>

          {openStory && (
            <div className="mt-8">
              <ExplainCard key={openStory.id} item={openStory} defaultOpen saved={s.savedIds.has(openStory.id)} onToggleSave={s.toggleSave} />
            </div>
          )}
        </>
      )}
    </section>
  );
}

/* ── Learn from the news ───────────────────────────────────────────────── */

function Learn() {
  const s = useShell();
  const [items, setItems] = useState<Item[] | null>(null);

  useEffect(() => {
    apiFetch<{ items: Item[] }>(`/feed?limit_n=4&sort=${s.guest ? "latest" : "foryou"}`)
      .then((r) => setItems(r.items))
      .catch(() => setItems([]));
  }, [s.guest]);

  return (
    <section className="mt-14">
      <SectionHead title="Learn from the news" delay={800}>
        <Link href="/dashboard/stories" className="text-ink">
          <span className="u">All stories</span> →
        </Link>
      </SectionHead>
      {!items && (
        <div className="mt-5 grid lg:grid-cols-2 gap-10">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      )}
      <div className="mt-5 grid lg:grid-cols-2 gap-x-10 gap-y-10 items-start">
        {items?.map((it, i) => (
          <ExplainCard key={it.id} item={it} index={i} saved={s.savedIds.has(it.id)} onToggleSave={s.toggleSave} />
        ))}
      </div>
    </section>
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
          <p className="mt-3 text-xs text-mute leading-relaxed">Topics of the stories you&apos;ve saved. Your briefing leans toward these.</p>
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
