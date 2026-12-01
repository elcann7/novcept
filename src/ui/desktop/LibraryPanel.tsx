import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../Text";
import { router } from "expo-router";
import { Icon } from "../components";
import { LikedCover, PlaylistCover } from "../PlaylistCover";
import { MixCover } from "../HomeTiles";
import { colors, panel, fontSize, coverTints, radius } from "../theme";
import { useLibrary } from "../../store/library";
import { useMixes } from "../../store/mixes";
import { usePlaylists } from "../../store/playlists";
import { LIB_COLLAPSED_W, LIB_W, usePanels } from "./desktop";

type Filter = "playlists" | "mixes" | null;

interface Entry {
  key: string;
  path: string;
  title: string;
  subtitle: string;
  cover: (size: number) => ReactNode;
}

function DownloadsCover({ size }: { size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: radius.sm, alignItems: "center", justifyContent: "center", backgroundColor: coverTints.downloads }}>
      <Icon name="arrow-down-circle" size={size * 0.46} color={colors.white} />
    </View>
  );
}

export function useLibraryEntries(filter: Filter): Entry[] {
  const liked = useLibrary((s) => s.liked.length);
  const downloads = useLibrary((s) => Object.keys(s.downloads).length);
  const playlists = usePlaylists((s) => s.playlists);
  const mixes = useMixes((s) => s.mixes);
  return useMemo(() => {
    const pinned: Entry[] = [
      { key: "liked", path: "/list/liked", title: "Bəyənilən mahnılar", subtitle: `Playlist · ${liked} mahnı`, cover: (size) => <LikedCover size={size} /> },
      { key: "downloads", path: "/list/downloads", title: "Yükləmələr", subtitle: `Yükləmə · ${downloads} mahnı`, cover: (size) => <DownloadsCover size={size} /> },
    ];
    const own: Entry[] = [...playlists]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((p) => ({
        key: p.id,
        path: `/playlist/${p.id}`,
        title: p.name,
        subtitle: `Playlist · ${p.tracks.length} mahnı`,
        cover: (size: number) => <PlaylistCover playlist={p} size={size} />,
      }));
    const made: Entry[] = mixes.map((m) => ({
      key: m.id,
      path: `/mix/${m.id}`,
      title: m.title,
      subtitle: `Miks · ${m.tracks.length} mahnı`,
      cover: (size: number) => <MixCover mix={m} size={size} />,
    }));
    if (filter === "playlists") return [...pinned, ...own];
    if (filter === "mixes") return made;
    return [...pinned, ...own, ...made];
  }, [filter, liked, downloads, playlists, mixes]);
}

function tip(text: string) {
  return (el: any) => {
    if (el && el.setAttribute) el.setAttribute("title", text);
  };
}

function Row({ entry, active, collapsed }: { entry: Entry; active: boolean; collapsed: boolean }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      ref={collapsed ? tip(entry.title) : undefined}
      onPress={() => router.navigate(entry.path as never)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.row, collapsed && styles.rowCollapsed, (hover || active) && { backgroundColor: active ? panel.elevated : panel.hover }]}
    >
      <View style={styles.art}>{entry.cover(48)}</View>
      {collapsed ? null : (
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.rowTitle} numberOfLines={1}>
            {entry.title}
          </Text>
          <Text style={styles.rowSub} numberOfLines={1}>
            {entry.subtitle}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.chip, hover && { backgroundColor: panel.elevatedHover }, on && { backgroundColor: colors.accent }]}
    >
      <Text style={[styles.chipText, on && { color: colors.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

export function LibraryPanel({ base }: { base: string }) {
  const { width } = useWindowDimensions();
  const libCollapsed = usePanels((s) => s.libCollapsed);
  const collapsed = libCollapsed || width < 1000;
  const [filter, setFilter] = useState<Filter>(null);
  const entries = useLibraryEntries(filter);
  const [hoverHead, setHoverHead] = useState(false);
  return (
    <View style={[styles.panel, { width: collapsed ? LIB_COLLAPSED_W : LIB_W }]}>
      <View style={[styles.head, collapsed && { justifyContent: "center", paddingHorizontal: 0 }]}>
        <Pressable
          onPress={() => usePanels.getState().toggleLib()}
          onHoverIn={() => setHoverHead(true)}
          onHoverOut={() => setHoverHead(false)}
          accessibilityLabel="Kitabxana"
          style={styles.headTitle}
        >
          <Icon name="library-outline" size={24} color={hoverHead ? colors.text : colors.secondary} />
          {collapsed ? null : <Text style={[styles.headText, hoverHead && { color: colors.text }]}>Kitabxanan</Text>}
        </Pressable>
        {collapsed ? null : (
          <Pressable
            onPress={() => router.navigate("/create")}
            accessibilityLabel="Yarat"
            style={({ hovered }: any) => [styles.plus, hovered && { backgroundColor: panel.hover }]}
          >
            <Icon name="add" size={22} color={colors.secondary} />
          </Pressable>
        )}
      </View>
      {collapsed ? null : (
        <View style={styles.chips}>
          <Chip label="Playlistlər" on={filter === "playlists"} onPress={() => setFilter(filter === "playlists" ? null : "playlists")} />
          <Chip label="Mikslər" on={filter === "mixes"} onPress={() => setFilter(filter === "mixes" ? null : "mixes")} />
        </View>
      )}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 8 }}>
        {collapsed ? (
          <Pressable
            ref={tip("Yarat")}
            onPress={() => router.navigate("/create")}
            style={[styles.row, styles.rowCollapsed]}
            accessibilityLabel="Yarat"
          >
            <View style={[styles.art, styles.plusArt]}>
              <Icon name="add" size={22} color={colors.secondary} />
            </View>
          </Pressable>
        ) : null}
        {entries.map((entry) => (
          <Row key={entry.key} entry={entry} collapsed={collapsed} active={base === entry.path || decodeURIComponent(base) === entry.path} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 8, backgroundColor: panel.bg, overflow: "hidden" },
  head: { height: 56, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16 },
  headTitle: { flexDirection: "row", alignItems: "center", gap: 12 },
  headText: { color: colors.secondary, fontSize: fontSize.md, fontWeight: "700" },
  plus: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  chips: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 2 },
  chip: { height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: panel.elevated, alignItems: "center", justifyContent: "center" },
  chipText: { color: colors.text, fontSize: fontSize.small, fontWeight: "500" },
  row: { height: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 8, borderRadius: 6 },
  rowCollapsed: { justifyContent: "center", paddingHorizontal: 0 },
  art: { width: 48, height: 48, borderRadius: 4, overflow: "hidden" },
  plusArt: { backgroundColor: panel.elevated, alignItems: "center", justifyContent: "center" },
  rowTitle: { color: colors.text, fontSize: fontSize.body, fontWeight: "600" },
  rowSub: { color: colors.secondary, fontSize: fontSize.small, marginTop: 2 },
});
