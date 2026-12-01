import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Text } from "../Text";
import { Icon } from "../components";
import { colors, panel, whiteAlpha, fontSize } from "../theme";

// pc building blocks for the page: shelf cards with a hover play button, the quick-access
// tiles, page headers and the track table header.

export interface CardItem {
  key: string;
  title: string;
  subtitle?: string;
  round?: boolean;
  art: (size: number) => ReactNode;
  onPress: () => void;
  onPlay: () => void;
}

function PlayDot({ size = 44, style }: { size?: number; style?: object }) {
  return (
    <View style={[styles.playDot, { width: size, height: size, borderRadius: size / 2 }, style]}>
      <Icon name="play" size={size * 0.46} color={colors.onAccent} />
    </View>
  );
}

export function DeskCard({ item, width }: { item: CardItem; width: number }) {
  const [hover, setHover] = useState(false);
  const inner = width - 24;
  return (
    <Pressable
      onPress={item.onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.card, { width }, hover && { backgroundColor: panel.hover }]}
    >
      <View style={{ width: inner, height: inner }}>
        <View style={[styles.cardArt, { borderRadius: item.round ? inner / 2 : 6 }]}>{item.art(inner)}</View>
        <Pressable
          onPress={(e: any) => {
            e?.stopPropagation?.();
            item.onPlay();
          }}
          accessibilityLabel="Çal"
          style={[styles.cardPlay, { opacity: hover ? 1 : 0, transform: [{ translateY: hover ? 0 : 8 }] }]}
        >
          <PlayDot size={44} style={{ backgroundColor: colors.accent }} />
        </Pressable>
      </View>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {item.title}
      </Text>
      <Text style={styles.cardSub} numberOfLines={2}>
        {item.subtitle ?? " "}
      </Text>
    </Pressable>
  );
}

/** one row of cards that fits the width exactly; "Hamısını göstər" unfolds the rest */
export function DeskShelf({
  title,
  items,
  width,
  max = 30,
}: {
  title: string;
  items: CardItem[];
  /** width of the area the shelf may use */
  width: number;
  max?: number;
}) {
  const [open, setOpen] = useState(false);
  const [linkHover, setLinkHover] = useState(false);
  const gap = 8;
  const target = 184;
  const count = Math.max(2, Math.floor((width + gap) / (target + gap)));
  const cardW = Math.floor((width - gap * (count - 1)) / count);
  const shown = (open ? items.slice(0, max) : items.slice(0, count));
  if (!items.length) return null;
  return (
    <View style={styles.shelf}>
      <View style={styles.shelfHead}>
        <Text style={styles.shelfTitle} numberOfLines={1}>
          {title}
        </Text>
        {items.length > count ? (
          <Pressable onPress={() => setOpen(!open)} onHoverIn={() => setLinkHover(true)} onHoverOut={() => setLinkHover(false)}>
            <Text style={[styles.link, linkHover && { textDecorationLine: "underline", color: colors.text }]}>
              {open ? "Daha az" : "Hamısını göstər"}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <View style={[styles.cardRow, { gap }]}>
        {shown.map((item) => (
          <DeskCard key={item.key} item={item} width={cardW} />
        ))}
      </View>
    </View>
  );
}

/** a shelf that measures the page width itself (inset so card art lines up with the page padding) */
export function DeskShelfMeasured(props: { title: string; items: CardItem[]; max?: number }) {
  const [w, setW] = useState(0);
  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ paddingHorizontal: 12 }}>
      {w > 0 ? <DeskShelf {...props} width={w - 24} /> : null}
    </View>
  );
}

export interface QuickItem {
  key: string;
  title: string;
  art: (size: number) => ReactNode;
  onPress: () => void;
  onPlay: () => void;
}

export function QuickTile({ item }: { item: QuickItem }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      onPress={item.onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.quick, { backgroundColor: hover ? whiteAlpha(0.12) : whiteAlpha(0.07) }]}
    >
      <View style={styles.quickArt}>{item.art(64)}</View>
      <Text style={styles.quickTitle} numberOfLines={2}>
        {item.title}
      </Text>
      <Pressable
        onPress={(e: any) => {
          e?.stopPropagation?.();
          item.onPlay();
        }}
        accessibilityLabel="Çal"
        style={[styles.quickPlay, { opacity: hover ? 1 : 0 }]}
      >
        <PlayDot size={40} style={{ backgroundColor: colors.accent }} />
      </Pressable>
    </Pressable>
  );
}

