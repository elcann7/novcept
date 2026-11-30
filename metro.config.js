// youtubei.js ships ES modules with import cycles that metro trips over
// ("cannot access Platform before initialization"); its prebuilt single-file
// bundles have none, so point metro at those.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
// expo-sqlite's web worker imports a .wasm file; metro must treat it as an asset.
if (!config.resolver.assetExts.includes("wasm")) config.resolver.assetExts.push("wasm");
const bundles = path.join(__dirname, "node_modules", "youtubei.js", "bundle");

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "youtubei.js") {
    return {
      type: "sourceFile",
      filePath: path.join(bundles, platform === "web" ? "browser.js" : "react-native.js"),
    };
  }
  return resolveRequest
    ? resolveRequest(context, moduleName, platform)
    : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
