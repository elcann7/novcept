// the engine's view of the phone's own storage: zustand stores + the sqlite plays log.
// changes that come from the cloud are written while `applying` is set, so the store
// subscriptions in runtime.ts do not send them straight back.
import { LIKED_KEY, useLibrary } from "../../store/library";
import { PLAYLISTS_KEY, usePlaylists } from "../../store/playlists";
import { addPlaysQuietly, clearPlays, maxPlayId, playKeys, playsPage } from "../../store/plays";
import { DEFAULTS, useSettings } from "../../store/settings";
import { writeJson } from "../../store/storage";
import type { LocalAdapter } from "./types";

export const applying = { current: false };

function quietly(change: () => void) {
  applying.current = true;
  try {
    change();
  } finally {
    applying.current = false;
  }
}

export const localAdapter: LocalAdapter = {
  likes: () => useLibrary.getState().liked,

  applyLikes: ({ add, remove }) =>
    quietly(() => {
      const drop = new Set(remove);
      const liked = [...add, ...useLibrary.getState().liked.filter((track) => !drop.has(track.id))];
      writeJson(LIKED_KEY, liked);
      useLibrary.setState((state) => ({ liked, tasteVersion: state.tasteVersion + 1 }));
    }),

  playlists: () => usePlaylists.getState().playlists,

  applyPlaylists: ({ upsert, remove }) =>
    quietly(() => {
      const incoming = new Map(upsert.map((playlist) => [playlist.id, playlist]));
      const drop = new Set(remove);
      const kept = usePlaylists
        .getState()
        .playlists.filter((playlist) => !drop.has(playlist.id))
        .map((playlist) => incoming.get(playlist.id) ?? playlist);
      const have = new Set(kept.map((playlist) => playlist.id));
      const fresh = upsert.filter((playlist) => !have.has(playlist.id)).sort((a, b) => b.createdAt - a.createdAt);
      const playlists = [...fresh, ...kept];
      writeJson(PLAYLISTS_KEY, playlists);
      usePlaylists.setState({ playlists });
    }),

  playKeys,
  maxPlayId,
  playsPage,
  addPlays: addPlaysQuietly,

  profile: () => {
    const { displayName, handle, avatarUri } = useSettings.getState();
    return { displayName, handle, avatarUri };
  },
  applyProfile: (change) => quietly(() => useSettings.getState().set(change)),
};

/** "sign out and delete what is on this phone": the synced things only (likes, playlists, plays, profile) */
export function clearLocalData() {
  quietly(() => {
    writeJson(LIKED_KEY, []);
    writeJson(PLAYLISTS_KEY, []);
    useLibrary.setState((state) => ({ liked: [], tasteVersion: state.tasteVersion + 1 }));
    usePlaylists.setState({ playlists: [] });
    clearPlays();
    useSettings.getState().set({ displayName: DEFAULTS.displayName, handle: DEFAULTS.handle, avatarUri: null });
  });
}
