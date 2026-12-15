"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetch } from "@/lib/api";
import type { Item, Profile } from "@/lib/types";
import { ProfileContext } from "@/lib/profileContext";

type ShellCtx = {
  guest: boolean;
  saved: Item[];
  savedIds: Set<string>;
  toggleSave?: (item: Item, on: boolean) => void;
  addSaved: (item: Item) => void;
};

const Ctx = createContext<ShellCtx>({ guest: true, saved: [], savedIds: new Set(), addSaved: () => {} });
export const useShell = () => useContext(Ctx);
/** sessionStorage key for text sent from the home Explain box to the Explain page */
export const EXPLAIN_HANDOFF = "plainly-explain";

/** Loads the reader's saves and profile once for every page under /dashboard. */
export default function Shell({ guest, children }: { guest: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [saved, setSaved] = useState<Item[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (guest) {
      setLoaded(true);
      return;
    }
    apiFetch<{ items: Item[] }>("/saved").then((d) => setSaved(d.items)).catch(() => {});
    apiFetch<{ profile: Profile | null }>("/profile")
      .then((d) => setProfile(d.profile))
      .catch(() => {})
      .finally(() => setLoaded(true));
  }, [guest]);

  const toggleSave = useCallback(async (item: Item, on: boolean) => {
    setSaved((s) => (on ? [item, ...s.filter((x) => x.id !== item.id)] : s.filter((x) => x.id !== item.id)));
    try {
      await apiFetch(on ? "/save" : "/unsave", { method: "POST", body: JSON.stringify({ id: item.id }) });
    } catch {
      setSaved((s) => (on ? s.filter((x) => x.id !== item.id) : [item, ...s])); // put it back if the server refused
    }
  }, []);
  const addSaved = useCallback((item: Item) => setSaved((s) => [item, ...s.filter((x) => x.id !== item.id)]), []);

  return (
    <Ctx.Provider value={{ guest, saved, savedIds: new Set(saved.map((s) => s.id)), toggleSave: guest ? undefined : toggleSave, addSaved }}>
      <ProfileContext.Provider value={{ profile, loaded, setProfile, openProfile: () => router.push("/dashboard/you"), guest }}>
        {children}
      </ProfileContext.Provider>
    </Ctx.Provider>
  );
}
