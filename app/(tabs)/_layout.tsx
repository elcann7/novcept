// Official iOS 26 NativeTabs (UITabBarController Liquid Glass + SF Symbols + Apple Music BottomAccessory).
import React from "react";
import { NativeTabs } from "expo-router/native-tabs";
import { AccessoryMiniPlayer } from "../../src/components/AccessoryMiniPlayer";

export default function TabsLayout() {
  return (
    <NativeTabs
      minimizeBehavior="onScrollDown"
      tintColor="#FFFFFF"
      iconColor={{ default: "rgba(255,255,255,0.62)", selected: "#FFFFFF" }}
      labelStyle={{
        default: { color: "rgba(255,255,255,0.62)", fontSize: 10, fontWeight: "600" },
        selected: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
      }}
    >
      <NativeTabs.BottomAccessory>
        <AccessoryMiniPlayer />
      </NativeTabs.BottomAccessory>

      <NativeTabs.Trigger name="home">
        <NativeTabs.Trigger.Icon sf={{ default: "house", selected: "house.fill" }} />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="search">
        <NativeTabs.Trigger.Icon sf={{ default: "magnifyingglass", selected: "magnifyingglass" }} />
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="library">
        <NativeTabs.Trigger.Icon sf={{ default: "music.note.list", selected: "music.note.list" }} />
        <NativeTabs.Trigger.Label>Library</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Icon sf={{ default: "person.crop.circle", selected: "person.crop.circle.fill" }} />
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
