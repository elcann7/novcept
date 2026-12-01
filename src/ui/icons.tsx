// one icon set on every platform: Phosphor (MIT). the same drawing on iphone, android, web and pc,
// so the brand reads the same everywhere. names stay Ionicons names (the app's existing vocabulary);
// "-outline" means the line weight, the bare name the filled one, as Ionicons does.
// icons are imported one file each, so only these ~60 end up in the bundle.
import type { ComponentType } from "react";
import { Ionicons } from "@expo/vector-icons";
import type { IconProps, IconWeight } from "phosphor-react-native";
import { ArrowCircleDown } from "phosphor-react-native/src/icons/ArrowCircleDown";
import { ArrowCounterClockwise } from "phosphor-react-native/src/icons/ArrowCounterClockwise";
import { ArrowsDownUp } from "phosphor-react-native/src/icons/ArrowsDownUp";
import { ArrowsOut } from "phosphor-react-native/src/icons/ArrowsOut";
import { ArrowUUpLeft } from "phosphor-react-native/src/icons/ArrowUUpLeft";
import { Books } from "phosphor-react-native/src/icons/Books";
import { Broadcast } from "phosphor-react-native/src/icons/Broadcast";
import { Camera } from "phosphor-react-native/src/icons/Camera";
import { Cards } from "phosphor-react-native/src/icons/Cards";
import { CaretDown } from "phosphor-react-native/src/icons/CaretDown";
import { CaretLeft } from "phosphor-react-native/src/icons/CaretLeft";
import { CaretRight } from "phosphor-react-native/src/icons/CaretRight";
import { CaretUp } from "phosphor-react-native/src/icons/CaretUp";
import { ChartBar } from "phosphor-react-native/src/icons/ChartBar";
import { Check } from "phosphor-react-native/src/icons/Check";
import { CheckCircle } from "phosphor-react-native/src/icons/CheckCircle";
import { Clock } from "phosphor-react-native/src/icons/Clock";
import { CloudSlash } from "phosphor-react-native/src/icons/CloudSlash";
import { Disc } from "phosphor-react-native/src/icons/Disc";
import { DotsThree } from "phosphor-react-native/src/icons/DotsThree";
import { Export } from "phosphor-react-native/src/icons/Export";
import { Faders } from "phosphor-react-native/src/icons/Faders";
import { FastForward } from "phosphor-react-native/src/icons/FastForward";
import { GearSix } from "phosphor-react-native/src/icons/GearSix";
import { Heart } from "phosphor-react-native/src/icons/Heart";
import { House } from "phosphor-react-native/src/icons/House";
import { Image } from "phosphor-react-native/src/icons/Image";
import { Info } from "phosphor-react-native/src/icons/Info";
import { LinkSimple } from "phosphor-react-native/src/icons/LinkSimple";
import { List } from "phosphor-react-native/src/icons/List";
import { ListBullets } from "phosphor-react-native/src/icons/ListBullets";
import { MagnifyingGlass } from "phosphor-react-native/src/icons/MagnifyingGlass";
import { Microphone } from "phosphor-react-native/src/icons/Microphone";
import { Minus } from "phosphor-react-native/src/icons/Minus";
import { MinusCircle } from "phosphor-react-native/src/icons/MinusCircle";
import { MoonStars } from "phosphor-react-native/src/icons/MoonStars";
import { MusicNote } from "phosphor-react-native/src/icons/MusicNote";
import { MusicNotes } from "phosphor-react-native/src/icons/MusicNotes";
import { Pause } from "phosphor-react-native/src/icons/Pause";
import { PencilSimple } from "phosphor-react-native/src/icons/PencilSimple";
import { PencilSimpleLine } from "phosphor-react-native/src/icons/PencilSimpleLine";
import { Play } from "phosphor-react-native/src/icons/Play";
import { PlayCircle } from "phosphor-react-native/src/icons/PlayCircle";
import { Plus } from "phosphor-react-native/src/icons/Plus";
import { PlusCircle } from "phosphor-react-native/src/icons/PlusCircle";
import { PushPin } from "phosphor-react-native/src/icons/PushPin";
import { Queue } from "phosphor-react-native/src/icons/Queue";
import { Quotes } from "phosphor-react-native/src/icons/Quotes";
import { Repeat } from "phosphor-react-native/src/icons/Repeat";
import { RepeatOnce } from "phosphor-react-native/src/icons/RepeatOnce";
import { Rewind } from "phosphor-react-native/src/icons/Rewind";
import { Shuffle } from "phosphor-react-native/src/icons/Shuffle";
import { SkipBack } from "phosphor-react-native/src/icons/SkipBack";
import { SkipForward } from "phosphor-react-native/src/icons/SkipForward";
import { SlidersHorizontal } from "phosphor-react-native/src/icons/SlidersHorizontal";
import { SmileySad } from "phosphor-react-native/src/icons/SmileySad";
import { Sparkle } from "phosphor-react-native/src/icons/Sparkle";
import { SquaresFour } from "phosphor-react-native/src/icons/SquaresFour";
import { Stack } from "phosphor-react-native/src/icons/Stack";
import { TextAa } from "phosphor-react-native/src/icons/TextAa";
import { ThumbsDown } from "phosphor-react-native/src/icons/ThumbsDown";
import { Trash } from "phosphor-react-native/src/icons/Trash";
import { User } from "phosphor-react-native/src/icons/User";
import { WarningCircle } from "phosphor-react-native/src/icons/WarningCircle";
import { Waveform } from "phosphor-react-native/src/icons/Waveform";
import { X } from "phosphor-react-native/src/icons/X";
import { XCircle } from "phosphor-react-native/src/icons/XCircle";
import { colors } from "./theme";
import { useCurrentLanguage } from "../i18n";

