// a real photo of an artist for the profile: the artist page's header image, found once and kept in kv
import { useEffect, useState } from "react";
import { readJson, writeJson } from "../store/storage";
import { artist } from "./youtube";

const KEY = (id: string) => `artistPhoto.v1.${id}`;
const memory = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();

const cached = (id: string) => memory.get(id) ?? readJson<string | null>(KEY(id), null) ?? "";

function load(id: string): Promise<string> {
  let job = inflight.get(id);
  if (!job) {
    job = artist(id)
      .then((page) => page.artwork || "")
      .catch(() => "")
      .then((uri) => {
        if (uri) {
          memory.set(id, uri);
          writeJson(KEY(id), uri);
        }
        inflight.delete(id);
        return uri;
      });
    inflight.set(id, job);
  }
  return job;
}

/** the artist's own photo when it has an id (cached), else the cover of their top track */
export function useArtistPhoto(artistId: string | null, fallback: string): string {
  const [uri, setUri] = useState(() => (artistId ? cached(artistId) : ""));
  useEffect(() => {
    if (!artistId) return;
    const have = cached(artistId);
    if (have) return setUri(have);
    let live = true;
    void load(artistId).then((found) => live && found && setUri(found));
    return () => {
      live = false;
    };
  }, [artistId]);
  return uri || fallback;
}
