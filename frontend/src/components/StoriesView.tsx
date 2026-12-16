"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import { headline, ideaHref, timeAgo, type Item } from "@/lib/types";
import ExplainCard, { CardSkeleton } from "./ExplainCard";
import { useShell } from "./Shell";

type SideId = "money" | "more";
type Section = { id: string; name: string; tab?: string; desc: string; has: (i: Item) => boolean };
type Region = "all" | "americas" | "europe" | "asia";

const topic = (i: Item) => i.explanation.topic;
const isTech = (i: Item) =>
  /\bAI\b|artificial intelligence|chip|semiconductor|software|cloud|data cent|cyber|quantum|Nvidia|OpenAI|Microsoft|Apple|Google|Amazon|Meta\b|Oracle|Micron/i.test(
    `${headline(i.explanation)} ${i.explanation.plain_headline} ${i.explanation.tldr}`,
  );
// Stories written before world_section existed fall back to a keyword guess.
const worldSec = (i: Item) =>
  i.explanation.world_section ?? (/tariff|trade|export|import|sanction/i.test(i.explanation.plain_headline) ? "trade" : "rules");
const REGIONS: [Region, string][] = [["all", "All regions"], ["americas", "Americas"], ["europe", "Europe"], ["asia", "Asia"]];
// Global stories show under every region; stories without a region only under All.
const inRegion = (i: Item, r: Region) => r === "all" || i.explanation.region === r || i.explanation.region === "global";

const mt = (i: Item) => i.explanation.money_topic;
const money = (id: string) => (i: Item) => mt(i) === id;
// Everything that doesn't reach a reader's money goes under More news, split as before.
const more = (pred: (i: Item) => boolean, world: boolean) => (i: Item) => !!i.explanation.world === world && pred(i);

const SIDES: Record<SideId, { name: string; desc: string; secs: Section[] }> = {
  money: {
    name: "Your money",
    desc: "rent, prices, debt and pay",
    secs: [
      { id: "housing", name: "Rent and mortgages", tab: "Rent & mortgages", desc: "Home loans, rent and house prices.", has: money("housing") },
      { id: "prices", name: "Prices and groceries", tab: "Prices", desc: "Inflation, tariffs on what you buy, fuel and power bills.", has: money("prices") },
      { id: "debt", name: "Debt and savings rates", tab: "Debt & savings", desc: "Central banks, credit cards, student loans and what savings earn.", has: money("debt") },
      { id: "jobs", name: "Jobs and pay", desc: "Hiring, layoffs and whether pay keeps up with prices.", has: money("jobs") },
    ],
  },
  more: {
    name: "More news",
    desc: "markets, companies and the world",
    secs: [
      { id: "markets", name: "Markets", desc: "Stocks, bonds and crypto, and why they moved.", has: more((i) => ["markets", "crypto"].includes(topic(i)), false) },
      { id: "tech", name: "Tech & AI", desc: "The AI boom, chips and big tech, and why so much money is riding on them.", has: more((i) => !["markets", "crypto"].includes(topic(i)) && isTech(i), false) },
      { id: "business", name: "Business", desc: "Companies, deals and the economy outside tech.", has: more((i) => !["markets", "crypto"].includes(topic(i)) && !isTech(i), false) },
      { id: "rules", name: "Rules & regulators", tab: "Regulators", desc: "Watchdogs, courts and approvals that decide what companies may charge, sell or do.", has: more((i) => worldSec(i) === "rules", true) },
      { id: "trade", name: "Trade & tariffs", desc: "Deals, tariffs and export bans between countries.", has: more((i) => worldSec(i) === "trade", true) },
      { id: "techpolicy", name: "Tech & security", desc: "AI rules, cybersecurity and the politics of chips.", has: more((i) => worldSec(i) === "techpolicy", true) },
      { id: "publicmoney", name: "Public money", desc: "Taxes, government spending and public services, at home and abroad.", has: more((i) => worldSec(i) === "publicmoney", true) },
      { id: "energy", name: "Energy & climate", tab: "Energy", desc: "Oil, gas and green rules.", has: more((i) => worldSec(i) === "energy", true) },
      { id: "conflict", name: "Elections & conflict", tab: "Conflict", desc: "Elections, wars, sanctions and diplomacy.", has: more((i) => worldSec(i) === "conflict", true) },
    ],
  },
};

