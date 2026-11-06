Engine simulation for `modules/echo-audio/src/ExpoGoAudio.ts` against a fake expo-audio.

    D=$TEMP/echo-sim; mkdir -p $D
    sed 's#from "expo-audio"#from "./fake-audio"#; s#from "./EchoAudio.types"#from "./types"#' modules/echo-audio/src/ExpoGoAudio.ts > $D/engine.ts
    echo 'export type EchoAudioApi = any; export type EchoEvents = any; export type EchoNowPlaying = any; export type EchoSource = any; export type EchoState = any;' > $D/types.ts
    cp scripts/sim/fake-audio.ts scripts/sim/expo-go-engine.mts $D/ && (cd $D && npx --prefix "$OLDPWD" tsx expo-go-engine.mts)
