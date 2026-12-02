import { createElement, useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ActivityIndicator, Alert, FlatList, Platform, ScrollView, Share, StyleSheet, View } from "react-native";
import { Text, TextInput } from "../../src/ui/Text";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AmbientBackground } from "../../src/ui/AmbientBackground";
import { Artwork, BackButton, EmptyState, Icon, IconButton, PlayFab, TrackRow, heroTitleStyle } from "../../src/ui/components";
import { Press } from "../../src/ui/Press";
import { PlaylistCover } from "../../src/ui/PlaylistCover";
import { BOTTOM_SPACE } from "../../src/ui/Shelves";
import { MiniPlayer } from "../../src/ui/MiniPlayer";
import { openTrackMenu } from "../../src/ui/TrackMenu";
import { colors, formatTime, radius, space, type, whiteAlpha, screenBg } from "../../src/ui/theme";
import { artistLine, type Track } from "../../src/services/types";
import { search } from "../../src/services/youtube";
import { useDesktop, usePageArtwork } from "../../src/ui/desktop/desktop";
import { DeskActions, DeskPageHeader, PlayCircle, TrackTableHeader } from "../../src/ui/desktop/Cards";
import { copyTracklistText } from "../../src/ui/desktop/PlaylistContextMenu";
import { usePlaylists } from "../../src/store/playlists";
import { useLibrary } from "../../src/store/library";
import { usePlayer } from "../../src/store/player";
import { useSettings } from "../../src/store/settings";
import { useT } from "../../src/i18n";

type SortMode = "default" | "title" | "artist" | "duration";
const SORT_CYCLE: { id: SortMode; label: string }[] = [
  { id: "default", label: "Default" },
  { id: "title", label: "Title (A–Z)" },
  { id: "artist", label: "Artist" },
  { id: "duration", label: "Duration" },
];

function Chip({
  icon,
  label,
  onPress,
  active,
  accentText,
}: {
  icon: Parameters<typeof Icon>[0]["name"];
  label: string;
  onPress: () => void;
  active?: boolean;
  accentText?: string;
}) {
  return (
    <Press
      scale="button"
      haptic="select"
      onPress={onPress}
      baseColor={active ? colors.text : whiteAlpha(0.09)}
      hoverColor={active ? colors.text : whiteAlpha(0.15)}
      style={styles.chip}
    >
      <Icon name={icon} size={15} color={active ? colors.bg : accentText ?? colors.text} />
      <Text style={[styles.chipText, active && { color: colors.bg }, accentText && !active ? { color: accentText } : null]}>
        {label}
      </Text>
    </Press>
  );
}

