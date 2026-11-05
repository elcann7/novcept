import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { homeFeed } from "../../src/services/youtube";
import { useAsync } from "../../src/ui/useAsync";
import { BOTTOM_SPACE, ShelfRow } from "../../src/ui/Shelves";
import { EmptyState } from "../../src/ui/components";
import { colors, space, type } from "../../src/ui/theme";
import { useLibrary } from "../../src/store/library";

function greeting() {
  const hour = new Date().getHours();
  if (hour < 5) return "Gecən xeyir";
  if (hour < 12) return "Sabahın xeyir";
  if (hour < 18) return "Günortan xeyir";
  return "Axşamın xeyir";
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const feed = useAsync(homeFeed, []);
  const recent = useLibrary((state) => state.recent);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingTop: insets.top + space(3), paddingBottom: BOTTOM_SPACE }}
      refreshControl={<RefreshControl refreshing={feed.loading && Boolean(feed.data)} onRefresh={feed.reload} tintColor={colors.secondary} />}
    >
      <View style={styles.header}>
        <Text style={styles.overline}>{greeting()}</Text>
        <Text style={type.largeTitle}>Dinlə</Text>
      </View>

      {recent.length > 0 ? (
        <ShelfRow
          shelf={{ title: "Son dinlədiklərin", items: recent.slice(0, 15).map((track) => ({ type: "track", track })) }}
          size={132}
        />
      ) : null}

      {feed.data?.map((shelf, i) => <ShelfRow key={`${shelf.title}-${i}`} shelf={shelf} />)}

      {feed.loading && !feed.data ? (
        <ActivityIndicator style={{ marginTop: space(16) }} color={colors.secondary} />
      ) : null}
      {feed.error ? (
        <Pressable onPress={feed.reload}>
          <EmptyState icon="cloud-offline-outline" title="Yüklənmədi" body={`İnternetini yoxla və toxun ki, yenidən cəhd edim.
${feed.error}`} />
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: space(4) },
  overline: { color: colors.accent, fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.6 },
});
