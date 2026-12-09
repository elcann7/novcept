import React from "react";
import { useLocalSearchParams } from "expo-router";
import { TabPageShell } from "./TabPageShell";
import { HomeScreen } from "../screens/HomeScreen";
import { SearchScreen } from "../screens/SearchScreen";
import { LibraryScreen } from "../screens/LibraryScreen";
import { ProfileScreen } from "../screens/ProfileScreen";
import { SettingsScreen } from "../screens/SettingsScreen";
import {
  AlbumScreen,
  ArtistScreen,
  CachedScreen,
  DownloadsScreen,
  LikedScreen,
  MixScreen,
  PlaylistScreen,
} from "../screens/CollectionScreens";
import { getRouteFallbackAlbum, getRouteFallbackArtist } from "../store/useAppStore";

function decodeParam(raw: string | string[] | undefined): string {
  const s = Array.isArray(raw) ? raw[0] || "" : raw || "";
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export function HomePage() {
  return (
    <TabPageShell tab="home">
      <HomeScreen />
    </TabPageShell>
  );
}

export function SearchPage() {
  return (
    <TabPageShell tab="search">
      <SearchScreen />
    </TabPageShell>
  );
}

export function LibraryPage() {
  return (
    <TabPageShell tab="library">
      <LibraryScreen />
    </TabPageShell>
  );
}

export function ProfilePage() {
  return (
    <TabPageShell tab="profile">
      <ProfileScreen />
    </TabPageShell>
  );
}

export function SettingsPage() {
  return (
    <TabPageShell>
      <SettingsScreen />
    </TabPageShell>
  );
}

export function LikedPage() {
  return (
    <TabPageShell>
      <LikedScreen />
    </TabPageShell>
  );
}

export function DownloadsPage() {
  return (
    <TabPageShell>
      <DownloadsScreen />
    </TabPageShell>
  );
}

export function CachedPage() {
  return (
    <TabPageShell>
      <CachedScreen />
    </TabPageShell>
  );
}

export function AlbumPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const decoded = decodeParam(id);
  return (
    <TabPageShell>
      <AlbumScreen id={decoded} fallback={getRouteFallbackAlbum(decoded)} />
    </TabPageShell>
  );
}

export function ArtistPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const decoded = decodeParam(id);
  return (
    <TabPageShell>
      <ArtistScreen id={decoded} fallback={getRouteFallbackArtist(decoded)} />
    </TabPageShell>
  );
}

export function MixPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <TabPageShell>
      <MixScreen id={decodeParam(id)} />
    </TabPageShell>
  );
}

export function PlaylistPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <TabPageShell>
      <PlaylistScreen id={decodeParam(id)} />
    </TabPageShell>
  );
}
