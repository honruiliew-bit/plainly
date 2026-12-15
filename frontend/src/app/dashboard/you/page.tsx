"use client";

import PageTitle from "@/components/PageTitle";
import ProfileView from "@/components/ProfileView";
import { SignUpPrompt } from "@/components/Workspace";
import { useShell } from "@/components/Shell";

export default function YouPage() {
  const s = useShell();
  return (
    <>
      <PageTitle title="You">Your briefing is written around this.</PageTitle>
      {s.guest ? <SignUpPrompt tab="you" /> : <div className="max-w-3xl"><ProfileView /></div>}
    </>
  );
}
