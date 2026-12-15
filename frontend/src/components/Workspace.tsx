"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { apiFetch } from "@/lib/api";
import type { Item } from "@/lib/types";
import ExplainCard, { CardSkeleton } from "./ExplainCard";


const GUEST_PROMPT: Record<"explain" | "saved" | "you", { title: string; body: string }> = {
  explain: {
    title: "Explain any headline you find.",
    body: "Paste a headline, an article or a link, and Plainly writes a deep dive: what happened, how it works, and what it means for you.",
  },
  saved: {
    title: "Keep the stories worth rereading.",
    body: "Save any deep dive and it waits here. Your saves also shape your daily briefing.",
  },
  you: {
    title: "See the news through your own situation.",
    body: "Tell Plainly whether you rent, what debts you carry and how you work. Every deep dive then shows how the story could reach you. It stays private.",
  },
};

export function SignUpPrompt({ tab }: { tab: "explain" | "saved" | "you" }) {
  const { title, body } = GUEST_PROMPT[tab];
  return (
    <div className="text-center py-16">
      <p className="font-display text-2xl">{title}</p>
      <p className="text-mute mt-2 max-w-sm mx-auto leading-relaxed">{body}</p>
      <Link href="/signup" className="press inline-block mt-5 bg-vermilion text-white rounded-full px-5 py-2.5 text-sm font-medium hover:brightness-95">
        Sign up free
      </Link>
      <p className="mt-3 text-sm text-mute">
        Already have an account?{" "}
        <Link href="/login" className="text-ink underline underline-offset-4 decoration-line hover:decoration-ink">
          Sign in
        </Link>
      </p>
    </div>
  );
}

type SaveProps = { savedIds: Set<string>; onToggleSave?: (i: Item, on: boolean) => void };


export function Explain({ onDone, savedIds, onToggleSave, initial = "" }: SaveProps & { onDone: (i: Item) => void; initial?: string }) {
  const [input, setInput] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<Item | null>(null);

  // a question sent from the home page's Explain box runs once on arrival
  const started = useRef(false);
  useEffect(() => {
    if (initial && !started.current) {
      started.current = true;
      run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  async function run(e?: React.FormEvent) {
    e?.preventDefault();
    const v = input.trim();
    if (!v) return;
    setLoading(true);
    setErr(null);
    setResult(null);
    const isUrl = /^https?:\/\/\S+$/i.test(v);
    try {
      const item = await apiFetch<Item>("/explain", {
        method: "POST",
        body: JSON.stringify(isUrl ? { url: v } : { text: v }),
      });
      setResult(item);
      onDone(item);
    } catch (e: unknown) {
      const m = e instanceof Error ? e.message : "Something went wrong.";
      const detail = m.match(/"detail":"([^"]+)"/)?.[1];
      setErr(detail || "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <form onSubmit={run}>
        <label htmlFor="q" className="block font-display text-2xl tracking-tight mb-3">
          Paste a headline, an article, or a link.
        </label>
        <textarea
          id="q"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run(e as unknown as React.FormEvent);
          }}
          rows={5}
          maxLength={20000}
          placeholder="e.g. Why is inflation still high even though rates went up?"
          className="w-full bg-card border border-line rounded-2xl p-4 text-[15px] leading-relaxed placeholder:text-mute/70 focus:outline-none focus:border-ink transition-colors resize-y"
        />
        <div className="mt-3 flex items-center justify-between gap-4">
          <p className="text-xs text-mute">Cmd or Ctrl + Enter to run. Saved automatically. 15 per hour.</p>
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="press bg-vermilion text-white rounded-full px-6 py-2.5 text-sm font-medium hover:brightness-95 disabled:opacity-40"
          >
            {loading ? "Writing your deep dive..." : "Break it down"}
          </button>
        </div>
      </form>

      <div className="mt-8" aria-live="polite">
        {err && <p role="alert" className="text-bad text-sm">{err}</p>}
        {loading && <CardSkeleton />}
        {result && !loading && (
          <ExplainCard key={result.id} item={result} defaultOpen saved={savedIds.has(result.id)} onToggleSave={onToggleSave} />
        )}
      </div>
    </div>
  );
}

export function Saved({ items, savedIds, onToggleSave, onExplain }: SaveProps & { items: Item[]; onExplain: () => void }) {
  if (items.length === 0)
    return (
      <div className="text-center py-16">
        <p className="font-display text-2xl">No saved articles yet.</p>
        <p className="text-mute mt-2 max-w-sm mx-auto leading-relaxed">
          Anything you write in Explain is saved here. You can also save a deep dive from the Feed.
        </p>
        <button onClick={onExplain} className="press mt-5 bg-ink text-paper rounded-full px-5 py-2.5 text-sm font-medium">
          Explain something
        </button>
      </div>
    );
  return (
    <div className="grid lg:grid-cols-2 gap-x-10 gap-y-10 items-start">
      {items.map((it, i) => (
        <ExplainCard key={it.id} item={it} index={Math.min(i, 6)} saved={savedIds.has(it.id)} onToggleSave={onToggleSave} />
      ))}
    </div>
  );
}
