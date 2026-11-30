import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon, IconButton } from "../../src/ui/components";
import { LikedCover, PlaylistCover } from "../../src/ui/PlaylistCover";
import { MixCover } from "../../src/ui/HomeTiles";
import { ProfileButton } from "../../src/ui/ProfileButton";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { colors, radius, space, type, fontSize, coverTints, screenBg } from "../../src/ui/theme";
import { SIDEBAR_W, useDesktop } from "../../src/ui/desktop/desktop";
import { useLibrary } from "../../src/store/library";
import { useMixes } from "../../src/store/mixes";
import { usePlaylists } from "../../src/store/playlists";
import { readJson, writeJson } from "../../src/store/storage";

type Filter = "all" | "playlists" | "mixes";

interface Entry {
  key: string;
  title: string;
  subtitle: string;
  cover: (size: number) => ReactNode;
  open: () => void;
  pinned?: boolean;
}

const VIEW_KEY = "library.view";

function DownloadsCover({ size }: { size: number }) {
  return (
    <View style={[styles.square, { width: size, height: size, backgroundColor: coverTints.downloads }]}>
      <Icon name="arrow-down-circle" size={size * 0.42} />
    </View>
  );
}

// spotify's "your library": liked songs and downloads pinned on top, then your
// playlists and mixes, as a list or a grid
export default function LibraryScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>("all");
  const [grid, setGrid] = useState<boolean>(() => readJson(VIEW_KEY, false));
  const liked = useLibrary((s) => s.liked.length);
  const downloads = useLibrary((s) => Object.keys(s.downloads).length);
  const playlists = usePlaylists((s) => s.playlists);
  const mixes = useMixes((s) => s.mixes);

  const entries = useMemo<Entry[]>(() => {
    const pinned: Entry[] = [
      {
        key: "liked",
        title: "Bəyənilən mahnılar",
        subtitle: `Playlist · ${liked} mahnı`,
        cover: (size) => <LikedCover size={size} />,
        open: () => router.push("/list/liked"),
        pinned: true,
      },
      {
        key: "downloads",
        title: "Yükləmələr",
        subtitle: `Telefonda · ${downloads} mahnı`,
        cover: (size) => <DownloadsCover size={size} />,
        open: () => router.push("/list/downloads"),
        pinned: true,
      },
    ];
    const own: Entry[] = [...playlists]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((playlist) => ({
        key: playlist.id,
        title: playlist.name,
        subtitle: `Playlist · ${playlist.tracks.length} mahnı`,
        cover: (size) => <PlaylistCover playlist={playlist} size={size} />,
        open: () => router.push(`/playlist/${playlist.id}`),
      }));
    const made: Entry[] = mixes.map((mix) => ({
      key: mix.id,
      title: mix.title,
      subtitle: `Miks · ${mix.subtitle}`,
      cover: (size) => <MixCover mix={mix} size={size} />,
      open: () => router.push(`/mix/${mix.id}`),
    }));
    if (filter === "playlists") return [...pinned.slice(0, 1), ...own];
    if (filter === "mixes") return made;
    return [...pinned, ...own, ...made];
  }, [filter, liked, downloads, playlists, mixes]);

  // pc: as many ~200px tiles as fit beside the icon rail
  const desktop = useDesktop();
  const pad = desktop ? space(6) : space(4);
  const avail = width - (desktop ? SIDEBAR_W : 0) - pad * 2;
  const cols = desktop ? Math.max(3, Math.floor((avail + space(3)) / (200 + space(3)))) : 3;
  const tile = (avail - space(3) * (cols - 1)) / cols;

  return (
    <View style={[styles.root, { paddingTop: insets.top + space(2) }]}>
      <View style={styles.header}>
        <ProfileButton />
        <Text style={[type.largeTitle, { flex: 1 }]}>Kitabxana</Text>
        <IconButton name="add" size={28} onPress={() => router.push("/create")} label="Create" />
      </View>
      <View style={styles.filters}>
        {(
          [
            ["all", "Hamısı"],
            ["playlists", "Playlistlər"],
            ["mixes", "Mikslər"],
          ] as const
        ).map(([id, label]) => (
          <Pressable key={id} onPress={() => setFilter(id)} style={[styles.filter, filter === id && styles.filterOn]}>
            <Text style={[styles.filterText, filter === id && { color: colors.onAccent }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.sortRow}>
        <Icon name="swap-vertical" size={16} color={colors.secondary} />
        <Text style={styles.sortText}>Son dəyişənlər</Text>
        <View style={{ flex: 1 }} />
        <IconButton
          name={grid ? "list-outline" : "grid-outline"}
          size={20}
          onPress={() => {
            writeJson(VIEW_KEY, !grid);
            setGrid(!grid);
          }}
          label="View"
        />
      </View>
      <FlatList
        key={grid ? `grid${cols}` : "list"}
        data={entries}
        numColumns={grid ? cols : 1}
        keyExtractor={(entry) => entry.key}
        columnWrapperStyle={grid ? { gap: space(3), paddingHorizontal: pad } : undefined}
        contentContainerStyle={{ paddingBottom: BOTTOM_SPACE, gap: grid ? space(4) : 0 }}
        renderItem={({ item }) =>
          grid ? (
            <Pressable onPress={item.open} style={({ pressed }) => [{ width: tile, opacity: pressed ? 0.7 : 1 }]}>
              {item.cover(tile)}
              <Text style={styles.gridTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.gridSubtitle} numberOfLines={1}>
                {item.subtitle}
              </Text>
            </Pressable>
          ) : (
            <Pressable onPress={item.open} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.surface }]}>
              {item.cover(64)}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.body, { fontWeight: "600" }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <View style={styles.subRow}>
                  {item.pinned ? <Icon name="arrow-down-circle-outline" size={13} color={colors.secondary} /> : null}
                  <Text style={type.subhead} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </View>
              </View>
            </Pressable>
          )
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  header: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4) },
  filters: { flexDirection: "row", gap: space(2), paddingHorizontal: space(4), marginTop: space(4) },
  filter: { height: 34, paddingHorizontal: space(4), borderRadius: radius.pill, backgroundColor: colors.elevated, justifyContent: "center" },
  filterOn: { backgroundColor: colors.accent },
  filterText: { color: colors.text, fontWeight: "600", fontSize: fontSize.subhead },
  sortRow: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(4), paddingVertical: space(2) },
  sortText: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4), paddingVertical: space(2) },
  subRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  square: { borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  gridTitle: { color: colors.text, fontSize: fontSize.small, fontWeight: "600", marginTop: space(2) },
  gridSubtitle: { color: colors.secondary, fontSize: fontSize.caption },
});
