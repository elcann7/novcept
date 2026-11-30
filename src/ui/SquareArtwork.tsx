import type { StyleProp, ViewStyle } from "react-native";
import type { Track } from "../services/types";
import { useSquareArt } from "../services/squareArt";
import { Artwork } from "./components";

/** a track's cover, always square: the song version's art for a music video once found */
export function SquareArtwork({ track, size, style }: { track: Track; size: number; style?: StyleProp<ViewStyle> }) {
  return <Artwork uri={useSquareArt(track)} size={size} style={style} />;
}
