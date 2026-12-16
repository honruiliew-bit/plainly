"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import { headline, ideaHref, timeAgo, type Idea, type Item } from "@/lib/types";
import ExplainCard, { CardSkeleton } from "./ExplainCard";
import { useShell } from "./Shell";

const d = (ms: number) => ({ ["--d" as string]: ms });
const label = "text-[11px] uppercase tracking-[0.14em] font-semibold";

// The right answer is often first in the list as written; mix the order, the same way every time.
const order = (i: Idea) => [0, 1, 2].sort((a, b) => ((i.name.length * (a + 3)) % 7) - ((i.name.length * (b + 3)) % 7));

function Quiz({ idea }: { idea: Idea }) {
  const [pick, setPick] = useState<number | null>(null);
  return (
    <div className="rounded-2xl border-[1.5px] border-ink bg-card p-5">
      <p className={label}>Check yourself</p>
      <p className="mt-2.5 mb-3.5 font-display text-[21px] font-semibold leading-snug">{idea.q}</p>
      {order(idea).map((k) => {
        const state = pick == null ? "" : k === idea.answer ? "right" : k === pick ? "wrong" : "dim";
        return (
          <button
            key={k}
            disabled={pick != null}
            onClick={() => setPick(k)}
            className={`step mt-2 block w-full rounded-xl border px-3.5 py-2.5 text-left text-[15px] ${
              state === "right"
                ? "border-ink bg-ink text-paper"
                : state === "wrong"
                  ? "border-line text-mute line-through decoration-vermilion decoration-2"
                  : state === "dim"
                    ? "border-line opacity-45"
                    : "border-line bg-paper hover:border-ink"
            }`}
          >
            {idea.options[k]}
          </button>
        );
      })}
      {pick != null && (
        <p className="mt-3 text-[14.5px] leading-relaxed" aria-live="polite">
          <b>{pick === idea.answer ? "Right." : "Not quite."}</b> {idea.why}
        </p>
      )}
    </div>
  );
}

