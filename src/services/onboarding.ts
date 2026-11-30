// the artists offered on the taste onboarding: a broad international set, not one region.
// names are looked up on youtube music (first artist result that really is that name),
// and the countries' and the world's chart artists fill the rest. cached for a week.
import type { CollectionCard } from "./types";
import { chartArtists, searchArtists } from "./youtube";
import { readJson, writeJson } from "../store/storage";

// ordered so the first screen already mixes regions and genres
const NAMES = [
  "Taylor Swift", "Arctic Monkeys", "Hepsi", "Harry Styles", "Bad Bunny", "Semicenk",
  "Drake", "Mahir", "The Weeknd", "Tarkan", "Dua Lipa", "BTS",
  "Rauf & Faik", "Billie Eilish", "Ezhel", "Eminem", "Rosalía", "Mabel Matiz",
  "Coldplay", "Kendrick Lamar", "Sezen Aksu", "Ariana Grande", "Imagine Dragons", "Aygün Kazımova",
  "Ed Sheeran", "Travis Scott", "Zivert", "BLACKPINK", "Roya", "Post Malone",
  "Queen", "Shakira", "Reynmen", "Olivia Rodrigo", "Linkin Park", "Nigar Jamal",
  "Daft Punk", "SZA", "Murat Boz", "Max Korzh", "Pink Floyd", "Sabrina Carpenter",
  "David Guetta", "Rihanna", "Teoman", "Stray Kids", "Duman", "Kanye West",
  "Metallica", "Bruno Mars", "Mustafa Ceceli", "NewJeans", "Adele", "Uzeyir Mehdizade",
];

const KEY = "onboarding.artists.v3";
const WEEK = 7 * 24 * 60 * 60 * 1000;
const CONCURRENCY = 6;

const plain = (value: string) =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, "");

async function lookUp(name: string): Promise<CollectionCard | null> {
  const found = await searchArtists(name).catch(() => []);
  const wanted = plain(name);
  return (
    found.find((card) => {
      const got = plain(card.title);
      return got === wanted || got.includes(wanted) || wanted.includes(got);
    }) ?? null
  );
}

/** calls onUpdate with the list so far (in the order above), resolves with the final one */
export async function suggestedArtists(onUpdate?: (list: CollectionCard[]) => void): Promise<CollectionCard[]> {
  const saved = readJson<{ at: number; list: CollectionCard[] } | null>(KEY, null);
  if (saved && saved.list.length >= 24 && Date.now() - saved.at < WEEK) {
    onUpdate?.(saved.list);
    return saved.list;
  }
  const slots: (CollectionCard | null)[] = NAMES.map(() => null);
  const emit = () => onUpdate?.(slots.filter((card): card is CollectionCard => Boolean(card)));
  let next = 0;
  const worker = async () => {
    while (next < NAMES.length) {
      const i = next++;
      slots[i] = await lookUp(NAMES[i]!);
      emit();
    }
  };
  const [us, world] = await Promise.all([chartArtists("US").catch(() => []), chartArtists("ZZ").catch(() => [])]);
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  const seen = new Set<string>();
  const list: CollectionCard[] = [];
  for (const card of [...slots, ...us.slice(0, 12), ...world.slice(0, 12)]) {
    if (!card || seen.has(card.id) || seen.has(plain(card.title))) continue;
    seen.add(card.id);
    seen.add(plain(card.title));
    list.push(card);
  }
  if (list.length >= 24) writeJson(KEY, { at: Date.now(), list });
  onUpdate?.(list);
  return list;
}