// Stories written before importance existed count as 2, so they sort close to newest first.
export const hours = (i: Item) => (Date.now() - new Date(i.published_at ?? i.created_at ?? 0).getTime()) / 36e5;
const score = (i: Item) => (i.explanation.importance ?? 2) - hours(i) / 24; // a day old costs one point
export const byRank = (xs: Item[]) => [...xs].sort((a, b) => score(b) - score(a));
const byTime = (xs: Item[]) => [...xs].sort((a, b) => hours(a) - hours(b));
const clock = (i: Item) => new Date(i.published_at ?? i.created_at ?? 0).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const side = (i: Item): SideId => (mt(i) && mt(i) !== "none" ? "money" : "more");

function Big({ i }: { i: Item }) {
  return (i.explanation.importance ?? 0) >= 5 ? (
    <span className="mr-2 align-[3px] rounded bg-ink px-1.5 py-0.5 font-sans text-[10px] font-bold uppercase tracking-[0.12em] text-paper">Big story</span>
  ) : null;
}

function Teaches({ i }: { i: Item }) {
  return i.explanation.concept ? (
    <Link href={ideaHref(i.explanation.concept)} className="text-[12.5px] text-mute">
      Teaches <b className="font-semibold text-ink underline decoration-line underline-offset-[3px] hover:decoration-ink">{i.explanation.concept}</b>
    </Link>
  ) : (
    <span className="text-[12.5px] uppercase tracking-[0.12em] text-mute">{topic(i)}</span>
  );
}