export default function IdeasView({ selected }: { selected: string }) {
  const s = useShell();
  const router = useRouter();
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<{ ideas: Idea[] }>("/ideas")
      .then((r) => setIdeas(r.ideas))
      .catch(() => setErr("Could not load ideas. Try again in a moment."));
    apiFetch<{ items: Item[] }>("/feed?limit_n=100")
      .then((r) => setItems(r.items))
      .catch(() => setItems([]));
  }, []);

  const stories = useMemo(() => {
    const m: Record<string, Item[]> = {};
    for (const it of items ?? []) if (it.explanation.concept) (m[it.explanation.concept] ||= []).push(it);
    return m;
  }, [items]);
  const n = (i: Idea) => stories[i.name]?.length ?? 0;

  if (err) return <p role="alert" className="mt-8 text-sm text-bad">{err}</p>;
  if (!ideas || !items) return <div className="mt-8"><CardSkeleton /></div>;

  const mostTaught = [...ideas].sort((a, b) => n(b) - n(a))[0];
  const idea = ideas.find((i) => i.name === selected) ?? mostTaught;
  const byName = (name: string) => ideas.find((i) => i.name === name);
  const news = stories[idea.name] ?? [];

  const query = q.trim().toLowerCase();
  const list = ideas
    .filter((i) => !query || `${i.name} ${i.definition}`.toLowerCase().includes(query))
    .sort((a, b) => a.name.localeCompare(b.name));
  const letters: Record<string, Idea[]> = {};
  for (const i of list) (letters[i.name[0].toUpperCase()] ||= []).push(i);
  const present = new Set(ideas.map((i) => i.name[0].toUpperCase()));

  const go = (name: string) => {
    router.push(ideaHref(name), { scroll: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <>
      {/* Today's idea, as a short lesson */}
      <section key={idea.name} className="grid lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] gap-x-12 gap-y-10 pt-8 pb-12 border-b-[3px] border-ink">
        <div>
          <p className={`up ${label} text-red-ink`} style={d(100)}>
            {idea === mostTaught && n(idea) > 0 ? "Today's idea · most taught in the news" : idea.group} · 3 min
          </p>
          <h2 className="mt-3 mb-4 font-display opsz font-extrabold text-[clamp(44px,6vw,76px)] leading-[0.95] tracking-[-0.045em]">
            <span className="ln">
              <span style={d(150)}>
                <span className="hl hl-in" style={d(700)}>{idea.name}</span>
              </span>
            </span>
          </h2>
          <p className="up max-w-[44ch] font-display text-[22px] leading-normal" style={d(300)}>{idea.definition}</p>

          <div className="up" style={d(450)}>
            <p className={`${label} mt-8 pb-2.5 border-b border-ink`}>How it works</p>
            <ol className="mt-3.5 grid sm:grid-cols-3 gap-5">
              {idea.how.map((h, k) => (
                <li key={k}>
                  <span className="font-display text-[32px] leading-none text-vermilion">{k + 1}</span>
                  <p className="mt-2 text-[15px] leading-snug">{h}</p>
                </li>
              ))}
            </ol>

            <div className="mt-7 border-t-[3px] border-ink border-b border-b-ink pt-3 pb-4">
              <p className={`${label} text-red-ink`}>Worked example</p>
              <p className="mt-2.5 font-display text-[18px] leading-relaxed">{idea.example}</p>
            </div>

            {idea.related.some(byName) && (
              <p className="mt-5 text-[14.5px] text-mute">
                Connects to{" "}
                {idea.related.filter(byName).map((r, k, all) => (
                  <span key={r}>
                    <button onClick={() => go(r)} className="font-semibold text-ink">
                      <span className="u">{r}</span>
                    </button>
                    {k < all.length - 1 ? " and " : ""}
                  </span>
                ))}
              </p>
            )}
          </div>
        </div>

        <div className="up" style={d(550)}>
          <Quiz idea={idea} />
          <p className={`${label} mt-8 pb-2.5 border-b border-ink`}>Spot it in today&apos;s news</p>
          {news.length === 0 && <p className="mt-3 text-[14.5px] text-mute">No story teaches this today. It&apos;ll show here when one does.</p>}
          {news.slice(0, 4).map((it) =>
            open === it.id ? (
              <div key={it.id} className="py-5">
                <button onClick={() => setOpen(null)} className="mb-3 text-[13px] text-mute">
                  <span className="u">Show less</span>
                </button>
                <ExplainCard item={it} saved={s.savedIds.has(it.id)} onToggleSave={s.toggleSave} />
              </div>
            ) : (
              <button
                key={it.id}
                onClick={() => setOpen(it.id)}
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-4 items-baseline py-3.5 border-b border-line text-left"
              >
                <span className="font-display text-[17px] font-semibold leading-snug">
                  <span className="u">{headline(it.explanation)}</span>
                </span>
                <span className="text-[12.5px] text-mute whitespace-nowrap">{timeAgo(it.published_at)}</span>
              </button>
            ),
          )}
        </div>
      </section>

      {/* Every idea, A to Z */}
      <section className="pt-10">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b-[3px] border-ink pb-2.5">
          <h2 className="font-display opsz font-extrabold text-[30px] leading-none tracking-[-0.03em]">All {ideas.length} ideas</h2>
          <p className="text-[13px] text-mute">Pick one to learn it</p>
        </div>
        <label htmlFor="idea-q" className="sr-only">Look up an idea</label>
        <input
          id="idea-q"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Look up an idea, like inflation or tariffs"
          autoComplete="off"
          className="mt-6 w-full border-0 border-b-[3px] border-ink bg-transparent pt-2 pb-3 font-display text-[26px] sm:text-[30px] font-semibold placeholder:text-[#b9b09e] focus:outline-none"
        />
        <nav aria-label="Letters" className="mt-4 flex flex-wrap gap-1">
          {"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map((L) =>
            present.has(L) ? (
              <a key={L} href={`#idea-${L}`} className="grid h-[30px] w-[30px] place-items-center rounded-lg border border-line bg-card font-display text-[15px] font-bold hover:border-ink">
                {L}
              </a>
            ) : (
              <span key={L} aria-hidden className="grid h-[30px] w-[30px] place-items-center font-display text-[15px] font-bold text-[#d3cab8]">
                {L}
              </span>
            ),
          )}
        </nav>

        {list.length === 0 ? (
          <p className="py-8 text-mute">
            No idea matches &ldquo;{q}&rdquo;.{" "}
            <Link href="/dashboard/explain" className="text-ink underline underline-offset-4 decoration-line hover:decoration-ink">
              Ask Explain about it
            </Link>
            .
          </p>
        ) : (
          <div className="mt-6 md:columns-2 md:gap-12">
            {Object.entries(letters).map(([L, xs]) => (
              <div key={L} id={`idea-${L}`} className="mb-6 break-inside-avoid scroll-mt-6">
                <p className="mb-1 border-b-[3px] border-ink pb-1.5 font-display text-[48px] font-extrabold leading-none tracking-[-0.04em] text-vermilion">{L}</p>
                {xs.map((i) => (
                  <button key={i.name} onClick={() => go(i.name)} className="block w-full border-b border-line py-3 text-left">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className={`font-display text-[21px] font-bold leading-tight ${i.name === idea.name ? "text-red-ink" : ""}`}>
                        <span className="u">{i.name}</span>
                      </span>
                      <span className="whitespace-nowrap text-[12px] text-mute">{n(i) ? `in ${n(i)} today` : ""}</span>
                    </span>
                    <span className="mt-1 block text-[14px] leading-normal text-mute">{i.definition}</span>
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