export function QuickGrid({ items, width }: { items: QuickItem[]; width: number }) {
  const cols = width >= 760 ? 4 : width >= 480 ? 3 : 2;
  const gap = 8;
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
        <Pressable
          key={id}
          onPress={() => onChange(id)}
          style={({ hovered }: any) => [styles.chip, hovered && { backgroundColor: panel.elevatedHover }, value === id && { backgroundColor: colors.accent }]}
        >
          <Text style={[styles.chipText, value === id && { color: colors.onAccent }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** collection / playlist / mix page header: big cover, type label, huge title, meta line */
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
  const size = title.length > 36 ? 40 : title.length > 22 ? 56 : 72;
  return (
    <View style={styles.pageHead}>
      <View style={[styles.pageCover, round && { borderRadius: 110 }]}>{cover}</View>
      <View style={{ flex: 1, minWidth: 0, justifyContent: "flex-end" }}>
        <Text style={styles.kind}>{kind}</Text>
        <Text style={[styles.pageTitle, { fontSize: size, lineHeight: size * 1.08 }]} numberOfLines={2}>
          {title}
        </Text>
        {meta ? <View style={{ marginTop: 12 }}>{meta}</View> : null}
      </View>
    </View>
  );
}

/** play circle, shuffle, heart, more */
export function DeskActions({ children }: { children: ReactNode }) {
  return <View style={styles.actions}>{children}</View>;
}

export function PlayCircle({ onPress, size = 56 }: { onPress: () => void; size?: number }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityLabel="Çal"
      style={{ transform: [{ scale: hover ? 1.05 : 1 }] }}
    >
      <PlayDot size={size} style={{ backgroundColor: colors.accent }} />
    </Pressable>
  );
}

export function TrackTableHeader({ showAlbum = true }: { showAlbum?: boolean }) {
  return (
    <View style={styles.tableHead}>
      <Text style={[styles.th, { width: 40, textAlign: "center" }]}>#</Text>
      <Text style={[styles.th, { flex: 3 }]}>Başlıq</Text>
      {showAlbum ? <Text style={[styles.th, { flex: 2 }]}>Albom / Sənətçi</Text> : null}
      <View style={{ width: 70, alignItems: "flex-end", paddingRight: 8 }}>
        <Icon name="time-outline" size={16} color={colors.secondary} />
      </View>
      <View style={{ width: 36 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  playDot: { backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", paddingLeft: 2 },
  card: { padding: 12, borderRadius: 8, backgroundColor: "transparent" },
  cardArt: { width: "100%", height: "100%", overflow: "hidden", backgroundColor: panel.elevated },
  cardPlay: { position: "absolute", right: 8, bottom: 8 },
  cardTitle: { color: colors.text, fontSize: fontSize.body, fontWeight: "600", marginTop: 12 },
  cardSub: { color: colors.secondary, fontSize: fontSize.small, lineHeight: 18, marginTop: 4, minHeight: 36 },

  shelf: { marginTop: 24 },
  shelfHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginBottom: 8, paddingHorizontal: 12 },
  shelfTitle: { color: colors.text, fontSize: fontSize.title, fontWeight: "700", letterSpacing: -0.4, flexShrink: 1 },
  link: { color: colors.secondary, fontSize: fontSize.small, fontWeight: "700" },
  cardRow: { flexDirection: "row", marginHorizontal: -0 },

  quickGrid: { flexDirection: "row", flexWrap: "wrap" },
  quick: { height: 64, borderRadius: 6, overflow: "hidden", flexDirection: "row", alignItems: "center", gap: 12 },
  quickArt: { width: 64, height: 64 },
  quickTitle: { flex: 1, color: colors.text, fontSize: fontSize.subhead, fontWeight: "700", paddingRight: 8 },
  quickPlay: { position: "absolute", right: 10, top: 12 },

  chips: { flexDirection: "row", gap: 8 },
  chip: { height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: whiteAlpha(0.1), alignItems: "center", justifyContent: "center" },
  chipText: { color: colors.text, fontSize: fontSize.subhead, fontWeight: "500" },

  pageHead: { flexDirection: "row", alignItems: "flex-end", gap: 24, paddingHorizontal: 24, paddingTop: 32, paddingBottom: 24, minHeight: 280 },
  pageCover: {
    width: 220,
    height: 220,
    borderRadius: 6,
    overflow: "hidden",
    shadowColor: colors.black,
    shadowOpacity: 0.5,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 12 },
  },
  kind: { color: colors.text, fontSize: fontSize.small, fontWeight: "700" },
  pageTitle: { color: colors.text, fontWeight: "700", letterSpacing: -1.5, marginTop: 6 },
  actions: { flexDirection: "row", alignItems: "center", gap: 20, paddingHorizontal: 24, paddingVertical: 16 },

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
  th: { color: colors.secondary, fontSize: fontSize.caption, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase" },
});
