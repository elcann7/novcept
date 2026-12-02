import Svg, { Path } from "react-native-svg";
import { colors } from "./theme";

/** Novcept Aperture N brand mark */
export function Logo({ size = 24, color = colors.text }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="Novcept">
      <Path d="M6 25V7h4.2l11.6 13.8V7H26v18h-4.2L10.2 11.2V25H6z" fill={color} />
    </Svg>
  );
}
