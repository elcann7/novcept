// the colored cards of the search tab; each opens a page of songs and playlists
export interface Category {
  id: string;
  title: string;
  query: string;
  color: string;
}

export const CATEGORIES: Category[] = [
  { id: "pop", title: "Pop", query: "pop hits", color: "#E13300" },
  { id: "hiphop", title: "Hip-hop", query: "hip hop hits", color: "#BA5D07" },
  { id: "rnb", title: "R&B", query: "r&b hits", color: "#8D67AB" },
  { id: "electronic", title: "Elektronik", query: "electronic dance hits", color: "#1E3264" },
  { id: "rock", title: "Rok", query: "rock hits", color: "#B02897" },
  { id: "latin", title: "Latın", query: "latin hits reggaeton", color: "#E8115B" },
  { id: "kpop", title: "K-pop", query: "k-pop hits", color: "#148A08" },
  { id: "slowed", title: "Slowed + Reverb", query: "slowed reverb", color: "#477D95" },
  { id: "chill", title: "Sakit", query: "chill lofi", color: "#27856A" },
  { id: "workout", title: "İdman", query: "workout music", color: "#D84000" },
  { id: "romantic", title: "Romantik", query: "romantic love songs", color: "#7358FF" },
  { id: "sad", title: "Kədərli", query: "sad songs", color: "#503750" },
  { id: "turkpop", title: "Türk pop", query: "türkçe pop hit", color: "#E91429" },
  { id: "rus", title: "Rus pop", query: "русская поп музыка хиты", color: "#056952" },
  { id: "azpop", title: "Azəri", query: "azəri pop mahnılar", color: "#0D73EC" },
  { id: "classic", title: "Klassik", query: "classical music", color: "#777777" },
];

export const categoryById = (id: string) => CATEGORIES.find((category) => category.id === id);
