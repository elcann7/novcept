import { createElement, useRef, useState, type ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { Text } from "../Text";
import { Press } from "../Press";
import { Icon } from "../components";
import { colors, panel, radius, type, whiteAlpha } from "../theme";
import { Chip, Lift, PlayDisc, Reveal, Rise, TextLink } from "./deskKit";
import { useT } from "../../i18n";

// pc building blocks for the page: shelf cards with a hover play button, the quick-access
// tiles, page headers and the track table header.

/** side padding of every pc page; shelves and headers line up with it */
export const PAGE_PAD = 24;

export interface CardItem {
  key: string;
  title: string;
  subtitle?: string;
  round?: boolean;
  art: (size: number) => ReactNode;
  onPress: () => void;
  onPlay: () => void;
  onContextMenu?: (e: any) => void;
}

/** the round white play button that rises into a cover's corner; pressing it plays without opening the card */
function CornerPlay({ shown, onPlay, size = 44, style }: { shown: boolean; onPlay: () => void; size?: number; style?: object }) {
  const t = useT();
  return (
    <Reveal shown={shown} style={style}>
      <Press
        onPress={(e: any) => {
          e?.stopPropagation?.();
          onPlay();
        }}
        onPressIn={(e: any) => e?.stopPropagation?.()}
        haptic="light"
        scale="button"
        accessibilityLabel={t("common.play")}
      >
        {({ hovered }) => <PlayDisc size={size} hovered={hovered} />}
      </Press>
    </Reveal>
  );
}

export function DeskCard({ item, width }: { item: CardItem; width: number }) {
  return (
    <View
      {...(Platform.OS === "web" && item.onContextMenu ? ({ onContextMenu: item.onContextMenu } as object) : null)}
      style={{ width, flexShrink: 0 }}
    >
      <Press onPress={item.onPress} scale="tile" style={{ width }}>
        {({ hovered }) => (
          <>
            <Lift lifted={hovered}>
              <View style={{ width, height: width }}>
                <View style={[styles.cardArt, { borderRadius: item.round ? width / 2 : radius.md }]}>{item.art(width)}</View>
                <CornerPlay shown={hovered} onPlay={item.onPlay} style={styles.cardPlay} />
              </View>
            </Lift>
            <Text style={[type.bodyStrong, { marginTop: 12 }]} numberOfLines={1}>
              {item.title}
            </Text>
            <Text style={[type.caption, styles.cardSub]} numberOfLines={2}>
              {item.subtitle ?? " "}
            </Text>
          </>
        )}
      </Press>
    </View>
  );
}

/** a section title with optional carousel arrows + "Show all" link on one baseline */
export function SectionTitle({
  title,
  action,
  onAction,
  canPrev,
  canNext,
  onPrev,
  onNext,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
  canPrev?: boolean;
  canNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
}) {
  return (
    <View style={styles.shelfHead}>
      <Text style={[type.title, { flexShrink: 1 }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        {onPrev && onNext ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Press
              onPress={onPrev}
              disabled={!canPrev}
              scale="button"
              baseColor={whiteAlpha(0.06)}
              hoverColor={whiteAlpha(0.14)}
              accessibilityLabel="Previous"
              style={[styles.pagerBtn, !canPrev && { opacity: 0.3 }]}
            >
              <Icon name="chevron-back" size={14} color={colors.white} />
            </Press>
            <Press
              onPress={onNext}
              disabled={!canNext}
              scale="button"
              baseColor={whiteAlpha(0.06)}
              hoverColor={whiteAlpha(0.14)}
              accessibilityLabel="Next"
              style={[styles.pagerBtn, !canNext && { opacity: 0.3 }]}
            >
              <Icon name="chevron-forward" size={14} color={colors.white} />
            </Press>
          </View>
        ) : null}
        {action && onAction ? <TextLink label={action} onPress={onAction} /> : null}
      </View>
    </View>
  );
}

/** Smooth desktop horizontal drag-to-scroll shelf + optional < > arrows + "Show all" full grid toggle */
export function DeskShelf({
  title,
  items,
  width,
  max = 30,
  onShowAll,
}: {
  title: string;
  items: CardItem[];
  /** width of the area the shelf may use */
  width: number;
  max?: number;
  /** optional override when clicking "Show all" (e.g. jump to a dedicated Search tab) */
  onShowAll?: () => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [scrollInfo, setScrollInfo] = useState({ left: 0, maxScroll: 1 });
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{ active: boolean; startX: number; startLeft: number; moved: boolean }>({
    active: false,
    startX: 0,
    startLeft: 0,
    moved: false,
  });

  const gap = 20;
  const target = 176;
  const count = Math.max(2, Math.floor((width + gap) / (target + gap)));
  const cardW = Math.floor((width - gap * (count - 1)) / count);
  const capped = items.slice(0, max);
  const hasMore = capped.length > count;
  if (!capped.length) return null;

  const syncScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    setScrollInfo({ left: el.scrollLeft, maxScroll: Math.max(0, el.scrollWidth - el.clientWidth) });
  };

  const scrollByPage = (dir: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(cardW * 2, width * 0.78), behavior: "smooth" });
  };

  return (
    <View style={styles.shelf}>
      <SectionTitle
        title={title}
        canPrev={!open && scrollInfo.left > 4}
        canNext={!open && (scrollInfo.maxScroll <= 1 ? hasMore : scrollInfo.left < scrollInfo.maxScroll - 4)}
        onPrev={hasMore && !open ? () => scrollByPage(-1) : undefined}
        onNext={hasMore && !open ? () => scrollByPage(1) : undefined}
        action={
          hasMore
            ? open
              ? t("common.showLess")
              : `${t("common.showAll")} (${capped.length})`
            : undefined
        }
        onAction={
          hasMore
            ? () => {
                if (onShowAll && !open) {
                  onShowAll();
                  return;
                }
                setOpen((v) => !v);
              }
            : undefined
        }
      />
      {!open && Platform.OS === "web" ? (
        createElement(
          "div",
          {
            ref: (node: HTMLDivElement | null) => {
              scrollerRef.current = node;
              if (node) {
                const maxS = Math.max(0, node.scrollWidth - node.clientWidth);
                if (Math.abs(maxS - scrollInfo.maxScroll) > 8) {
                  setScrollInfo({ left: node.scrollLeft, maxScroll: maxS });
                }
              }
            },
            className: "nv-drag-rail",
            onScroll: syncScroll,
            onDragStart: (e: any) => e.preventDefault(),
            onMouseDown: (e: any) => {
              if (e.button !== 0 || !scrollerRef.current) return;
              e.preventDefault();
              dragState.current = {
                active: true,
                startX: e.clientX,
                startLeft: scrollerRef.current.scrollLeft,
                moved: false,
              };
              setDragging(true);
              const onMove = (ev: MouseEvent) => {
                if (!dragState.current.active || !scrollerRef.current) return;
                const dx = ev.clientX - dragState.current.startX;
                if (Math.abs(dx) > 6) dragState.current.moved = true;
                scrollerRef.current.scrollLeft = dragState.current.startLeft - dx;
              };
              const onUp = () => {
                dragState.current.active = false;
                setDragging(false);
                window.removeEventListener("mousemove", onMove);
                window.removeEventListener("mouseup", onUp);
                setTimeout(() => {
                  dragState.current.moved = false;
                }, 40);
              };
              window.addEventListener("mousemove", onMove);
              window.addEventListener("mouseup", onUp);
            },
            onClickCapture: (e: any) => {
              if (dragState.current.moved) {
                e.stopPropagation();
                e.preventDefault();
              }
            },
            style: {
              display: "flex",
              flexDirection: "row",
              gap,
              overflowX: "auto",
              overflowY: "hidden",
              cursor: hasMore ? (dragging ? "grabbing" : "grab") : "default",
              userSelect: "none",
              WebkitOverflowScrolling: "touch",
              paddingBottom: 4,
              paddingTop: 2,
            },
          },
          capped.map((item) => createElement(DeskCard, { key: item.key, item, width: cardW })),
        )
      ) : (
        <View style={[styles.cardRow, { gap, rowGap: 28 }]}>
          {(open ? capped : capped.slice(0, count)).map((item) => (
            <DeskCard key={item.key} item={item} width={cardW} />
          ))}
        </View>
      )}
    </View>
  );
}

