"use client";

import { createContext, useContext } from "react";
import type { Profile } from "./types";

export type ProfileCtx = {
  profile: Profile | null;
  loaded: boolean;
  setProfile: (p: Profile) => void;
  openProfile: () => void;
  guest: boolean;
};

export const ProfileContext = createContext<ProfileCtx>({
  profile: null,
  loaded: false,
  setProfile: () => {},
  openProfile: () => {},
  guest: false,
});

export const useProfile = () => useContext(ProfileContext);

// shortcut: the profile and personal notes are off until there is legal advice (personal notes get close to financial advice).
// Set to true to bring back "Your profile", the You page and the personal note on each story.
export const PROFILES_ON = false;
