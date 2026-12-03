import { useMemo, useState, type ReactNode } from "react";
import { FlatList, Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { Text } from "../../src/ui/Text";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Chip, Icon, IconButton } from "../../src/ui/components";
import { Press } from "../../src/ui/Press";
import { LikedCover, PlaylistCover } from "../../src/ui/PlaylistCover";
import { MixCover } from "../../src/ui/HomeTiles";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { colors, radius, space, type, coverTints, screenBg, whiteAlpha } from "../../src/ui/theme";
import { SIDEBAR_W, useDesktop } from "../../src/ui/desktop/desktop";
import { openPlaylistContextMenu, openTracksContextMenu } from "../../src/ui/desktop/PlaylistContextMenu";
import { useLibrary } from "../../src/store/library";
import { useMixes } from "../../src/store/mixes";
import { usePlaylists } from "../../src/store/playlists";
import { readJson, writeJson } from "../../src/store/storage";
import { mixSubtitle, mixTitle } from "../../src/services/mixes";
import { useT } from "../../src/i18n";

type Filter = "all" | "playlists" | "mixes";

interface Entry {
  key: string;
  title: string;
  subtitle: string;
  cover: (size: number) => ReactNode;
  open: () => void;
  onContextMenu?: (e: any) => void;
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
  const t = useT();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>("all");
  const [grid, setGrid] = useState<boolean>(() => readJson(VIEW_KEY, false));
  const likedList = useLibrary((s) => s.liked);
  const liked = likedList.length;
  const downloads = useLibrary((s) => Object.keys(s.downloads).length);
  const playlists = usePlaylists((s) => s.playlists);
  const mixes = useMixes((s) => s.mixes);

