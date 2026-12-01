import { useMemo, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../Text";
import { Press } from "../Press";
import { router } from "expo-router";
import { Icon } from "../components";
import { AppIcon } from "../icons";
import { LikedCover, PlaylistCover } from "../PlaylistCover";
import { MixCover } from "../HomeTiles";
import { colors, coverTints, panel, radius, type, whiteAlpha } from "../theme";
import { useLibrary } from "../../store/library";
import { useMixes } from "../../store/mixes";
import { usePlaylists } from "../../store/playlists";
import { mixTitle } from "../../services/mixes";
import { useT } from "../../i18n";
import { CLEAR, Chip, IconBtn, Tip } from "./deskKit";
import { LIB_COLLAPSED_W, LIB_W, usePanels } from "./desktop";

/** the rail's tint over the window backdrop */
const PANEL_TINT = "rgba(14,14,14,0.72)";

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
  const t = useT();
  const liked = useLibrary((s) => s.liked.length);
  const downloads = useLibrary((s) => Object.keys(s.downloads).length);
  const playlists = usePlaylists((s) => s.playlists);
  const mixes = useMixes((s) => s.mixes);
  return useMemo(() => {
    const pinned: Entry[] = [
      { key: "liked", path: "/list/liked", title: t("lib.likedSongs"), subtitle: `${t("common.playlist")} · ${t("common.songs", { count: liked })}`, cover: (size) => <LikedCover size={size} /> },
      { key: "downloads", path: "/list/downloads", title: t("lib.downloads"), subtitle: `${t("lib.onDevice")} · ${t("common.songs", { count: downloads })}`, cover: (size) => <DownloadsCover size={size} /> },
    ];
    const own: Entry[] = [...playlists]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((p) => ({
        key: p.id,
        path: `/playlist/${p.id}`,
        title: p.name,
        subtitle: `${t("common.playlist")} · ${t("common.songs", { count: p.tracks.length })}`,
        cover: (size: number) => <PlaylistCover playlist={p} size={size} />,
      }));
    const made: Entry[] = mixes.map((m) => ({
      key: m.id,
      path: `/mix/${m.id}`,
      title: mixTitle(m, t),
      subtitle: `${t("common.mix")} · ${t("common.songs", { count: m.tracks.length })}`,
      cover: (size: number) => <MixCover mix={m} size={size} />,
    }));
    if (filter === "playlists") return [...pinned, ...own];
    if (filter === "mixes") return made;
    return [...pinned, ...own, ...made];
  }, [filter, liked, downloads, playlists, mixes, t]);
}

function Row({ entry, active, collapsed }: { entry: Entry; active: boolean; collapsed: boolean }) {
  const open = () => router.navigate(entry.path as never);
  if (collapsed)
    return (
      <Tip label={entry.title} side="right" style={styles.railSlot}>
        <Press
          onPress={open}
          scale="tile"
          accessibilityLabel={entry.title}
          hoverColor={whiteAlpha(0.07)}
          baseColor={active ? whiteAlpha(0.1) : CLEAR}
          style={styles.railItem}
        >
          <View style={styles.art}>{entry.cover(48)}</View>
        </Press>
      </Tip>
    );
  return (
    <Press
      onPress={open}
      scale="row"
      hoverColor={active ? whiteAlpha(0.11) : whiteAlpha(0.05)}
      baseColor={active ? whiteAlpha(0.08) : CLEAR}
      style={styles.row}
    >
      <View style={styles.art}>{entry.cover(48)}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.bodyStrong, { fontSize: 14 }]} numberOfLines={1}>
          {entry.title}
        </Text>
        <Text style={[type.caption, { color: colors.secondary, marginTop: 2 }]} numberOfLines={1}>
          {entry.subtitle}
        </Text>
      </View>
    </Press>
  );
}

/** Əsas: home lives in the rail (there is no floating home button) */
function HomeEntry({ active, collapsed }: { active: boolean; collapsed: boolean }) {
  const t = useT();
  const go = () => router.navigate("/");
  if (collapsed)
    return (
      <Tip label={t("tab.home")} side="right" style={styles.railSlot}>
        <Press onPress={go} scale="button" accessibilityLabel={t("tab.home")} hoverColor={whiteAlpha(0.07)} baseColor={active ? whiteAlpha(0.1) : CLEAR} style={styles.railItem}>
          {({ hovered }) => <AppIcon name={active ? "home" : "home-outline"} size={26} color={active || hovered ? colors.white : colors.secondary} />}
        </Press>
      </Tip>
    );
  return (
    <Press onPress={go} scale="row" accessibilityLabel={t("tab.home")} hoverColor={whiteAlpha(0.06)} baseColor={active ? whiteAlpha(0.08) : CLEAR} style={styles.navRow}>
      {({ hovered }) => (
        <>
          <AppIcon name={active ? "home" : "home-outline"} size={24} color={active || hovered ? colors.white : colors.secondary} />
          <Text style={[type.bodyStrong, { color: active || hovered ? colors.white : colors.secondary }]}>{t("tab.home")}</Text>
        </>
      )}
    </Press>
  );
}

