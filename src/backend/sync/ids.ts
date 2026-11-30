// deterministic ids for the cloud mirror. pure: no react native, no storage.
//
// local playlists were created with ids like "pl-lx3k2-ab12", and plays have no id
// that survives a reinstall. the cloud wants uuids, so ids are derived from what the
// row already is: the same input always gives the same uuid, on every device.

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID_RE.test(value);

/** cyrb128: four 32-bit words from a string */
function hash128(text: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
}

const hex = (n: number) => n.toString(16).padStart(8, "0");

/** a uuid derived from the text (a real uuid passes through unchanged, lowercased) */
export function toUuid(input: string): string {
  if (isUuid(input)) return input.toLowerCase();
  const [a, b, c, d] = hash128(input);
  const all = hex(a) + hex(b) + hex(c) + hex(d);
  const variant = "89ab"[parseInt(all[16]!, 16) & 3]!;
  return `${all.slice(0, 8)}-${all.slice(8, 12)}-5${all.slice(13, 16)}-${variant}${all.slice(17, 20)}-${all.slice(20, 32)}`;
}

/** the idempotency key of a play: the same listen is the same id on every device */
export const playClientId = (trackId: string, startedAt: number) => toUuid(`play|${trackId}|${startedAt}`);

/** a playlist's id in the cloud (local ids that already are uuids are kept) */
export const playlistCloudId = (localId: string) => (isUuid(localId) ? localId.toLowerCase() : toUuid(`playlist|${localId}`));