/** Smooth desktop inline modal to search & add songs with animated + -> ✓ morph */
function AddSongsModal({
  open,
  playlistId,
  playlistName,
  existingIds,
  onClose,
}: {
  open: boolean;
  playlistId: string;
  playlistName: string;
  existingIds: Set<string>;
  onClose: () => void;
}) {
  const recent = useLibrary((s) => s.recent);
  const liked = useLibrary((s) => s.liked);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Track[]>([]);
  const [busy, setBusy] = useState(false);
  const [justAdded, setJustAdded] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setBusy(false);
      return;
    }
    let alive = true;
    setBusy(true);
    const timer = setTimeout(() => {
      void search(q)
        .then((res) => {
          if (alive) setResults(res.songs.slice(0, 20));
        })
        .catch(() => {
          if (alive) setResults([]);
        })
        .finally(() => {
          if (alive) setBusy(false);
        });
    }, 340);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [query]);

  if (!open || typeof document === "undefined") return null;

  const suggestions = [...recent, ...liked].filter((tr, i, arr) => arr.findIndex((x) => x.id === tr.id) === i).slice(0, 16);
  const shown = query.trim().length >= 2 ? results : suggestions;

  const handleAdd = (tr: Track) => {
    if (existingIds.has(tr.id)) return;
    usePlaylists.getState().addTracks(playlistId, [tr]);
    setJustAdded((prev) => ({ ...prev, [tr.id]: true }));
  };

  return createPortal(
    createElement(
      "div",
      {
        onMouseDown: onClose,
        style: {
          position: "fixed",
          inset: 0,
          zIndex: 9600,
          background: "rgba(0,0,0,0.62)",
          backdropFilter: "blur(8px)",
          display: "grid",
          placeItems: "center",
          padding: 20,
          animation: "nvFadeIn 150ms ease",
        } satisfies CSSProperties,
      },
      createElement(
        "div",
        {
          onMouseDown: (e: any) => e.stopPropagation(),
          style: {
            width: "100%",
            maxWidth: 560,
            maxHeight: "min(620px, calc(100vh - 80px))",
            borderRadius: 18,
            background: "rgba(18, 18, 22, 0.97)",
            border: "1px solid rgba(255,255,255,0.13)",
            boxShadow: "0 28px 70px rgba(0,0,0,0.75)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            fontFamily: "Inter, system-ui, sans-serif",
            color: "#f6f6f7",
          } satisfies CSSProperties,
        },
        // Header
        createElement(
          "div",
          {
            style: {
              padding: "16px 18px 12px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: "1px solid rgba(255,255,255,0.08)",
            },
          },
          createElement(
            "div",
            null,
            createElement("div", { style: { fontSize: 16, fontWeight: 800, letterSpacing: "-0.02em" } }, `Add songs to “${playlistName}”`),
            createElement("div", { style: { fontSize: 12, color: "rgba(246,246,247,0.55)", marginTop: 2 } }, "Search any song or pick from your recent plays"),
          ),
          createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              style: {
                width: 30,
                height: 30,
                borderRadius: 9,
                border: "none",
                background: "rgba(255,255,255,0.08)",
                color: "#f6f6f7",
                fontSize: 16,
                cursor: "pointer",
              },
            },
            "×",
          ),
        ),
        // Search input
        createElement(
          "div",
          { style: { padding: "12px 18px" } },
          createElement("input", {
            type: "text",
            autoFocus: true,
            value: query,
            onChange: (e: any) => setQuery(e.target.value),
            placeholder: "Search songs, artists...",
            style: {
              width: "100%",
              height: 40,
              borderRadius: 11,
              border: "1px solid rgba(255,255,255,0.14)",
              background: "rgba(255,255,255,0.06)",
              color: "#f6f6f7",
              padding: "0 14px",
              fontSize: 13.5,
              outline: "none",
              boxSizing: "border-box",
            } satisfies CSSProperties,
          }),
        ),
        // List
        createElement(
          "div",
          { style: { flex: 1, overflowY: "auto", padding: "0 12px 14px", display: "flex", flexDirection: "column", gap: 3 } },
          busy
            ? createElement("div", { style: { padding: 28, textAlign: "center", fontSize: 13, color: "rgba(246,246,247,0.55)" } }, "Searching...")
            : shown.length === 0
              ? createElement("div", { style: { padding: 28, textAlign: "center", fontSize: 13, color: "rgba(246,246,247,0.5)" } }, "Type a song or artist name to add.")
              : shown.map((tr) => {
                  const isIn = existingIds.has(tr.id) || justAdded[tr.id];
                  return createElement(
                    "div",
                    {
                      key: tr.id,
                      onClick: () => handleAdd(tr),
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "7px 8px",
                        borderRadius: 10,
                        cursor: isIn ? "default" : "pointer",
                        background: isIn ? "rgba(74, 222, 128, 0.08)" : "transparent",
                        transition: "background 160ms ease",
                      } satisfies CSSProperties,
                      onMouseEnter: (e: any) => {
                        if (!isIn) e.currentTarget.style.background = "rgba(255,255,255,0.065)";
                      },
                      onMouseLeave: (e: any) => {
                        e.currentTarget.style.background = isIn ? "rgba(74, 222, 128, 0.08)" : "transparent";
                      },
                    },
                    createElement("img", {
                      src: tr.artwork,
                      alt: "",
                      style: { width: 42, height: 42, borderRadius: 7, objectFit: "cover", flexShrink: 0, background: "#1b1b22" },
                    }),
                    createElement(
                      "div",
                      { style: { flex: 1, minWidth: 0 } },
                      createElement(
                        "div",
                        { style: { fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
                        tr.title,
                      ),
                      createElement(
                        "div",
                        { style: { fontSize: 12, color: "rgba(246,246,247,0.58)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } },
                        artistLine(tr.artists),
                      ),
                    ),
                    createElement(
                      "button",
                      {
                        type: "button",
                        onClick: (e: any) => {
                          e.stopPropagation();
                          handleAdd(tr);
                        },
                        style: {
                          width: 32,
                          height: 32,
                          borderRadius: 99,
                          border: isIn ? "1px solid rgba(74,222,128,0.55)" : "1px solid rgba(255,255,255,0.2)",
                          background: isIn ? "#4ade80" : "rgba(255,255,255,0.06)",
                          color: isIn ? "#0a0a0d" : "#f6f6f7",
                          fontSize: 15,
                          fontWeight: 800,
                          cursor: isIn ? "default" : "pointer",
                          display: "grid",
                          placeItems: "center",
                          flexShrink: 0,
                          transform: isIn ? "scale(1.06)" : "scale(1)",
                          transition: "all 200ms cubic-bezier(0.22, 1, 0.36, 1)",
                        } satisfies CSSProperties,
                      },
                      isIn ? "✓" : "+",
                    ),
                  );
                }),
        ),
        // Footer
        createElement(
          "div",
          {
            style: {
              padding: "10px 18px",
              borderTop: "1px solid rgba(255,255,255,0.08)",
              display: "flex",
              justifyContent: "flex-end",
            },
          },
          createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              style: {
                height: 34,
                padding: "0 18px",
                borderRadius: 99,
                border: "none",
                background: "#f6f6f7",
                color: "#0b0b0e",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
              },
            },
            "Done",
          ),
        ),
      ),
    ),
    document.body,
  );
}