export default function StoriesView() {
  const s = useShell();
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sideId, setSideId] = useState<SideId>("money");
  const [secId, setSecId] = useState("all");
  const [sort, setSort] = useState<"rank" | "time">("rank");
  const [shown, setShown] = useState(12);
  const [open, setOpen] = useState<string | null>(null);
  const [region, setRegion] = useState<Region>("all");

  useEffect(() => {
    apiFetch<{ items: Item[] }>("/feed?limit_n=100")
      .then((r) => setItems(r.items))
      .catch(() => setErr("Could not load stories. Try again in a moment."));
  }, []);

  const pick = (sd: SideId) => {
    setSideId(sd);
    setSecId("all");
    setSort("rank");
    setShown(12);
    setOpen(null);
  };
  const pickSec = (id: string) => {
    setSecId(id);
    setSort("rank");
    setShown(12);
    setOpen(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));

  const sd = SIDES[sideId];
  const here = (items ?? []).filter((i) => inRegion(i, region));
  const pool = here.filter((i) => side(i) === sideId);
  const count = (id: SideId) => here.filter((i) => side(i) === id).length;

  // An opened story shows as its full card, with a way back to the short version.
  const opened = (i: Item) => (
    <div key={i.id} className="py-6">
      <button onClick={() => setOpen(null)} className="mb-3 text-[13px] text-mute">
        <span className="u">Show less</span>
      </button>
      <ExplainCard item={i} saved={s.savedIds.has(i.id)} onToggleSave={s.toggleSave} />
    </div>
  );

  // wide: time | headline | idea on one line. stack (narrow columns and phones): headline and time, idea below.
  const row = (i: Item, left: string, k: number, stack = false) =>
    open === i.id ? (
      opened(i)
    ) : (
      <div
        key={i.id}
        className={`rise grid w-full gap-x-4 gap-y-1 items-baseline py-3.5 border-b border-line text-left grid-cols-[minmax(0,1fr)_auto] ${
          stack ? "" : "sm:grid-cols-[72px_minmax(0,1fr)_auto]"
        }`}
        style={{ ["--i" as string]: k }}
      >
        <span className={`col-start-2 row-start-1 text-[12.5px] text-mute tabular-nums whitespace-nowrap ${stack ? "" : "sm:col-start-1"}`}>{left}</span>
        <button
          onClick={() => toggle(i.id)}
          className={`col-start-1 row-start-1 text-left font-display text-[17px] font-semibold leading-snug ${stack ? "" : "sm:col-start-2"}`}
        >
          <Big i={i} />
          <span className="u">{headline(i.explanation)}</span>
        </button>
        <span className={`col-start-1 row-start-2 whitespace-nowrap ${stack ? "" : "sm:col-start-3 sm:row-start-1 sm:text-right"}`}>
          <Teaches i={i} />
        </span>
      </div>
    );

  const summary = (i: Item, size: "lead" | "band" | "sec", kicker?: string) =>
    open === i.id ? (
      opened(i)
    ) : (
      <article key={i.id} className="rise">
        {kicker && <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-red-ink">{kicker}</p>}
        <button onClick={() => toggle(i.id)} className="text-left">
          {size === "lead" ? (
            <h2 className="mt-2.5 mb-3 font-display opsz font-semibold text-[clamp(30px,3.6vw,44px)] leading-[1.05] tracking-[-0.025em]">
              <span className="hl">{headline(i.explanation)}</span>
            </h2>
          ) : (
            <h3 className={`mt-2 mb-1.5 font-display font-semibold leading-tight ${size === "band" ? "text-[26px] tracking-[-0.015em]" : "text-[21px]"}`}>
              <Big i={i} />
              <span className="u">{headline(i.explanation)}</span>
            </h3>
          )}
        </button>
        <p className={`font-display ${size === "lead" ? "text-[18px] leading-relaxed max-w-[62ch]" : size === "band" ? "text-[17.5px] leading-relaxed line-clamp-3" : "text-[15.5px] leading-normal line-clamp-3"}`}>
          {i.explanation.tldr}
        </p>
        <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 items-baseline">
          <Teaches i={i} />
          <span className="text-[12.5px] text-mute">
            {i.source} · {timeAgo(i.published_at)}
          </span>
        </div>
        {size === "lead" && (
          <button onClick={() => toggle(i.id)} className="mt-3.5 text-[13.5px] font-semibold">
            <span className="u">Read more</span> →
          </button>
        )}
      </article>
    );

  const overview = () => (
    <>
      {sd.secs.map((x) => {
        const r = byRank(pool.filter(x.has));
        if (!r.length) return null;
        return (
          <section key={x.id} className="grid lg:grid-cols-[250px_minmax(0,1fr)] gap-x-10 gap-y-5 py-8 border-b-[3px] border-ink lg:items-center">
            <div>
              <h2 className="font-display opsz font-extrabold text-[44px] leading-[0.95] tracking-[-0.035em]">{x.name}</h2>
              <p className="mt-2.5 text-[15px] leading-snug text-mute">{x.desc}</p>
              <button onClick={() => pickSec(x.id)} className="mt-4 text-[15px] font-semibold">
                <span className="u">All {r.length} in {x.name}</span> →
              </button>
            </div>
            <div className="grid lg:grid-cols-2 gap-x-9 gap-y-4 lg:items-center">
              {summary(r[0], "band", "Most important")}
              <div className="[&>div:first-child]:pt-0">
                {r.slice(1, 4).map((i, k) => (
                  row(i, timeAgo(i.published_at), k, true)
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </>
  );

  const sectionPage = (x: Section) => {
    const all = pool.filter(x.has);
    const r = byRank(all);
    const top = r.slice(0, 3);
    const rest = sort === "rank" ? r.slice(3) : byTime(all).filter((i) => !top.includes(i));
    if (!r.length) return <p className="py-10 text-mute">No stories in {x.name} yet today.</p>;
    return (
      <>
        <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-11 pt-8">
          {summary(r[0], "lead", `${x.name} · most important now`)}
          <div className="grid gap-6 content-start">
            {top.slice(1).map((i) => (
              <div key={i.id} className="border-t-[3px] border-ink pt-3">
                {summary(i, "sec")}
              </div>
            ))}
          </div>
        </div>
        {rest.length > 0 && (
          <>
            <div className="mt-11 flex items-baseline justify-between gap-3 border-b border-ink pb-2.5">
              <h3 className="text-[11px] uppercase tracking-[0.14em] font-semibold">More in {x.name}</h3>
              <div role="group" aria-label="Order" className="inline-flex rounded-full border border-line p-[3px] text-[12.5px]">
                {(["rank", "time"] as const).map((v) => (
                  <button
                    key={v}
                    aria-pressed={sort === v}
                    onClick={() => setSort(v)}
                    className={`rounded-full px-3 py-1 ${sort === v ? "bg-ink text-paper" : "text-mute hover:text-ink"}`}
                  >
                    {v === "rank" ? "Most important" : "Latest"}
                  </button>
                ))}
              </div>
            </div>
            {rest.slice(0, shown).map((i, k) => (
              row(i, sort === "rank" ? timeAgo(i.published_at) : clock(i), k)
            ))}
            {rest.length > shown && (
              <button onClick={() => setShown((n) => n + 20)} className="mt-5 text-[13.5px] font-semibold">
                <span className="u">Show {rest.length - shown} more</span>
              </button>
            )}
          </>
        )}
      </>
    );
  };

  const cur = sd.secs.find((x) => x.id === secId);
  // Sections with no stories (Conflict, most days) stay out of the tabs.
  const secs = sd.secs.filter((x) => x.id === secId || pool.some(x.has));
  const tabs = [{ id: "all", name: "Overview", n: pool.length }].concat(secs.map((x) => ({ id: x.id, name: x.tab ?? x.name, n: pool.filter(x.has).length })));
  const many = tabs.length > 5;

  return (
    <>
      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="text-[11px] uppercase tracking-[0.14em] font-semibold text-mute">Region</span>
        <div role="group" aria-label="Region" className="inline-flex flex-wrap rounded-full border border-line p-[3px] text-[13px]">
          {REGIONS.map(([v, label]) => (
            <button
              key={v}
              aria-pressed={region === v}
              onClick={() => {
                setRegion(v);
                setOpen(null);
                setShown(12);
              }}
              className={`rounded-full px-3.5 py-1.5 ${region === v ? "bg-ink text-paper" : "text-mute hover:text-ink"}`}
            >
              {label}
              {items && <span className="ml-1.5 text-[11.5px] opacity-70">{(items ?? []).filter((i) => v === "all" || i.explanation.region === v).length}</span>}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 border-b-[3px] border-ink">
        {(Object.keys(SIDES) as SideId[]).map((id, k) => (
          <button
            key={id}
            aria-pressed={sideId === id}
            onClick={() => pick(id)}
            className={`flex flex-wrap items-baseline gap-x-3.5 gap-y-1 pt-6 pb-4 -mb-[3px] border-b-[6px] text-left ${
              k ? "pl-5 sm:pl-7 border-l border-l-line" : ""
            } ${sideId === id ? "border-b-vermilion" : "border-b-transparent"}`}
          >
            <span
              className={`font-display opsz font-extrabold text-[40px] sm:text-[64px] leading-[0.9] tracking-[-0.045em] transition-colors duration-300 ${
                sideId === id ? "text-ink" : "text-[#c9c0ae] hover:text-mute"
              }`}
            >
              {SIDES[id].name}
            </span>
            <span className="hidden md:block max-w-[24ch] text-[13.5px] leading-snug text-mute">
              {items ? `${count(id)} stories on ${SIDES[id].desc}` : SIDES[id].desc}
            </span>
          </button>
        ))}
      </div>

      <nav aria-label="Sections" className="flex overflow-x-auto border-b border-line mt-5">
        {tabs.map((t, k) => (
          <button
            key={t.id}
            aria-pressed={secId === t.id}
            onClick={() => pickSec(t.id)}
            className={`sm:flex-1 text-left whitespace-nowrap pt-1.5 pb-3.5 -mb-px border-b-4 font-display font-bold text-[22px] ${many ? "sm:text-[22px]" : "sm:text-[30px]"} leading-none tracking-[-0.03em] transition-colors ${
              k ? `px-5 ${many ? "sm:px-4" : "sm:px-6"} border-l border-l-line` : `pr-5 ${many ? "sm:pr-4" : "sm:pr-6"}`
            } ${secId === t.id ? "text-ink border-b-vermilion" : "text-[#b3aa98] border-b-transparent hover:text-ink"}`}
          >
            {t.name}
            {items && <sup className="ml-1 font-sans text-[12px] font-semibold text-mute align-[0.9em]">{t.n}</sup>}
          </button>
        ))}
      </nav>

      {err && <p role="alert" className="mt-8 text-sm text-bad">{err}</p>}
      {!items && !err && (
        <div className="mt-8 grid lg:grid-cols-2 gap-10">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      )}
      {items && (cur ? sectionPage(cur) : overview())}
      {items && !cur && !pool.length && <p className="py-10 text-mute">No {sd.name} stories for this region yet.</p>}
    </>
  );
}
