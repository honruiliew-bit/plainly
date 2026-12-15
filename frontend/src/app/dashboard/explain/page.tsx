"use client";

import { useEffect, useState } from "react";
import PageTitle from "@/components/PageTitle";
import { Explain, SignUpPrompt } from "@/components/Workspace";
import { useShell, EXPLAIN_HANDOFF as HANDOFF } from "@/components/Shell";


export default function ExplainPage() {
  const s = useShell();
  const [q, setQ] = useState<string | null>(null);

  // text sent from the home page's Explain box (kept out of the URL: articles are long)
  useEffect(() => {
    setQ(sessionStorage.getItem(HANDOFF) ?? "");
    sessionStorage.removeItem(HANDOFF);
  }, []);

  return (
    <>
      <PageTitle title="Explain">Anything you read and didn&apos;t understand.</PageTitle>
      {s.guest ? (
        <SignUpPrompt tab="explain" />
      ) : (
        q !== null && (
          <div className="max-w-3xl">
            <Explain initial={q} savedIds={s.savedIds} onToggleSave={s.toggleSave} onDone={s.addSaved} />
          </div>
        )
      )}
    </>
  );
}
