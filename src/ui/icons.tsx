import { Platform } from "react-native";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { colors } from "./theme";
import { Ionicons } from "@expo/vector-icons";

// one icon set for the app: SF Symbols on iOS (the system look), Ionicons elsewhere
// (web preview). names are Ionicons names; the table says which symbol iOS draws.
const SF: Record<string, SFSymbol> = {
  add: "plus",
  "add-circle-outline": "plus.circle",
  albums: "square.stack.fill",
  "albums-outline": "square.stack",
  "alert-circle-outline": "exclamationmark.circle",
  "arrow-down-circle": "arrow.down.circle.fill",
  "arrow-down-circle-outline": "arrow.down.circle",
  "chatbubble-ellipses-outline": "quote.bubble",
  "chatbubble-ellipses": "quote.bubble.fill",
  checkmark: "checkmark",
  "checkmark-circle": "checkmark.circle.fill",
  "chevron-back": "chevron.left",
  "chevron-down": "chevron.down",
  "chevron-forward": "chevron.right",
  "chevron-up": "chevron.up",
  close: "xmark",
  "close-circle": "xmark.circle.fill",
  "cloud-offline-outline": "icloud.slash",
  "color-wand": "wand.and.stars",
  "color-wand-outline": "wand.and.stars",
  "disc-outline": "opticaldisc",
  "ellipsis-horizontal": "ellipsis",
  heart: "heart.fill",
  "heart-outline": "heart",
  home: "house.fill",
  "home-outline": "house",
  "information-circle": "info.circle.fill",
  library: "books.vertical.fill",
  "library-outline": "books.vertical",
  link: "link",
  list: "list.bullet",
  mic: "music.mic",
  "moon-outline": "moon.zzz",
  "musical-notes": "music.note",
  "musical-notes-outline": "music.note",
  pause: "pause.fill",
  pencil: "pencil",
  pin: "pin.fill",
  "pin-outline": "pin",
  "camera-outline": "camera",
  "person-outline": "person",
  person: "person.fill",
  play: "play.fill",
  "play-back": "backward.fill",
  "play-forward": "forward.fill",
  "play-skip-forward": "forward.end.fill",
  "play-circle": "play.circle.fill",
  "play-circle-outline": "play.circle",
  pulse: "waveform.path",
  radio: "dot.radiowaves.left.and.right",
  refresh: "arrow.counterclockwise",
  remove: "minus",
  "remove-circle-outline": "minus.circle",
  "thumbs-down-outline": "hand.thumbsdown",
  "arrow-undo-outline": "arrow.uturn.backward",
  repeat: "repeat",
  "repeat-one": "repeat.1",
  search: "magnifyingglass",
  "search-outline": "magnifyingglass",
  settings: "gearshape.fill",
  "settings-outline": "gearshape",
  "share-outline": "square.and.arrow.up",
  shuffle: "shuffle",
  sparkles: "sparkles",
  "stats-chart": "chart.bar.fill",
  "swap-vertical": "arrow.up.arrow.down",
  text: "textformat.size",
  time: "clock.fill",
  "time-outline": "clock",
  "trash-outline": "trash",
  "grid-outline": "square.grid.2x2",
  "list-outline": "list.bullet",
  "options-outline": "slider.horizontal.3",
  "musical-note": "music.note",
};

export type IconName = keyof typeof Ionicons.glyphMap;

export function AppIcon({ name, size = 22, color = colors.white }: { name: IconName; size?: number; color?: string }) {
  const symbol = SF[name];
  if (Platform.OS === "ios" && symbol) {
    return (
      <SymbolView
        name={symbol}
        size={size}
        tintColor={color}
        weight="medium"
        resizeMode="scaleAspectFit"
        fallback={<Ionicons name={name} size={size} color={color} />}
      />
    );
  }
  return <Ionicons name={name} size={size} color={color} />;
}
