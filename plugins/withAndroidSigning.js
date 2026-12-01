// release signing for android: reads the keystore from env vars so the same key
// signs every build (updates install over the old version) and the secrets never
// live in the repo. survives `expo prebuild --clean` because it patches the
// generated android/app/build.gradle each time.
// env: NOVCEPT_KEYSTORE_FILE, NOVCEPT_KEYSTORE_PASSWORD, NOVCEPT_KEY_ALIAS, NOVCEPT_KEY_PASSWORD
const { withAppBuildGradle } = require("expo/config-plugins");

const MARK = "// novcept-release-signing";

module.exports = function withAndroidSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let src = cfg.modResults.contents;
    if (src.includes(MARK)) return cfg;

    const release = `
        release {
            ${MARK}
            if (System.getenv("NOVCEPT_KEYSTORE_FILE")) {
                storeFile file(System.getenv("NOVCEPT_KEYSTORE_FILE"))
                storePassword System.getenv("NOVCEPT_KEYSTORE_PASSWORD")
                keyAlias System.getenv("NOVCEPT_KEY_ALIAS")
                keyPassword System.getenv("NOVCEPT_KEY_PASSWORD")
            }
        }`;
    // add a release config next to the generated debug one
    src = src.replace(/signingConfigs\s*\{/, (m) => `${m}${release}`);
    // point the release build type at it (only when the keystore env is present)
    src = src.replace(
      /(buildTypes\s*\{[\s\S]*?release\s*\{[\s\S]*?)signingConfig\s+signingConfigs\.debug/,
      `$1signingConfig System.getenv("NOVCEPT_KEYSTORE_FILE") ? signingConfigs.release : signingConfigs.debug`
    );
    // monotonically increasing versionCode so a newer build installs over an older one
    src = src.replace(
      /versionCode\s+\d+/,
      'versionCode Integer.parseInt(System.getenv("NOVCEPT_VERSION_CODE") ?: "1")'
    );
    cfg.modResults.contents = src;
    return cfg;
  });
};