/** a shelf that measures the page width itself; pass `index` to stagger its first appearance */
export function DeskShelfMeasured(props: { title: string; items: CardItem[]; max?: number; index?: number; onShowAll?: () => void }) {
  const [w, setW] = useState(0);
  const { index, ...rest } = props;
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ paddingHorizontal: PAGE_PAD }}>
      {w > 0 ? (
        <Rise index={index ?? 0}>
          <DeskShelf {...rest} width={w - PAGE_PAD * 2} />
        </Rise>
      ) : null}
    </View>
  );
}

export interface QuickItem {
  key: string;
  title: string;
  art: (size: number) => ReactNode;
  onPress: () => void;
  onPlay: () => void;
  onContextMenu?: (e: any) => void;
}

export function QuickTile({ item }: { item: QuickItem }) {
  return (
    <View {...(Platform.OS === "web" && item.onContextMenu ? ({ onContextMenu: item.onContextMenu } as object) : null)}>
      <Press onPress={item.onPress} scale="row" hoverColor={whiteAlpha(0.13)} baseColor={whiteAlpha(0.07)} style={styles.quick}>
        {({ hovered }) => (
          <>
            <View style={styles.quickArt}>{item.art(72)}</View>
            <Text style={[type.bodyStrong, { flex: 1, paddingRight: 56 }]} numberOfLines={2}>
              {item.title}
            </Text>
            <CornerPlay shown={hovered} onPlay={item.onPlay} size={40} style={styles.quickPlay} />
          </>
        )}
      </Press>
    </View>
  );
}

