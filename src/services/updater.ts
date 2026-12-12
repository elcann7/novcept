import { Linking, Platform } from "react-native";
import Constants from "expo-constants";
import { create } from "zustand";
import { NovceptNativeAudio } from "../../modules/novcept-audio";

const UPDATE_REPO = "elcann7/novcept";
export const ALTSTORE_SOURCE_URL = "https://novcept.com/altstore.json";

export type MobileUpdatePhase = "idle" | "checking" | "available" | "upToDate" | "downloading" | "ready" | "error";

export interface MobileUpdateState {
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  downloadUrl: string;
  assetSize: number;
  downloadedApkPath: string | null;
  phase: MobileUpdatePhase;
  percent: number;
  receivedBytes: number;
  totalBytes: number;
  error: string | null;
  dismissedVersion: string | null;
  checkForUpdates: (silent?: boolean) => Promise<void>;
  startAndroidUpdate: () => Promise<void>;
  cancelAndroidUpdate: () => void;
  installDownloadedApk: () => void;
  openIosUpdater: (mode: "sidestore" | "altstore" | "ipa") => Promise<void>;
  dismissBanner: () => void;
}

function getCurrentAppVersion(): string {
  return (
    Constants.expoConfig?.version ||
    (Constants as unknown as { nativeAppVersion?: string }).nativeAppVersion ||
    "3.7.0"
  );
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da !== db) return da > db ? 1 : -1;
  }
  return 0;
}

let progressSub: { remove: () => void } | null = null;

export const useMobileUpdater = create<MobileUpdateState>((set, get) => ({
  currentVersion: getCurrentAppVersion(),
  latestVersion: getCurrentAppVersion(),
  releaseUrl: `https://github.com/${UPDATE_REPO}/releases/latest`,
  downloadUrl: "",
  assetSize: 0,
  downloadedApkPath: null,
  phase: "idle",
  percent: 0,
  receivedBytes: 0,
  totalBytes: 0,
  error: null,
  dismissedVersion: null,

  checkForUpdates: async (silent = true) => {
    if (get().phase === "downloading" || get().phase === "ready") return;
    const currentVersion = getCurrentAppVersion();
    if (!silent) set({ phase: "checking", error: null, currentVersion });
    try {
      const res = await fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": `Novcept-Mobile/${currentVersion}`,
        },
      });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const data = (await res.json()) as {
        tag_name?: string;
        html_url?: string;
        assets?: Array<{ name?: string; size?: number; browser_download_url?: string }>;
      };
      const latestVersion = String(data.tag_name || "").replace(/^v/i, "") || currentVersion;
      const assets = Array.isArray(data.assets) ? data.assets : [];
      const extRe = Platform.OS === "ios" ? /\.ipa$/i : /\.apk$/i;
      const asset = assets.find((a) => extRe.test(String(a?.name || "")));
      const hasUpdate = Boolean(
        latestVersion &&
          asset?.browser_download_url &&
          compareSemver(latestVersion, currentVersion) > 0,
      );

      if (hasUpdate && asset?.browser_download_url) {
        set({
          currentVersion,
          latestVersion,
          releaseUrl: data.html_url || get().releaseUrl,
          downloadUrl: asset.browser_download_url,
          assetSize: Number(asset.size || 0),
          phase: "available",
          error: null,
          dismissedVersion: silent ? get().dismissedVersion : null,
        });
      } else {
        set({
          currentVersion,
          latestVersion,
          phase: silent ? "idle" : "upToDate",
          error: null,
        });
      }
    } catch (err) {
      set({
        currentVersion,
        phase: silent ? get().phase : "error",
        error: silent ? null : err instanceof Error ? err.message : "Could not check for updates",
      });
    }
  },

  startAndroidUpdate: async () => {
    const s = get();
    if (Platform.OS !== "android" || !s.downloadUrl) return;
    if (!NovceptNativeAudio?.downloadApk) {
      await Linking.openURL(s.downloadUrl);
      return;
    }
    if (s.phase === "downloading") return;

    progressSub?.remove();
    progressSub = NovceptNativeAudio.addListener("onUpdateProgress", (ev) => {
      set({
        receivedBytes: ev.receivedBytes,
        totalBytes: ev.totalBytes,
        percent: ev.percent,
      });
    });

    set({
      phase: "downloading",
      percent: 0,
      receivedBytes: 0,
      totalBytes: s.assetSize,
      error: null,
    });
    try {
      const apkPath = await NovceptNativeAudio.downloadApk(s.downloadUrl, s.assetSize || 0);
      progressSub?.remove();
      progressSub = null;
      set({ phase: "ready", percent: 100, downloadedApkPath: apkPath, error: null });
      NovceptNativeAudio.installApk?.(apkPath);
    } catch (err) {
      progressSub?.remove();
      progressSub = null;
      if (get().phase === "downloading") {
        set({
          phase: "error",
          error: err instanceof Error ? err.message : "Update download failed",
        });
      }
    }
  },

  cancelAndroidUpdate: () => {
    NovceptNativeAudio?.cancelApkDownload?.();
    progressSub?.remove();
    progressSub = null;
    set({ phase: "available", percent: 0, receivedBytes: 0 });
  },

  installDownloadedApk: () => {
    const p = get().downloadedApkPath;
    if (p && NovceptNativeAudio?.installApk) {
      NovceptNativeAudio.installApk(p);
    }
  },

  openIosUpdater: async (mode) => {
    const s = get();
    const encoded = encodeURIComponent(ALTSTORE_SOURCE_URL);
    if (mode === "sidestore") {
      const url = `sidestore://source?url=${encoded}`;
      if (await Linking.canOpenURL(url).catch(() => false)) {
        await Linking.openURL(url);
        return;
      }
      await Linking.openURL(s.downloadUrl || s.releaseUrl);
      return;
    }
    if (mode === "altstore") {
      const url = `altstore://source?url=${encoded}`;
      if (await Linking.canOpenURL(url).catch(() => false)) {
        await Linking.openURL(url);
        return;
      }
      await Linking.openURL(s.downloadUrl || s.releaseUrl);
      return;
    }
    await Linking.openURL(s.downloadUrl || s.releaseUrl);
  },

  dismissBanner: () => set((s) => ({ dismissedVersion: s.latestVersion })),
}));
