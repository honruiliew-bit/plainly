"use client";

import { redirect } from "next/navigation";
import { PROFILES_ON } from "@/lib/profileContext";
import PageTitle from "@/components/PageTitle";
import ProfileView from "@/components/ProfileView";
import { SignUpPrompt } from "@/components/Workspace";
import { useShell } from "@/components/Shell";

export default function YouPage() {
  const s = useShell();
  if (!PROFILES_ON) redirect("/dashboard");
  return (
    <>
      <PageTitle title="You">Personal notes on each story are written around this.</PageTitle>
      {s.guest ? <SignUpPrompt tab="you" /> : <div className="max-w-3xl"><ProfileView /></div>}
    </>
  );
}
