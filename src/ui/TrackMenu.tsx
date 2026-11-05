import { router } from "expo-router";
import { create } from "zustand";
import type { Track } from "../services/types";

// the "..." sheet of a song. it is a real screen (app/track-menu.tsx, a native
// form sheet), not a Modal: a Modal opened over the player modal stayed behind,
// invisible, after the player closed and swallowed every touch.
export const useTrackMenu = create<{ track: Track | null }>(() => ({ track: null }));

export function openTrackMenu(track: Track) {
  useTrackMenu.setState({ track });
  router.push("/track-menu");
}
