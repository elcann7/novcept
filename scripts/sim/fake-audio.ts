export type AudioStatus = any; export type AudioPlayer = any;
export const players: any[] = [];
export async function setAudioModeAsync() {}
export function createAudioPlayer(src: any) {
  const p: any = { src: src.uri, volume: 1, playing: false, time: 0, removed: false, listeners: [] as any[],
    addListener(_: string, fn: any) { p.listeners.push(fn); return { remove() { p.listeners = []; } }; },
    emit(extra: any = {}) { for (const fn of p.listeners) fn({ isLoaded: true, duration: p.dur, currentTime: p.time, playing: p.playing, ...extra }); },
    play() { p.playing = true; }, pause() { p.playing = false; }, async seekTo(t: number) { p.time = t; },
    setPlaybackRate() {}, clearLockScreenControls() {}, setActiveForLockScreen() {}, updateLockScreenMetadata() {},
    remove() { p.removed = true; }, dur: 0 };
  players.push(p);
  return p;
}
