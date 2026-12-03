import { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import { Press } from "../src/ui/Press";
import { Text, TextInput } from "../src/ui/Text";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { suggestedArtists } from "../src/services/onboarding";
import { artist, searchArtists, searchSongs } from "../src/services/youtube";
import type { CollectionCard, Track } from "../src/services/types";
import { Icon } from "../src/ui/components";
import { Logo } from "../src/ui/Logo";
import { Skeleton } from "../src/ui/Skeleton";
import { colors, fontSize, space, type, screenBg, whiteAlpha } from "../src/ui/theme";
import { usePicks, type ArtistPick } from "../src/store/picks";
import { useMixes } from "../src/store/mixes";
import { useForYou } from "../src/store/forYou";
import { useT } from "../src/i18n";

const MIN_PICKS = 3;
/** phones get 3 columns; wider pages (pc) fit as many ~150px artists as there is room for */
const columnsFor = (width: number) => (width < 600 ? 3 : Math.min(8, Math.max(4, Math.floor(width / 160))));

/** one of the artist's top songs: their mix and "for you" radios start from it */
async function seedOf(card: ArtistPick): Promise<Track | undefined> {
  const asArtist = [{ id: card.id, name: card.name }];
  const top = await artist(card.id)
    .then((page) => page.tracks[0])
    .catch(() => undefined);
  if (top) return { ...top, artists: top.artists.length ? top.artists : asArtist };
  const song = await searchSongs(card.name)
    .then((list) => list[0])
    .catch(() => undefined);
  return song ? { ...song, artists: song.artists.length ? song.artists : asArtist } : undefined;
}

function ArtistCell({ card, size, selected, onPress }: { card: CollectionCard; size: number; selected: boolean; onPress: () => void }) {
  const ring = 3;
  const inner = size - ring * 2;
  return (
    <Press scale="button" haptic="select" onPress={onPress} accessibilityState={{ selected }} style={[styles.cell, { width: size + space(4) }]}>
      <View style={[styles.ring, { width: size, height: size, borderRadius: 18 }, selected && { borderColor: colors.accent }]}>
        <Image
          source={{ uri: card.artwork }}
          style={{ width: inner, height: inner, borderRadius: 14, backgroundColor: colors.elevated }}
          contentFit="cover"
        />
        {selected ? (
          <View style={styles.check}>
            <Icon name="checkmark" size={14} color={colors.onAccent} />
          </View>
        ) : null}
      </View>
      <Text style={[styles.name, selected && { color: colors.text }]} numberOfLines={2}>
        {card.title}
      </Text>
    </Press>
  );
}

export default function OnboardingScreen() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // the page measures itself: on pc it sits in a panel narrower than the window
  const [pageWidth, setPageWidth] = useState(0);
  const width = pageWidth || window.width;
  const columns = columnsFor(width);
  const [suggested, setSuggested] = useState<CollectionCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<CollectionCard[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  // the selection survives searches: it is kept by id with the card it came from
  const [picked, setPicked] = useState<Record<string, CollectionCard>>(() =>
    Object.fromEntries(
      usePicks.getState().picks.map((p) => [p.id, { kind: "artist", id: p.id, title: p.name, subtitle: "", artwork: p.artwork } as CollectionCard]),
    ),
  );
  const run = useRef(0);

  useEffect(() => {
    let alive = true;
    void suggestedArtists((list) => alive && setSuggested(list)).finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  // search as you type, after a short pause
  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setFound(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const id = ++run.current;
    const timer = setTimeout(() => {
      searchArtists(text)
        .catch(() => [] as CollectionCard[])
        .then((list) => {
          if (id !== run.current) return;
          setFound(list);
          setSearching(false);
        });
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const count = Object.keys(picked).length;
  const size = Math.floor((width - space(4) * 2) / columns) - space(4);
  // a returning user sees their earlier choice first
  const list = useMemo(() => {
    if (found) return found;
    const chosen = Object.values(picked).filter((card) => !suggested.some((s) => s.id === card.id));
    return [...chosen, ...suggested];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [found, suggested]);
  const showSkeleton = loading || searching;

  const toggle = (card: CollectionCard) =>
    setPicked((prev) => {
      const next = { ...prev };
      if (next[card.id]) delete next[card.id];
      else next[card.id] = card;
      return next;
    });

  const finish = async () => {
    if (count < MIN_PICKS || busy) return;
    setBusy(true);
    const previous = new Map(usePicks.getState().picks.map((p) => [p.id, p]));
    const cards = Object.values(picked);
    const out: ArtistPick[] = new Array(cards.length);
    let next = 0;
    const worker = async () => {
      while (next < cards.length) {
        const i = next++;
        const card = cards[i]!;
        const base: ArtistPick = { id: card.id, name: card.title, artwork: card.artwork, at: previous.get(card.id)?.at ?? Date.now() };
        out[i] = { ...base, seed: previous.get(card.id)?.seed ?? (await seedOf(base)) };
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    usePicks.getState().setPicks(out);
    void useMixes.getState().refresh(true);
    void useForYou.getState().refresh(true);
    router.replace("/");
  };

  const skip = () => {
    if (!usePicks.getState().done) usePicks.getState().skip();
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const ready = count >= MIN_PICKS && !busy;

  return (
    <View style={styles.root} onLayout={(e) => setPageWidth(e.nativeEvent.layout.width)}>
      <View style={[styles.top, { paddingTop: insets.top + space(3) }]}>
        <View style={{ flex: 1 }}>
          <View style={styles.brand}>
            <View style={styles.mark}>
              <Logo size={16} />
            </View>
            <Text style={styles.brandName}>Novcept</Text>
          </View>
          <Text style={styles.title}>{t("onboarding.title")}</Text>
          <Text style={styles.hint}>{t("onboarding.hint", { count: MIN_PICKS })}</Text>
        </View>
        <Press scale="button" haptic="select" onPress={skip} hitSlop={12} baseColor="transparent" hoverColor={whiteAlpha(0.06)} style={styles.skipButton}>
          <Text style={styles.skip}>{t("common.skip")}</Text>
        </Press>
      </View>
      <View style={styles.search}>
        <Icon name="search-outline" size={18} color={colors.secondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t("onboarding.search")}
          placeholderTextColor={colors.tertiary}
          style={styles.input}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query ? (
          <Press scale="button" onPress={() => setQuery("")} hitSlop={10}>
            <Icon name="close-circle" size={18} color={colors.secondary} />
          </Press>
        ) : null}
      </View>
      <FlatList
        data={searching && !found ? [] : list}
        key={columns}
        numColumns={columns}
        keyExtractor={(card) => card.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: space(2), paddingBottom: insets.bottom + 120, paddingTop: space(2) }}
        renderItem={({ item }) => <ArtistCell card={item} size={size} selected={Boolean(picked[item.id])} onPress={() => toggle(item)} />}
        ListFooterComponent={
          showSkeleton ? (
            <View style={styles.skeletonGrid}>
              {Array.from({ length: list.length ? columns : columns * 4 }, (_, i) => (
                <View key={i} style={[styles.cell, { width: size + space(4) }]}>
                  <Skeleton width={size} height={size} round />
                  <Skeleton width={size * 0.6} height={12} style={{ marginTop: space(2) }} />
                </View>
              ))}
            </View>
          ) : (
            <View />
          )
        }
      />
      <View style={[styles.bar, { paddingBottom: insets.bottom + space(3) }]}>
        <Press scale="button"
          onPress={finish}
          disabled={!ready}
          
          baseColor={colors.accent}
          hoverColor="#E6E6E6"
          haptic="success"
          style={styles.cta}
        >
          <Text style={styles.ctaText}>{t("onboarding.cta")}</Text>
        </Press>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  top: { flexDirection: "row", alignItems: "flex-start", paddingHorizontal: space(4), gap: space(3) },
  title: { ...type.largeTitle },
  hint: { ...type.subhead, marginTop: space(1) },
  brand: { flexDirection: "row", alignItems: "center", gap: space(2.5), marginBottom: space(4) },
  mark: { width: 32, height: 32, borderRadius: 11, backgroundColor: colors.surface, borderWidth: 1, borderColor: whiteAlpha(0.08), alignItems: "center", justifyContent: "center" },
  brandName: { fontSize: 18, fontWeight: "700", letterSpacing: -0.3, color: colors.text },
  skipButton: { height: 34, paddingHorizontal: space(3.5), borderRadius: 10, borderWidth: 1, borderColor: whiteAlpha(0.12), alignItems: "center", justifyContent: "center", marginTop: space(0.5) },
  skip: { color: colors.text, fontSize: fontSize.small, fontWeight: "600" },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(2),
    height: 44,
    marginHorizontal: space(4),
    marginTop: space(4),
    paddingHorizontal: space(3),
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  input: { flex: 1, color: colors.text, fontSize: fontSize.md, paddingVertical: 0 },
  cell: { alignItems: "center", paddingHorizontal: space(2), paddingBottom: space(4) },
  skeletonGrid: { flexDirection: "row", flexWrap: "wrap" },
  ring: { borderWidth: 3, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  check: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.bg,
  },
  name: { color: colors.secondary, fontSize: fontSize.small, fontWeight: "600", textAlign: "center", marginTop: space(2) },
  bar: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", paddingHorizontal: space(4), paddingTop: space(3), backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: whiteAlpha(0.08) },
  cta: { width: "100%", maxWidth: 420, height: 50, borderRadius: 14, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
  ctaText: { color: colors.onAccent, fontSize: fontSize.md, fontWeight: "700" },
});
