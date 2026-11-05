// the colored cards of the search tab; each opens a page of songs and playlists
export interface Category {
  id: string;
  title: string;
  query: string;
  color: string;
}

export const CATEGORIES: Category[] = [
  { id: "azpop", title: "Azəri pop", query: "azəri pop mahnılar", color: "#E13300" },
  { id: "meyxana", title: "Meyxana", query: "meyxana", color: "#8D67AB" },
  { id: "azrap", title: "Azəri rep", query: "azəri rep", color: "#1E3264" },
  { id: "slowed", title: "Slowed + Reverb", query: "slowed reverb azəri", color: "#477D95" },
  { id: "turkpop", title: "Türk pop", query: "türk pop hit", color: "#E8115B" },
  { id: "romantic", title: "Romantik", query: "romantik azəri mahnılar", color: "#B02897" },
  { id: "sad", title: "Kədərli", query: "kədərli mahnılar", color: "#503750" },
  { id: "workout", title: "İdman", query: "workout music", color: "#148A08" },
  { id: "rus", title: "Rus pop", query: "русская поп музыка хиты", color: "#BA5D07" },
  { id: "mugam", title: "Muğam", query: "muğam", color: "#7358FF" },
  { id: "remix", title: "Remiks", query: "azəri remix", color: "#D84000" },
  { id: "night", title: "Gecə", query: "gecə üçün sakit mahnılar", color: "#27856A" },
];

export const categoryById = (id: string) => CATEGORIES.find((category) => category.id === id);
