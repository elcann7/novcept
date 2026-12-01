// the cards of the search tab; each opens a page of songs and playlists

import type { Key } from "../i18n";

export interface Category {
  id: string;
  /** the dictionary key of its name (`cat.<id>` / `mood.<id>`): the name is translated at render time */
  label: Key;
  query: string;
}

export const CATEGORIES: Category[] = [
  { id: "pop", label: "cat.pop", query: "pop hits" },
  { id: "hiphop", label: "cat.hiphop", query: "hip hop hits" },
  { id: "rnb", label: "cat.rnb", query: "r&b hits" },
  { id: "electronic", label: "cat.electronic", query: "electronic dance hits" },
  { id: "rock", label: "cat.rock", query: "rock hits" },
  { id: "latin", label: "cat.latin", query: "latin hits reggaeton" },
  { id: "kpop", label: "cat.kpop", query: "k-pop hits" },
  { id: "slowed", label: "cat.slowed", query: "slowed reverb" },
  { id: "chill", label: "cat.chill", query: "chill lofi" },
  { id: "workout", label: "cat.workout", query: "workout music" },
  { id: "romantic", label: "cat.romantic", query: "romantic love songs" },
  { id: "sad", label: "cat.sad", query: "sad songs" },
  { id: "turkpop", label: "cat.turkpop", query: "türkçe pop hit" },
  { id: "rus", label: "cat.rus", query: "русская поп музыка хиты" },
  { id: "azpop", label: "cat.azpop", query: "azəri pop mahnılar" },
  { id: "classic", label: "cat.classic", query: "classical music" },
];

/** moods on the home screen (youtube music's own mood filters); they open the same category page */
export const MOODS: Category[] = [
  { id: "mood-workout", label: "mood.workout", query: "workout motivation songs" },
  { id: "mood-energize", label: "mood.energize", query: "energy boost upbeat hits" },
  { id: "mood-relax", label: "mood.relax", query: "relaxing calm music" },
  { id: "mood-feelgood", label: "mood.feelgood", query: "feel good songs" },
  { id: "mood-commute", label: "mood.commute", query: "road trip driving songs" },
  { id: "mood-party", label: "mood.party", query: "party dance hits" },
  { id: "mood-romance", label: "mood.romance", query: "romantic love songs" },
  { id: "mood-sad", label: "mood.sad", query: "sad songs" },
  { id: "mood-focus", label: "mood.focus", query: "focus study music" },
  { id: "mood-sleep", label: "mood.sleep", query: "sleep music calm" },
];

export const categoryById = (id: string) => [...CATEGORIES, ...MOODS].find((category) => category.id === id);
