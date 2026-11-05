import { Innertube } from "youtubei.js";
for (const opts of [{}, { location: "AZ" }, { lang: "en" }, { lang: "en", location: "AZ" }]) {
  const yt = await Innertube.create({ generate_session_locally: true, retrieve_player: false, ...opts });
  const out: string[] = [];
  for (let i = 0; i < 3; i++) {
    const info: any = await yt.getBasicInfo("Si9kPTO9fi8", { client: "VISIONOS" }).catch((e) => ({ playability_status: { status: "ERR " + e.message.slice(0, 30) } }));
    out.push(info.playability_status?.status);
  }
  console.log(JSON.stringify(opts), out.join(","));
}
