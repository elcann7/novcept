import { useCallback, useRef } from "react";
import { lockDrag, unlockDrag } from "./dragLock";

/** minimum gap between value updates sent to the store / audio engine while dragging */
export const EMIT_MS = 50;

// stable js-thread entry points for the ui-thread gesture worklets (worklets cannot read refs):
// they always call the latest onChange / onCommit
export function useDragCallbacks<T>(onChange?: (v: T) => void, onCommit?: (v: T) => void) {
  const live = useRef({ onChange, onCommit });
  live.current = { onChange, onCommit };
  const emit = useCallback((v: T) => live.current.onChange?.(v), []);
  const commit = useCallback((v: T) => live.current.onCommit?.(v), []);
  return { emit, commit, lock: lockDrag, unlock: unlockDrag };
}