type Glyph = [ComponentType<IconProps>, IconWeight];
const line = (icon: ComponentType<IconProps>): Glyph => [icon, "regular"];
const solid = (icon: ComponentType<IconProps>): Glyph => [icon, "fill"];
const strong = (icon: ComponentType<IconProps>): Glyph => [icon, "bold"];

const GLYPHS: Record<string, Glyph> = {
  add: line(Plus),
  "add-circle-outline": line(PlusCircle),
  albums: solid(Stack),
  "albums-outline": line(Stack),
  "alert-circle-outline": line(WarningCircle),
  "arrow-down-circle": solid(ArrowCircleDown),
  "arrow-down-circle-outline": line(ArrowCircleDown),
  "arrow-undo-outline": line(ArrowUUpLeft),
  camera: solid(Camera),
  "camera-outline": line(Camera),
  card: line(Cards),
  "chatbubble-ellipses": solid(Quotes),
  "chatbubble-ellipses-outline": line(Quotes),
  checkmark: strong(Check),
  "checkmark-circle": solid(CheckCircle),
  "chevron-back": strong(CaretLeft),
  "chevron-down": strong(CaretDown),
  "chevron-forward": strong(CaretRight),
  "chevron-up": strong(CaretUp),
  close: strong(X),
  "close-circle": solid(XCircle),
  "cloud-offline-outline": line(CloudSlash),
  "color-wand": solid(Faders),
  "color-wand-outline": line(Faders),
  create: line(PencilSimpleLine),
  "disc-outline": line(Disc),
  "ellipsis-horizontal": strong(DotsThree),
  "expand-outline": line(ArrowsOut),
  "grid-outline": line(SquaresFour),
  heart: solid(Heart),
  "heart-outline": line(Heart),
  home: solid(House),
  "home-outline": line(House),
  image: line(Image),
  images: line(Image),
  "information-circle": solid(Info),
  library: solid(Books),
  "library-outline": line(Books),
  link: line(LinkSimple),
  list: line(Queue),
  "list-outline": line(ListBullets),
  menu: line(List),
  mic: line(Microphone),
  "moon-outline": line(MoonStars),
  "musical-note": line(MusicNote),
  "musical-notes": solid(MusicNotes),
  "musical-notes-outline": line(MusicNotes),
  "options-outline": line(SlidersHorizontal),
  pause: solid(Pause),
  pencil: line(PencilSimple),
  person: solid(User),
  "person-outline": line(User),
  pin: solid(PushPin),
  "pin-outline": line(PushPin),
  play: solid(Play),
  "play-back": solid(Rewind),
  "play-circle": solid(PlayCircle),
  "play-circle-outline": line(PlayCircle),
  "play-forward": solid(FastForward),
  "play-skip-back": solid(SkipBack),
  "play-skip-forward": solid(SkipForward),
  pulse: line(Waveform),
  radio: line(Broadcast),
  refresh: line(ArrowCounterClockwise),
  remove: line(Minus),
  "remove-circle-outline": line(MinusCircle),
  repeat: line(Repeat),
  "repeat-one": line(RepeatOnce),
  sad: line(SmileySad),
  search: strong(MagnifyingGlass),
  "search-outline": line(MagnifyingGlass),
  settings: solid(GearSix),
  "settings-outline": line(GearSix),
  "share-outline": line(Export),
  shuffle: line(Shuffle),
  sparkles: line(Sparkle),
  "stats-chart": solid(ChartBar),
  "swap-vertical": line(ArrowsDownUp),
  text: line(TextAa),
  time: solid(Clock),
  "time-outline": line(Clock),
  trash: solid(Trash),
  "trash-outline": line(Trash),
  "thumbs-down-outline": line(ThumbsDown),
};

export type IconName = keyof typeof Ionicons.glyphMap;

/** drawn pointing the other way in right-to-left languages (transport, speaker and shuffle glyphs are not) */
const MIRRORED = new Set<string>(["chevron-back", "chevron-forward"]);

export function AppIcon({
  name,
  size = 22,
  color = colors.white,
  weight,
}: {
  name: IconName;
  size?: number;
  color?: string;
  /** overrides the weight the name implies (e.g. "bold" for a tiny icon) */
  weight?: IconWeight;
}) {
  const glyph = GLYPHS[name];
  const rtl = useCurrentLanguage().rtl;
  if (!glyph) {
    if (__DEV__) console.warn(`[icons] no Phosphor glyph for "${name}", drawing Ionicons`);
    return <Ionicons name={name} size={size} color={color} />;
  }
  const [Glyph, implied] = glyph;
  return <Glyph size={size} color={color} weight={weight ?? implied} mirrored={Boolean(rtl) && MIRRORED.has(name)} />;
}
