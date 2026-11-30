// the colored cards of the search tab; each opens a page of songs and playlists
import { categoryTints } from "./theme";

export interface Category {
  id: string;
  title: string;
  query: string;
  color: string;
}

export const CATEGORIES: Category[] = [
  { id: "pop", title: "Pop", query: "pop hits", color: categoryTints[0] },
  { id: "hiphop", title: "Hip-hop", query: "hip hop hits", color: categoryTints[1] },
  { id: "rnb", title: "R&B", query: "r&b hits", color: categoryTints[2] },
  { id: "electronic", title: "Elektronik", query: "electronic dance hits", color: categoryTints[3] },
  { id: "rock", title: "Rok", query: "rock hits", color: categoryTints[4] },
  { id: "latin", title: "Latın", query: "latin hits reggaeton", color: categoryTints[5] },
  { id: "kpop", title: "K-pop", query: "k-pop hits", color: categoryTints[6] },
  { id: "slowed", title: "Slowed + Reverb", query: "slowed reverb", color: categoryTints[7] },
  { id: "chill", title: "Sakit", query: "chill lofi", color: categoryTints[8] },
  { id: "workout", title: "İdman", query: "workout music", color: categoryTints[9] },
  { id: "romantic", title: "Romantik", query: "romantic love songs", color: categoryTints[10] },
  { id: "sad", title: "Kədərli", query: "sad songs", color: categoryTints[11] },
  { id: "turkpop", title: "Türk pop", query: "türkçe pop hit", color: categoryTints[12] },
  { id: "rus", title: "Rus pop", query: "русская поп музыка хиты", color: categoryTints[13] },
  { id: "azpop", title: "Azəri", query: "azəri pop mahnılar", color: categoryTints[14] },
  { id: "classic", title: "Klassik", query: "classical music", color: categoryTints[15] },
];

/** moods on the home screen (youtube music's own mood filters); they open the same category page */
export const MOODS: Category[] = [
  { id: "mood-workout", title: "Məşq", query: "workout motivation songs", color: categoryTints[9] },
  { id: "mood-energize", title: "Enerji", query: "energy boost upbeat hits", color: categoryTints[0] },
  { id: "mood-relax", title: "Rahatla", query: "relaxing calm music", color: categoryTints[8] },
  { id: "mood-feelgood", title: "Xoş əhval", query: "feel good songs", color: categoryTints[1] },
  { id: "mood-commute", title: "Yolda", query: "road trip driving songs", color: categoryTints[3] },
  { id: "mood-party", title: "Parti", query: "party dance hits", color: categoryTints[4] },
  { id: "mood-romance", title: "Romantik", query: "romantic love songs", color: categoryTints[10] },
  { id: "mood-sad", title: "Kədərli", query: "sad songs", color: categoryTints[11] },
  { id: "mood-focus", title: "Fokus", query: "focus study music", color: categoryTints[7] },
  { id: "mood-sleep", title: "Yuxu", query: "sleep music calm", color: categoryTints[15] },
];

export const categoryById = (id: string) => [...CATEGORIES, ...MOODS].find((category) => category.id === id);