export function LibraryPanel({ base }: { base: string }) {
  const t = useT();
  const { width } = useWindowDimensions();
  const libCollapsed = usePanels((s) => s.libCollapsed);
  const collapsed = libCollapsed || width < 1000;
  const [filter, setFilter] = useState<Filter>(null);
  const entries = useLibraryEntries(filter);
  const home = base === "/" || base === "/index";
  const path = decodeURIComponent(base);
  return (
    <View style={[styles.panel, { width: collapsed ? LIB_COLLAPSED_W : LIB_W }]}>
      <View style={styles.nav}>
        <HomeEntry active={home} collapsed={collapsed} />
      </View>
      <View style={styles.rule} />
      <View style={[styles.head, collapsed && { justifyContent: "center", paddingHorizontal: 0 }]}>
        {collapsed ? (
          <IconBtn name="library-outline" label={t("lib.open")} size={48} glyph={26} tip="right" onPress={() => usePanels.getState().toggleLib()} />
        ) : (
          <>
            <Press onPress={() => usePanels.getState().toggleLib()} accessibilityLabel={t("lib.collapse")} scale="button" style={styles.headTitle}>
              {({ hovered }) => (
                <>
                  <AppIcon name="library-outline" size={24} color={hovered ? colors.white : colors.secondary} />
                  <Text style={[type.bodyStrong, { color: hovered ? colors.white : colors.secondary }]}>{t("lib.yours")}</Text>
                </>
              )}
            </Press>
            <IconBtn name="add" label={t("tab.create")} tip="bottom" glyph={22} onPress={() => router.navigate("/create")} />
          </>
        )}
      </View>
      {collapsed ? null : (
        <View style={styles.chips}>
          <Chip label={t("common.playlists")} on={filter === "playlists"} onPress={() => setFilter(filter === "playlists" ? null : "playlists")} />
          <Chip label={t("common.mixes")} on={filter === "mixes"} onPress={() => setFilter(filter === "mixes" ? null : "mixes")} />
        </View>
      )}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 8, paddingBottom: 8 }}>
        {collapsed ? (
          <Tip label={t("tab.create")} side="right" style={styles.railSlot}>
            <Press onPress={() => router.navigate("/create")} scale="tile" accessibilityLabel={t("tab.create")} hoverColor={whiteAlpha(0.07)} baseColor={CLEAR} style={styles.railItem}>
              {({ hovered }) => (
                <View style={[styles.art, styles.plusArt, hovered && { backgroundColor: panel.elevatedHover }]}>
                  <Icon name="add" size={22} color={hovered ? colors.white : colors.secondary} />
                </View>
              )}
            </Press>
          </Tip>
        ) : null}
        {entries.map((entry) => (
          <Row key={entry.key} entry={entry} collapsed={collapsed} active={path === entry.path} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radius.md, backgroundColor: PANEL_TINT, overflow: "hidden" },
  nav: { paddingHorizontal: 8, paddingTop: 8 },
  navRow: { height: 44, flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 12, borderRadius: radius.md },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: whiteAlpha(0.1), marginHorizontal: 16, marginTop: 8 },
  head: { height: 52, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 20, paddingRight: 12 },
  headTitle: { flexDirection: "row", alignItems: "center", gap: 12, height: 36 },
  chips: { flexDirection: "row", gap: 8, paddingHorizontal: 16, paddingBottom: 12, paddingTop: 2 },
  row: { height: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 8, borderRadius: radius.md },
  railSlot: { alignItems: "center" },
  railItem: { width: 56, height: 56, alignItems: "center", justifyContent: "center", borderRadius: radius.md },
  art: { width: 48, height: 48, borderRadius: radius.sm, overflow: "hidden" },
  plusArt: { backgroundColor: panel.elevated, alignItems: "center", justifyContent: "center" },
});
