// wires the play-session tracker to the player: reads the engine's position updates and the
// player store, never changes them. started once from the root layout.
import { AppState } from "react-native";
import { EchoAudio } from "../../modules/echo-audio";
import { usePlayer } from "../store/player";
import { useLibrary } from "../store/library";
import { playSink, recoverPending } from "../store/plays";
import { PlaySessionTracker } from "./playSession";

let started = false;

export function startPlayTracking() {
  if (started) return;
  started = true;
  recoverPending();
  // "recent" only gets a song once it was really listened to (30 s, or 45 % of a short track)
  const tracker = new PlaySessionTracker(playSink, Date.now, (track) => useLibrary.getState().played(track));
  const keyOf = () => {
    const { queue, index } = usePlayer.getState();
    const track = queue[index];
    return track ? { track, key: `${index}:${track.id}` } : null;
  };

  EchoAudio.addListener("onState", (state) => {
    const player = usePlayer.getState();
    // a song is loading: these updates may still belong to the previous one
    if (player.loading) return;
    const now = keyOf();
    if (!now) return;
    tracker.state(now.track, now.key, state.position, state.playing, player.repeat === "one");
  });

  // the queue moved to another song (next / previous / jump / new queue / finished crossfade):
  // close the old session right away, so two songs never share one
  usePlayer.subscribe(() => tracker.sync(keyOf()?.key ?? null));

  AppState.addEventListener("change", (status) => {
    if (status === "active") tracker.toForeground();
    else tracker.toBackground();
  });
}
