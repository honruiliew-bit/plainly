"use client";

import { useRouter } from "next/navigation";
import PageTitle from "@/components/PageTitle";
import { Saved, SignUpPrompt } from "@/components/Workspace";
import { useShell } from "@/components/Shell";

export default function SavedPage() {
  const s = useShell();
  const router = useRouter();
  return (
    <>
      <PageTitle title="Saved">{s.guest ? null : `${s.saved.length} ${s.saved.length === 1 ? "story" : "stories"}`}</PageTitle>
      {s.guest ? (
        <SignUpPrompt tab="saved" />
      ) : (
        <Saved items={s.saved} savedIds={s.savedIds} onToggleSave={s.toggleSave} onExplain={() => router.push("/dashboard/explain")} />
      )}
    </>
  );
}
