// Native-feeling right-click context menu for desktop playlists, mixes, and albums.
import { createElement, useEffect, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { router } from "expo-router";
import type { Playlist } from "../../store/playlists";
import { usePlaylists } from "../../store/playlists";
import { usePlayer } from "../../store/player";
import { artistLine, type Track } from "../../services/types";

export interface ContextMenuItem {
  label: string;
  danger?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

interface MenuState {
  open: boolean;
  x: number;
  y: number;
  title?: string;
  items: ContextMenuItem[];
  show: (x: number, y: number, items: ContextMenuItem[], title?: string) => void;
  close: () => void;
}

export const useDeskContextMenu = create<MenuState>((set) => ({
  open: false,
  x: 0,
  y: 0,
  title: undefined,
  items: [],
  show: (x, y, items, title) => set({ open: true, x, y, items, title }),
  close: () => set({ open: false }),
}));

export function copyTracklistText(title: string, tracks: Track[]) {
  const lines = [title, ...tracks.map((tr, i) => `${i + 1}. ${tr.title} — ${artistLine(tr.artists)}`)].join("\n");
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(lines);
  }
}

export function openPlaylistContextMenu(e: any, playlist: Playlist) {
  e?.preventDefault?.();
  e?.stopPropagation?.();
  const x = e?.clientX ?? e?.nativeEvent?.pageX ?? 200;
  const y = e?.clientY ?? e?.nativeEvent?.pageY ?? 200;
  const tracks = playlist.tracks;

  const items: ContextMenuItem[] = [
    {
      label: "Play",
      onSelect: () => {
        if (!tracks.length) return;
        usePlayer.getState().setShuffle(false);
        void usePlayer.getState().playTracks(tracks, 0, { radio: true });
      },
    },
    {
      label: "Shuffle",
      onSelect: () => {
        if (!tracks.length) return;
        usePlayer.getState().setShuffle(true);
        void usePlayer.getState().playTracks(tracks, Math.floor(Math.random() * tracks.length), { radio: true });
      },
    },
    {
      label: "Add to queue",
      onSelect: () => {
        for (const tr of tracks) usePlayer.getState().addToQueue(tr);
      },
    },
    {
      label: "Open playlist",
      dividerBefore: true,
      onSelect: () => router.push(`/playlist/${playlist.id}` as never),
    },
    {
      label: playlist.pinned ? "Unpin from profile" : "Pin to profile",
      onSelect: () => usePlaylists.getState().togglePin(playlist.id),
    },
    {
      label: "Share (copy tracklist)",
      onSelect: () => copyTracklistText(playlist.name, tracks),
    },
    {
      label: "Delete playlist",
      danger: true,
      dividerBefore: true,
      onSelect: () => usePlaylists.getState().remove(playlist.id),
    },
  ];

  useDeskContextMenu.getState().show(x, y, items, playlist.name);
}

export function openTracksContextMenu(
  e: any,
  opts: { title: string; tracks: Track[]; onOpen?: () => void },
) {
  e?.preventDefault?.();
  e?.stopPropagation?.();
  const x = e?.clientX ?? e?.nativeEvent?.pageX ?? 200;
  const y = e?.clientY ?? e?.nativeEvent?.pageY ?? 200;
  const items: ContextMenuItem[] = [
    {
      label: "Play",
      onSelect: () => {
        if (!opts.tracks.length) return;
        usePlayer.getState().setShuffle(false);
        void usePlayer.getState().playTracks(opts.tracks, 0, { radio: true });
      },
    },
    {
      label: "Shuffle",
      onSelect: () => {
        if (!opts.tracks.length) return;
        usePlayer.getState().setShuffle(true);
        void usePlayer.getState().playTracks(opts.tracks, Math.floor(Math.random() * opts.tracks.length), { radio: true });
      },
    },
    {
      label: "Add to queue",
      onSelect: () => {
        for (const tr of opts.tracks) usePlayer.getState().addToQueue(tr);
      },
    },
    ...(opts.onOpen
      ? [
          {
            label: "Open",
            dividerBefore: true,
            onSelect: opts.onOpen,
          },
        ]
      : []),
    {
      label: "Share (copy tracklist)",
      dividerBefore: !opts.onOpen,
      onSelect: () => copyTracklistText(opts.title, opts.tracks),
    },
  ];
  useDeskContextMenu.getState().show(x, y, items, opts.title);
}

export function DeskContextMenuHost() {
  const { open, x, y, items, title, close } = useDeskContextMenu();
  const [hovered, setHovered] = useState<number>(-1);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    setHovered(-1);
    const onDown = () => close();
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") close();
    };
    const t = setTimeout(() => {
      window.addEventListener("mousedown", onDown);
      window.addEventListener("contextmenu", onDown);
    }, 0);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("contextmenu", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, close]);

  if (!open || typeof document === "undefined") return null;

  const menuW = 224;
  const estH = items.length * 36 + (title ? 34 : 16);
  const left = Math.max(10, Math.min(x, window.innerWidth - menuW - 10));
  const top = Math.max(10, Math.min(y, window.innerHeight - estH - 10));

  return createPortal(
    createElement(
      "div",
      {
        onMouseDown: (e: ReactMouseEvent) => e.stopPropagation(),
        onClick: (e: ReactMouseEvent) => e.stopPropagation(),
        onContextMenu: (e: ReactMouseEvent) => e.preventDefault(),
        style: {
          position: "fixed",
          left,
          top,
          width: menuW,
          zIndex: 9998,
          borderRadius: 13,
          padding: 6,
          background: "rgba(20, 20, 25, 0.96)",
          border: "1px solid rgba(255, 255, 255, 0.13)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.72)",
          display: "flex",
          flexDirection: "column",
          gap: 2,
          fontFamily: "Inter, system-ui, sans-serif",
          userSelect: "none",
        } satisfies CSSProperties,
      },
      title
        ? createElement(
            "div",
            {
              style: {
                padding: "5px 10px 7px",
                fontSize: 11,
                fontWeight: 700,
                color: "rgba(246,246,247,0.48)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
                borderBottom: "1px solid rgba(255,255,255,0.08)",
                marginBottom: 4,
              },
            },
            title,
          )
        : null,
      items.map((item, idx) =>
        createElement(
          "div",
          { key: `${item.label}-${idx}` },
          item.dividerBefore
            ? createElement("div", {
                style: { height: 1, background: "rgba(255,255,255,0.08)", margin: "4px 6px" },
              })
            : null,
          createElement(
            "button",
            {
              type: "button",
              onMouseEnter: () => setHovered(idx),
              onMouseLeave: () => setHovered(-1),
              onClick: () => {
                close();
                item.onSelect();
              },
              style: {
                width: "100%",
                textAlign: "left",
                height: 32,
                padding: "0 10px",
                borderRadius: 8,
                border: "none",
                cursor: "pointer",
                fontSize: 12.5,
                fontWeight: 500,
                background: hovered === idx ? (item.danger ? "rgba(239,68,68,0.18)" : "rgba(255,255,255,0.1)") : "transparent",
                color: item.danger ? "#f87171" : "#f6f6f7",
                transition: "background 100ms ease",
              } satisfies CSSProperties,
            },
            item.label,
          ),
        ),
      ),
    ),
    document.body,
  );
}
