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
