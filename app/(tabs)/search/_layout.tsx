import { Stack } from "expo-router";

export default function SearchStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: "#09090B" },
        animation: "default",
      }}
    />
  );
}
