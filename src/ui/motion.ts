// novcept motion: few values, used everywhere, so the whole app moves with one character.
// press feedback is immediate (the finger never waits), releases settle on a spring,
// content arrives with a short rise. nothing loops for decoration; reduced motion is respected
// by reanimated's ReduceMotion.System (the default on every animation built here).
import { Easing, FadeIn, FadeInDown, FadeOut, ReduceMotion } from "react-native-reanimated";
import { Platform } from "react-native";

export const duration = {
  /** press-in, hover tint: under the threshold where a delay is noticed */
  instant: 90,
  quick: 160,
  base: 240,
  slow: 380,
} as const;

export const easing = {
  /** decelerate: things arriving */
  out: Easing.bezier(0.16, 1, 0.3, 1),
  /** state changes in place */
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
} as const;

export const spring = {
  /** a pressed thing coming back: quick, no wobble */
  release: { damping: 22, stiffness: 380, mass: 0.7 },
  /** a small celebration (like, add): one overshoot */
  pop: { damping: 10, stiffness: 340, mass: 0.6 },
  /** panels and sheets settling */
  settle: { damping: 26, stiffness: 240, mass: 1 },
} as const;

/** how far things shrink under a finger, by size */
export const pressScale = { row: 0.985, tile: 0.965, button: 0.92 } as const;

const MAX_STAGGERED = 8;

/** list / grid items on first appearance: disabled on web where Reanimated layout entering causes stacked rows */
export const enterItem = (index = 0) =>
  Platform.OS === "web"
    ? undefined
    : FadeInDown.duration(duration.slow)
        .delay(Math.min(index, MAX_STAGGERED) * 35)
        .easing(easing.out)
        .withInitialValues({ opacity: 0, transform: [{ translateY: 10 }] })
        .reduceMotion(ReduceMotion.System);

export const fadeIn = FadeIn.duration(duration.base).easing(easing.out).reduceMotion(ReduceMotion.System);
export const fadeOut = FadeOut.duration(duration.quick).reduceMotion(ReduceMotion.System);

/** pointer devices (pc, web) get hover states; touch screens never do */
export const HAS_HOVER = Platform.OS === "web";
