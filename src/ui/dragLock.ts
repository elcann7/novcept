// while a finger drags a slider, the native sheet / modal must not treat the same touch as its own
// swipe: screens subscribe with useDragLocked() and turn gestureEnabled / scrolling off.
import { useEffect } from "react";
import { useNavigation } from "expo-router";
import { create } from "zustand";

const useLock = create<{ count: number }>(() => ({ count: 0 }));

export const lockDrag = () => useLock.setState((s) => ({ count: s.count + 1 }));
export const unlockDrag = () => useLock.setState((s) => ({ count: Math.max(0, s.count - 1) }));
export const useDragLocked = () => useLock((s) => s.count > 0);

/** sheet screens: no swipe-to-dismiss (or resize) while a slider is being dragged */
export function useSheetDragLock() {
  const navigation = useNavigation();
  const locked = useDragLocked();
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !locked });
    return () => navigation.setOptions({ gestureEnabled: true });
  }, [navigation, locked]);
  return locked;
}
