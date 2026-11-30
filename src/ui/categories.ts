// the cards of the search tab; each opens a page of songs and playlists

export interface Category {
  id: string;
  title: string;
  query: string;
}

export const CATEGORIES: Category[] = [
  { id: "pop", title: "Pop", query: "pop hits" },
  { id: "hiphop", title: "Hip-hop", query: "hip hop hits" },
  { id: "rnb", title: "R&B", query: "r&b hits" },
  { id: "electronic", title: "Elektronik", query: "electronic dance hits" },
  { id: "rock", title: "Rok", query: "rock hits" },
  { id: "latin", title: "Latın", query: "latin hits reggaeton" },
  { id: "kpop", title: "K-pop", query: "k-pop hits" },
  { id: "slowed", title: "Slowed + Reverb", query: "slowed reverb" },
  { id: "chill", title: "Sakit", query: "chill lofi" },
  { id: "workout", title: "İdman", query: "workout music" },
  { id: "romantic", title: "Romantik", query: "romantic love songs" },
  { id: "sad", title: "Kədərli", query: "sad songs" },
  { id: "turkpop", title: "Türk pop", query: "türkçe pop hit" },
  { id: "rus", title: "Rus pop", query: "русская поп музыка хиты" },
  { id: "azpop", title: "Azəri", query: "azəri pop mahnılar" },
  { id: "classic", title: "Klassik", query: "classical music" },
];

/** moods on the home screen (youtube music's own mood filters); they open the same category page */
export const MOODS: Category[] = [
  { id: "mood-workout", title: "Məşq", query: "workout motivation songs" },
  { id: "mood-energize", title: "Enerji", query: "energy boost upbeat hits" },
  { id: "mood-relax", title: "Rahatla", query: "relaxing calm music" },
  { id: "mood-feelgood", title: "Xoş əhval", query: "feel good songs" },
  { id: "mood-commute", title: "Yolda", query: "road trip driving songs" },
  { id: "mood-party", title: "Parti", query: "party dance hits" },
  { id: "mood-romance", title: "Romantik", query: "romantic love songs" },
  { id: "mood-sad", title: "Kədərli", query: "sad songs" },
  { id: "mood-focus", title: "Fokus", query: "focus study music" },
  { id: "mood-sleep", title: "Yuxu", query: "sleep music calm" },
];

export const categoryById = (id: string) => [...CATEGORIES, ...MOODS].find((category) => category.id === id);