  const { pinned, entries } = useMemo<{ pinned: Entry[]; entries: Entry[] }>(() => {
    const pinned: Entry[] = [
      {
        key: "liked",
        title: t("lib.likedSongs"),
        subtitle: `${t("common.playlist")} · ${t("common.songs", { count: liked })}`,
        cover: (size) => <LikedCover size={size} />,
        open: () => router.push("/list/liked"),
        onContextMenu: (e) => openTracksContextMenu(e, { title: t("lib.likedSongs"), tracks: likedList, onOpen: () => router.push("/list/liked") }),
        pinned: true,
      },
      {
        key: "downloads",
        title: t("lib.downloads"),
        subtitle: `${t("lib.onDevice")} · ${t("common.songs", { count: downloads })}`,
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
        subtitle: `${t("common.playlist")} · ${t("common.songs", { count: playlist.tracks.length })}`,
        cover: (size) => <PlaylistCover playlist={playlist} size={size} />,
        open: () => router.push(`/playlist/${playlist.id}`),
        onContextMenu: (e) => openPlaylistContextMenu(e, playlist),
      }));
    const made: Entry[] = mixes.map((mix) => ({
      key: mix.id,
      title: mixTitle(mix, t),
      subtitle: `${t("common.mix")} · ${mixSubtitle(mix, t)}`,
      cover: (size) => <MixCover mix={mix} size={size} />,
      open: () => router.push(`/mix/${mix.id}`),
      onContextMenu: (e) => openTracksContextMenu(e, { title: mixTitle(mix, t), tracks: mix.tracks, onOpen: () => router.push(`/mix/${mix.id}`) }),
    }));
    // liked songs and downloads live in the quick-access row above the list
    const list = filter === "playlists" ? own : filter === "mixes" ? made : [...own, ...made];
    return { pinned, entries: list };
  }, [filter, liked, likedList, downloads, playlists, mixes, t]);

  // pc: as many ~200px tiles as fit beside the icon rail
  const desktop = useDesktop();
  const pad = desktop ? space(6) : space(4);
  const avail = width - (desktop ? SIDEBAR_W : 0) - pad * 2;
  const cols = desktop ? Math.max(3, Math.floor((avail + space(3)) / (200 + space(3)))) : 3;
  const tile = (avail - space(3) * (cols - 1)) / cols;

  return (
    <View style={[styles.root, { paddingTop: insets.top + space(2) }]}>
      <View style={styles.header}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title}>Library</Text>
          <Text style={styles.counts} numberOfLines={1}>
            {playlists.length} playlists · {liked} liked · {downloads} downloaded
          </Text>
        </View>
        <Press
          scale="button"
          haptic="select"
          onPress={() => router.push("/create")}
          accessibilityLabel="New Playlist"
          baseColor={colors.accent}
          hoverColor="#E6E6E8"
          style={styles.addButton}
        >
          <Icon name="add" size={16} color={colors.bg} />
          <Text style={styles.addText}>New Playlist</Text>
        </Press>
      </View>
      <View style={styles.quick}>
        {pinned.map((entry) => (
          <Press
            key={entry.key}
            scale="row"
            haptic="select"
            onPress={entry.open}
            baseColor={colors.surface}
            hoverColor={colors.elevated}
            style={styles.quickCard}
          >
            <View style={styles.quickCover}>{entry.cover(44)}</View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.quickTitle} numberOfLines={1}>
                {entry.title}
              </Text>
              <Text style={styles.quickSub} numberOfLines={1}>
                {entry.subtitle.split(" · ").pop()}
              </Text>
              {entry.key === "downloads" ? (
                <View style={styles.offlineBadge}>
                  <Icon name="arrow-down-circle" size={10} color={colors.secondary} />
                  <Text style={styles.offlineText}>OFFLINE</Text>
                </View>
              ) : null}
            </View>
          </Press>
        ))}
      </View>
      <View style={styles.filters}>
        {(
          [
            ["all", t("common.all")],
            ["playlists", t("common.playlists")],
            ["mixes", t("common.mixes")],
          ] as const
        ).map(([id, label]) => (
          <Chip key={id} label={label} active={filter === id} onPress={() => setFilter(id)} />
        ))}
      </View>
      <View style={styles.sortRow}>
        <Icon name="swap-vertical" size={16} color={colors.secondary} />
        <Text style={styles.sortText}>{t("lib.recents")}</Text>
        <View style={{ flex: 1 }} />
        <IconButton
          name={grid ? "list-outline" : "grid-outline"}
          size={20}
          onPress={() => {
            writeJson(VIEW_KEY, !grid);
            setGrid(!grid);
          }}
          label={t("lib.view")}
          haptic="select"
        />
      </View>
      <FlatList
        key={grid ? `grid${cols}` : "list"}
        data={entries}
        numColumns={grid ? cols : 1}
        keyExtractor={(entry) => entry.key}
        columnWrapperStyle={grid ? { gap: space(3), paddingHorizontal: pad } : undefined}
        contentContainerStyle={{ paddingBottom: BOTTOM_SPACE, gap: grid ? space(4) : 0 }}
        renderItem={({ item }) => (
          <View {...(Platform.OS === "web" && item.onContextMenu ? ({ onContextMenu: item.onContextMenu } as object) : null)}>
          {grid ? (
            <Press scale="tile" haptic="select" onPress={item.open} style={{ width: tile }}>
              <View style={styles.gridCover}>{item.cover(tile)}</View>
              <Text style={styles.gridTitle} numberOfLines={1}>
                {item.title}
              </Text>
              <Text style={styles.gridSubtitle} numberOfLines={1}>
                {item.subtitle}
              </Text>
            </Press>
          ) : (
            <Press scale="row" haptic="select" onPress={item.open} hoverColor={whiteAlpha(0.06)} style={styles.row}>
              <View style={styles.rowCover}>{item.cover(56)}</View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[type.body, { fontWeight: "600" }]} numberOfLines={1}>
                  {item.title}
                </Text>
                <View style={styles.subRow}>
                  <Text style={type.subhead} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                </View>
              </View>
            </Press>
          )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  header: { flexDirection: "row", alignItems: "center", gap: space(3), paddingHorizontal: space(4) },
  filters: { flexDirection: "row", gap: space(2), paddingHorizontal: space(4), marginTop: space(4) },
  sortRow: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(4), paddingVertical: space(2) },
  sortText: { ...type.subhead, color: colors.text, fontWeight: "600" },
  title: { fontSize: 26, fontWeight: "700", letterSpacing: -0.4, color: colors.text },
  counts: { fontSize: 12, color: colors.tertiary, marginTop: 2 },
  addButton: { height: 38, paddingHorizontal: 12, borderRadius: 12, flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: colors.accent },
  addText: { fontSize: 13, fontWeight: "700", color: colors.bg },
  offlineBadge: { alignSelf: "flex-start", marginTop: 4, height: 18, paddingHorizontal: 6, borderRadius: 6, flexDirection: "row", alignItems: "center", gap: 3, borderWidth: 1, borderColor: whiteAlpha(0.12) },
  offlineText: { fontSize: 10, fontWeight: "700", letterSpacing: 0.4, color: colors.secondary },
  quick: { flexDirection: "row", gap: space(3), paddingHorizontal: space(4), marginTop: space(4) },
  quickCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space(2.5),
    padding: space(2.5),
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: whiteAlpha(0.08),
  },
  quickCover: { width: 44, height: 44, borderRadius: 10, overflow: "hidden" },
  quickTitle: { ...type.bodyStrong, fontSize: 14 },
  quickSub: { ...type.caption, color: colors.secondary, fontWeight: "400", marginTop: 1 },
  rowCover: { borderRadius: 10, overflow: "hidden" },
  gridCover: { borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: whiteAlpha(0.08) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: space(3),
    marginHorizontal: space(4),
    paddingVertical: space(2.5),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: whiteAlpha(0.08),
  },
  subRow: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 2 },
  square: { borderRadius: radius.sm, alignItems: "center", justifyContent: "center" },
  gridTitle: { ...type.bodyStrong, fontSize: 13, marginTop: space(2) },
  gridSubtitle: { ...type.caption, color: colors.secondary, fontWeight: "400" },
});