/** Inline Edit Details modal (Name + Description) */
function EditDetailsModal({
  open,
  initialName,
  initialDesc,
  onSave,
  onClose,
}: {
  open: boolean;
  initialName: string;
  initialDesc: string;
  onSave: (name: string, desc: string) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [desc, setDesc] = useState(initialDesc);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setDesc(initialDesc);
    }
  }, [open, initialName, initialDesc]);

  if (!open || typeof document === "undefined") return null;

  return createPortal(
    createElement(
      "div",
      {
        onMouseDown: onClose,
        style: {
          position: "fixed",
          inset: 0,
          zIndex: 9650,
          background: "rgba(0,0,0,0.62)",
          backdropFilter: "blur(8px)",
          display: "grid",
          placeItems: "center",
          padding: 20,
        } satisfies CSSProperties,
      },
      createElement(
        "div",
        {
          onMouseDown: (e: any) => e.stopPropagation(),
          style: {
            width: "100%",
            maxWidth: 440,
            borderRadius: 18,
            padding: 20,
            background: "rgba(18, 18, 22, 0.97)",
            border: "1px solid rgba(255,255,255,0.13)",
            boxShadow: "0 28px 70px rgba(0,0,0,0.75)",
            display: "flex",
            flexDirection: "column",
            gap: 14,
            fontFamily: "Inter, system-ui, sans-serif",
            color: "#f6f6f7",
          } satisfies CSSProperties,
        },
        createElement("div", { style: { fontSize: 17, fontWeight: 800, letterSpacing: "-0.02em" } }, "Edit playlist details"),
        createElement(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: 6 } },
          createElement("label", { style: { fontSize: 12, fontWeight: 600, color: "rgba(246,246,247,0.62)" } }, "Name"),
          createElement("input", {
            type: "text",
            autoFocus: true,
            value: name,
            onChange: (e: any) => setName(e.target.value),
            style: {
              height: 40,
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.15)",
              background: "rgba(255,255,255,0.06)",
              color: "#fff",
              padding: "0 12px",
              fontSize: 14,
              outline: "none",
            } satisfies CSSProperties,
          }),
        ),
        createElement(
          "div",
          { style: { display: "flex", flexDirection: "column", gap: 6 } },
          createElement("label", { style: { fontSize: 12, fontWeight: 600, color: "rgba(246,246,247,0.62)" } }, "Description"),
          createElement("textarea", {
            rows: 3,
            value: desc,
            onChange: (e: any) => setDesc(e.target.value),
            placeholder: "Add an optional description...",
            style: {
              borderRadius: 10,
              border: "1px solid rgba(255,255,255,0.15)",
              background: "rgba(255,255,255,0.06)",
              color: "#fff",
              padding: "10px 12px",
              fontSize: 13.5,
              outline: "none",
              resize: "none",
              fontFamily: "inherit",
            } satisfies CSSProperties,
          }),
        ),
        createElement(
          "div",
          { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 } },
          createElement(
            "button",
            {
              type: "button",
              onClick: onClose,
              style: {
                height: 36,
                padding: "0 16px",
                borderRadius: 99,
                border: "1px solid rgba(255,255,255,0.14)",
                background: "transparent",
                color: "rgba(246,246,247,0.8)",
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              },
            },
            "Cancel",
          ),
          createElement(
            "button",
            {
              type: "button",
              onClick: () => {
                onSave(name, desc);
                onClose();
              },
              style: {
                height: 36,
                padding: "0 20px",
                borderRadius: 99,
                border: "none",
                background: "#f6f6f7",
                color: "#0a0a0d",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
              },
            },
            "Save",
          ),
        ),
      ),
    ),
    document.body,
  );
}

