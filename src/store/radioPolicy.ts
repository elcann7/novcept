// the one place the player's radio refill asks "which of these should I queue?".
// the default queues everything it was given (the plain radio); Dalga swaps in a
// policy that keeps its familiar / new ratio. kept apart from the player so the
// two stores do not import each other.
import { create } from "zustand";
import type { Track } from "../services/types";

export const useRadioPolicy = create<{ policy: (candidates: Track[]) => Track[] }>(() => ({
  policy: (candidates) => candidates,
}));
