import { resolveStream } from "../src/services/stream.ts";
const st = await resolveStream("Si9kPTO9fi8");
console.log("client", st.client, st.contentLength);
const total = st.contentLength!;
for (const chunk of [1 << 20, 4 << 20, total]) {
  const t = Date.now(); let got = 0; let status = 0;
  for (let start = 0; start < total; start += chunk) {
    const end = Math.min(total, start + chunk) - 1;
    const r = await fetch(st.url, { headers: { range: `bytes=${start}-${end}` } });
    status = r.status; got += (await r.arrayBuffer()).byteLength;
    if (status !== 206) break;
  }
  console.log(`chunk ${(chunk / 1048576).toFixed(1)}MB`, status, (got / 1e6).toFixed(2), "MB in", Date.now() - t, "ms");
}