// one of your own playlists, desktop studio toolbar + mobile layout
export default function PlaylistScreen() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const playlist = usePlaylists((state) => state.playlists.find((item) => item.id === id));
  const owner = useSettings((state) => state.displayName);
  const downloads = useLibrary((s) => s.downloads);
  const downloading = useLibrary((s) => s.downloading);
  const insets = useSafeAreaInsets();
  const [editing, setEditing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [draft, setDraft] = useState("");
  const [filterText, setFilterText] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("default");
  const [addOpen, setAddOpen] = useState(false);
  const [editDetailsOpen, setEditDetailsOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [queuedNotice, setQueuedNotice] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const desktop = useDesktop();
  usePageArtwork(desktop ? playlist?.tracks[0]?.artwork : undefined);

  const existingIds = useMemo(() => new Set((playlist?.tracks ?? []).map((tr) => tr.id)), [playlist?.tracks]);

  const displayedTracks = useMemo(() => {
    const raw = playlist?.tracks ?? [];
    const q = filterText.trim().toLowerCase();
    let list = q
      ? raw.filter((tr) => `${tr.title} ${artistLine(tr.artists)} ${tr.album?.name ?? ""}`.toLowerCase().includes(q))
      : [...raw];
    if (sortMode === "title") list.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortMode === "artist") list.sort((a, b) => artistLine(a.artists).localeCompare(artistLine(b.artists)));
    else if (sortMode === "duration") list.sort((a, b) => a.durationMs - b.durationMs);
    return list;
  }, [playlist?.tracks, filterText, sortMode]);

  if (!playlist)
    return (
      <View style={styles.root}>
        <EmptyState icon="musical-notes-outline" title={t("playlist.notFound")} />
      </View>
    );

  const tracks = playlist.tracks;
  const total = tracks.reduce((sum, track) => sum + track.durationMs, 0) / 1000;
  const savedCount = tracks.filter((track) => downloads[track.id]).length;
  const allSaved = tracks.length > 0 && savedCount === tracks.length;
  const busy = tracks.some((track) => downloading[track.id]);
  const sortLabel = SORT_CYCLE.find((s) => s.id === sortMode)?.label ?? "Default";

  const play = (index: number, shuffle = false) => {
    const src = editing ? tracks : displayedTracks;
    if (!src.length) return;
    usePlayer.getState().setShuffle(shuffle);
    void usePlayer.getState().playTracks(src, index, { radio: true });
  };

  const handleShare = () => {
    if (Platform.OS === "web") {
      copyTracklistText(playlist.name, tracks);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      return;
    }
    void Share.share({
      message: `${playlist.name}\n${tracks.map((tr) => `${tr.title} — ${artistLine(tr.artists)}`).join("\n")}`,
    });
  };

  const handleAddQueue = () => {
    if (!tracks.length) return;
    for (const tr of tracks) usePlayer.getState().addToQueue(tr);
    setQueuedNotice(true);
    setTimeout(() => setQueuedNotice(false), 1800);
  };

  const remove = () => {
    const go = () => {
      usePlaylists.getState().remove(playlist.id);
      router.back();
    };
    if (Platform.OS === "web") {
      if (!confirmDelete) {
        setConfirmDelete(true);
        setTimeout(() => setConfirmDelete(false), 3500);
        return;
      }
      return go();
    }
    Alert.alert(t("playlist.delete"), t("playlist.deleteBody", { name: playlist.name }), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("common.delete"), style: "destructive", onPress: go },
    ]);
  };

  const cycleSort = () => {
    const idx = SORT_CYCLE.findIndex((s) => s.id === sortMode);
    setSortMode(SORT_CYCLE[(idx + 1) % SORT_CYCLE.length]!.id);
  };

  return (
    <View style={styles.root}>
      {!desktop ? (
        <View style={styles.ambient}>
          <AmbientBackground uri={tracks[0]?.artwork} dim={0.4} />
        </View>
      ) : null}
      <FlatList
        data={editing ? tracks : displayedTracks}
        keyExtractor={(track, i) => `${track.id}-${i}`}
        ListHeaderComponent={
          desktop ? (
            <View>
              <DeskPageHeader
                cover={<PlaylistCover playlist={playlist} size={220} />}
                kind={t("common.playlist")}
                title={playlist.name}
                meta={
                  <View style={{ gap: 6 }}>
                    <Press scale={1} onPress={() => setEditDetailsOpen(true)}>
                      <Text style={styles.descText} numberOfLines={2}>
                        {playlist.description || "Add description · Click to edit"}
                      </Text>
                    </Press>
                    <Text style={styles.deskMeta}>
                      {owner.trim() ? <Text style={{ color: colors.text, fontWeight: "700" }}>{`${owner} · `}</Text> : null}
                      {`${t("common.songs", { count: tracks.length })}${total ? `, ${t("common.min", { n: Math.round(total / 60) })}` : ""}${savedCount ? ` · ${t("playlist.downloadedCount", { count: savedCount })}` : ""}`}
                    </Text>
                  </View>
                }
              />
              {/* Desktop Full Playlist Toolbar */}
              <View style={styles.deskBar}>
                <PlayCircle onPress={() => play(0)} size={50} />
                <IconButton
                  name="shuffle"
                  size={24}
                  color={colors.secondary}
                  onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)}
                  label={t("common.shuffle")}
                />
                <Chip icon="add" label="Add songs" onPress={() => setAddOpen(true)} />
                <Chip icon="pencil-outline" label="Edit" onPress={() => setEditDetailsOpen(true)} />
                <Chip
                  icon={copied ? "checkmark" : "share-outline"}
                  label={copied ? "Copied!" : "Share"}
                  accentText={copied ? "#4ade80" : undefined}
                  onPress={handleShare}
                />
                <Chip
                  icon={queuedNotice ? "checkmark" : "list"}
                  label={queuedNotice ? "Queued" : "Add to queue"}
                  accentText={queuedNotice ? "#4ade80" : undefined}
                  onPress={handleAddQueue}
                />
                <Chip
                  icon="swap-vertical"
                  label={editing ? t("common.done") : "Reorder"}
                  active={editing}
                  onPress={() => setEditing(!editing)}
                />
                <Chip
                  icon={playlist.pinned ? "pin" : "pin-outline"}
                  label={playlist.pinned ? t("playlist.unpin") : t("playlist.pin")}
                  active={playlist.pinned}
                  onPress={() => usePlaylists.getState().togglePin(playlist.id)}
                />

                <View style={{ flex: 1, minWidth: 12 }} />

                {/* Search inside playlist */}
                {tracks.length > 0 && !editing ? (
                  <View style={styles.filterBox}>
                    <Icon name="search" size={14} color={colors.tertiary} />
                    <TextInput
                      value={filterText}
                      onChangeText={setFilterText}
                      placeholder="Search in playlist"
                      placeholderTextColor={colors.tertiary}
                      style={styles.filterInput}
                    />
                    {filterText ? (
                      <Press onPress={() => setFilterText("")} scale="button">
                        <Icon name="close" size={13} color={colors.secondary} />
                      </Press>
                    ) : null}
                  </View>
                ) : null}

                {tracks.length > 1 && !editing ? (
                  <Chip icon="funnel-outline" label={`Sort: ${sortLabel}`} onPress={cycleSort} />
                ) : null}

                <Press
                  onPress={remove}
                  scale="button"
                  baseColor={confirmDelete ? "rgba(239,68,68,0.2)" : "transparent"}
                  hoverColor="rgba(239,68,68,0.16)"
                  style={styles.delBtn}
                  accessibilityLabel={t("common.delete")}
                >
                  <Icon name="trash-outline" size={17} color={confirmDelete ? "#f87171" : colors.secondary} />
                  {confirmDelete ? <Text style={{ fontSize: 12, fontWeight: "700", color: "#f87171" }}>Confirm?</Text> : null}
                </Press>
              </View>
              {displayedTracks.length > 0 && !editing ? <TrackTableHeader /> : null}
            </View>
          ) : (
          <View style={{ paddingTop: insets.top + space(12) }}>
            <View style={styles.coverBox}>
              <PlaylistCover playlist={playlist} size={240} />
            </View>
            <View style={styles.info}>
              {renaming ? (
                <TextInput
                  autoFocus
                  value={draft}
                  onChangeText={setDraft}
                  onSubmitEditing={() => {
                    usePlaylists.getState().rename(playlist.id, draft);
                    setRenaming(false);
                  }}
                  onBlur={() => setRenaming(false)}
                  style={styles.nameInput}
                  returnKeyType="done"
                />
              ) : (
                <Text style={heroTitleStyle(playlist.name)} numberOfLines={2}>{playlist.name}</Text>
              )}
              {owner.trim() ? <Text style={styles.owner}>{owner}</Text> : null}
              <Text style={type.subhead}>
                {t("common.songs", { count: tracks.length })}{total ? ` · ${t("common.min", { n: Math.round(total / 60) })}` : ""}
                {savedCount ? ` · ${t("playlist.downloadedCount", { count: savedCount })}` : ""}
              </Text>
            </View>
            <View style={styles.actions}>
              <IconButton
                name={allSaved ? "arrow-down-circle" : "arrow-down-circle-outline"}
                size={28}
                color={allSaved ? colors.secondary : busy ? colors.secondary : colors.text}
                onPress={() => void useLibrary.getState().downloadAll(tracks)}
                label={t("playlist.downloadAll")} haptic="success"
              />
              <IconButton name="share-outline" size={24} onPress={handleShare} label={t("common.share")} />
              <IconButton name="trash-outline" size={24} onPress={remove} label={t("common.delete")} />
              <View style={{ flex: 1 }} />
              <IconButton name="shuffle" size={26} onPress={() => play(Math.floor(Math.random() * Math.max(1, tracks.length)), true)} />
              <PlayFab onPress={() => play(0)} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip icon="add" label={t("common.add")} onPress={() => router.push(`/add-songs/${playlist.id}`)} />
              <Chip icon="swap-vertical" label={editing ? t("common.done") : t("playlist.edit")} active={editing} onPress={() => setEditing(!editing)} />
              <Chip
                icon="pencil"
                label={t("playlist.rename")}
                onPress={() => {
                  setDraft(playlist.name);
                  setRenaming(true);
                }}
              />
              <Chip
                icon={playlist.pinned ? "pin" : "pin-outline"}
                label={playlist.pinned ? t("playlist.unpin") : t("playlist.pin")}
                active={playlist.pinned}
                onPress={() => usePlaylists.getState().togglePin(playlist.id)}
              />
            </ScrollView>
          </View>
          )
        }
        ListEmptyComponent={
          <View style={{ alignItems: "center", gap: 14, paddingTop: 28 }}>
            <EmptyState
              icon="add-circle-outline"
              title={filterText ? "No matching songs" : t("playlist.emptyTitle")}
              body={filterText ? "Try a different keyword." : t("playlist.emptyBody")}
            />
            {desktop && !filterText ? (
              <Chip icon="add" label="Add songs now" active onPress={() => setAddOpen(true)} />
            ) : null}
          </View>
        }
        renderItem={({ item, index }) =>
          editing ? (
            <View style={styles.editRow}>
              <IconButton name="remove-circle-outline" size={22} color={colors.danger} onPress={() => usePlaylists.getState().removeTrack(playlist.id, index)} />
              <Artwork uri={item.artwork} size={40} style={{ borderRadius: 6 }} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={type.body} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={type.subhead} numberOfLines={1}>
                  {artistLine(item.artists)} · {formatTime(item.durationMs / 1000)}
                </Text>
              </View>
              <IconButton name="chevron-up" size={20} disabled={index === 0} onPress={() => usePlaylists.getState().moveTrack(playlist.id, index, index - 1)} />
              <IconButton
                name="chevron-down"
                size={20}
                disabled={index === tracks.length - 1}
                onPress={() => usePlaylists.getState().moveTrack(playlist.id, index, index + 1)}
              />
            </View>
          ) : (
            <TrackRow track={item} index={index} enter={desktop ? undefined : index} onPress={() => play(index)} onMore={() => openTrackMenu(item)} />
          )
        }
        ListFooterComponent={<View style={{ height: BOTTOM_SPACE }} />}
      />
      {desktop ? (
        <>
          <AddSongsModal
            open={addOpen}
            playlistId={playlist.id}
            playlistName={playlist.name}
            existingIds={existingIds}
            onClose={() => setAddOpen(false)}
          />
          <EditDetailsModal
            open={editDetailsOpen}
            initialName={playlist.name}
            initialDesc={playlist.description ?? ""}
            onSave={(nextName, nextDesc) => {
              usePlaylists.getState().rename(playlist.id, nextName);
              usePlaylists.getState().setDescription(playlist.id, nextDesc);
            }}
            onClose={() => setEditDetailsOpen(false)}
          />
        </>
      ) : (
        <>
          <BackButton top={insets.top + space(1)} />
          <View style={[styles.mini, { paddingBottom: insets.bottom }]}>
            <MiniPlayer />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: screenBg },
  ambient: { position: "absolute", left: 0, right: 0, top: 0, height: 560 },
  coverBox: { alignItems: "center" },
  info: { paddingHorizontal: space(4), marginTop: space(5), gap: 4 },
  descText: { fontSize: 13.5, color: colors.secondary, lineHeight: 19 },
  deskMeta: { ...type.subhead, fontWeight: "500" },
  owner: { ...type.subhead, color: colors.text, fontWeight: "700" },
  nameInput: { ...type.title, paddingVertical: 0 },
  actions: { flexDirection: "row", alignItems: "center", gap: space(2), paddingHorizontal: space(3), marginTop: space(3) },
  deskBar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 24,
    paddingVertical: 14,
  },
  filterBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    height: 34,
    width: 190,
    paddingHorizontal: 11,
    borderRadius: 99,
    backgroundColor: whiteAlpha(0.075),
    borderWidth: 1,
    borderColor: whiteAlpha(0.1),
  },
  filterInput: {
    flex: 1,
    fontSize: 12.5,
    color: colors.text,
    paddingVertical: 0,
    ...({ outlineStyle: "none" } as object),
  },
  delBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 99,
  },
  chips: { gap: space(2), paddingHorizontal: space(4), paddingVertical: space(3) },
  chip: { flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 13, borderRadius: radius.pill, backgroundColor: whiteAlpha(0.1) },
  chipText: { fontSize: 12.5, color: colors.text, fontWeight: "600" },
  editRow: { flexDirection: "row", alignItems: "center", gap: space(2.5), paddingHorizontal: space(5), paddingVertical: space(2) },
  mini: { position: "absolute", left: 0, right: 0, bottom: 0 },
});