export function QuickGrid({ items, width }: { items: QuickItem[]; width: number }) {
  // tiles stay around 300-420px wide: 2 columns on small windows, up to 4 on a full-hd page
  // four only when there are eight to show, so rows never end half empty
  const cols = width >= 1400 && items.length >= 8 ? 4 : width >= 820 ? 3 : 2;
  const gap = 12;
  const w = Math.floor((width - gap * (cols - 1)) / cols);
  return (
    <View style={[styles.quickGrid, { gap }]}>
      {items.slice(0, cols * 2).map((item) => (
        <View key={item.key} style={{ width: w }}>
          <QuickTile item={item} />
        </View>
      ))}
    </View>
  );
}

export function FilterChips<T extends string>({ options, value, onChange }: { options: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <View style={styles.chips}>
      {options.map(([id, label]) => (
        <Chip key={id} label={label} on={value === id} onPress={() => onChange(id)} />
      ))}
    </View>
  );
}

/** collection / playlist / mix page header: big cover, type label, poster-size title, meta line */
export function DeskPageHeader({
  cover,
  kind,
  title,
  meta,
  round,
}: {
  cover: ReactNode;
  kind: string;
  title: string;
  meta?: ReactNode;
  round?: boolean;
}) {
  const [textW, setTextW] = useState(0);
  // poster size, shrunk so a short title stays on one line and a long one on two
  const byLength = title.length > 36 ? 40 : title.length > 22 ? 56 : 96;
  const fit = textW > 0 ? Math.floor(textW / (Math.min(title.length, 18) * 0.44)) : byLength;
  const size = Math.max(40, Math.min(byLength, fit));
  return (
    <View style={styles.pageHead}>
      <View style={[styles.pageCover, round && { borderRadius: 116 }]}>{cover}</View>
      <View style={{ flex: 1, minWidth: 0, justifyContent: "flex-end" }} onLayout={(e) => setTextW(e.nativeEvent.layout.width)}>
        <Text style={[type.micro, { color: colors.text, textTransform: "uppercase", letterSpacing: 1 }]}>{kind}</Text>
        <Text style={[type.display, { fontSize: size, lineHeight: size * 1.02, letterSpacing: size > 60 ? -1.5 : -0.6, marginTop: 6 }]} numberOfLines={2}>
          {title}
        </Text>
        {meta ? <View style={{ marginTop: 14 }}>{meta}</View> : null}
      </View>
    </View>
  );
}

/** play circle, shuffle, heart, more */
export function DeskActions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
}

export function PlayCircle({ onPress, size = 56 }: { onPress: () => void; size?: number }) {
  const t = useT();
  return (
    <Press onPress={onPress} haptic="light" scale="button" accessibilityLabel={t("common.play")}>
      {({ hovered }) => (
        <View style={[{ transform: [{ scale: hovered ? 1.05 : 1 }] }, GROW]}>
          <PlayDisc size={size} hovered={hovered} glyph={26} />
        </View>
      )}
    </Press>
  );
}

export function TrackTableHeader({ showAlbum = true }: { showAlbum?: boolean }) {
  const t = useT();
  return (
    <View style={styles.tableHead}>
      <Text style={[styles.th, { width: 40, textAlign: "center" }]}>#</Text>
      <Text style={[styles.th, { flex: 3 }]}>{t("table.title")}</Text>
      {showAlbum ? <Text style={[styles.th, { flex: 2 }]}>{t("table.albumArtist")}</Text> : null}
      <View style={{ width: 70, alignItems: "flex-end", paddingRight: 8 }}>
        <Icon name="time-outline" size={16} color={colors.tertiary} />
      </View>
      <View style={{ width: 36 }} />
    </View>
  );
}

/** react-native-web passes css transitions through */
const GROW = { transitionProperty: "transform", transitionDuration: "160ms", transitionTimingFunction: "cubic-bezier(0.16,1,0.3,1)" } as object;

const styles = StyleSheet.create({
  cardArt: { width: "100%", height: "100%", overflow: "hidden", backgroundColor: panel.elevated },
  cardPlay: { position: "absolute", right: 10, bottom: 10 },
  cardSub: { color: colors.secondary, lineHeight: 17, marginTop: 3, minHeight: 34 },

  shelf: { marginTop: 34 },
  shelfHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 14, gap: 16 },
  pagerBtn: { width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  cardRow: { flexDirection: "row", flexWrap: "wrap" },

  quickGrid: { flexDirection: "row", flexWrap: "wrap" },
  quick: { height: 72, borderRadius: radius.md, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 14 },
  quickArt: { width: 72, height: 72 },
  quickPlay: { position: "absolute", right: 16, top: 16 },

  chips: { flexDirection: "row", gap: 8 },

  pageHead: { flexDirection: "row", alignItems: "flex-end", gap: 28, paddingHorizontal: PAGE_PAD, paddingTop: 36, paddingBottom: 24, minHeight: 292 },
  pageCover: { width: 232, height: 232, borderRadius: radius.md, overflow: "hidden" },
  actions: { flexDirection: "row", alignItems: "center", gap: 20, paddingHorizontal: PAGE_PAD, paddingVertical: 16 },

  tableHead: {
    flexDirection: "row",
    alignItems: "center",
    height: 36,
    marginHorizontal: 16,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: whiteAlpha(0.12),
    marginBottom: 8,
  },
  th: { ...type.micro, color: colors.tertiary, textTransform: "uppercase", letterSpacing: 0.8 },
});

