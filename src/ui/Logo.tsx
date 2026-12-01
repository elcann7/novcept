import Svg, { Path } from "react-native-svg";
import { colors } from "./theme";

/** the Novcept mark: two concentric arches (a ripple that reads as an "n"). source: assets/brand/logo-mark.svg */
export function Logo({ size = 24, color = colors.text }: { size?: number; color?: string }) {
  // the mark occupies x 192..832, y 227..797 of the 1024 art box
  return (
    <Svg width={size} height={size * (570 / 640)} viewBox="192 227 640 570" accessibilityLabel="Novcept">
      <Path d="M392 797V547A120 120 0 0 1 632 547V797" fill="none" stroke={color} strokeWidth={80} />
      <Path d="M232 797V547A280 280 0 0 1 792 547V797" fill="none" stroke={color} strokeWidth={80} />
    </Svg>
  );
}
