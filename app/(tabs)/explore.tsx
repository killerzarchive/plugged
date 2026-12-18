import { ALL_BUSINESSES, ME_QUERY } from "@/app/apollo/queries/general";
import { BusinessCard, CardBusiness } from "@/components/explore/BusinessCard";
import { ExploreMap, MapPlace } from "@/components/explore/ExploreMap";
import { Chip, ChipRow } from "@/components/ui/ChipRow";
import { LoadError } from "@/components/ui/LoadError";
import { TabHeader } from "@/components/ui/TabHeader";
import { businessMatchesCategory, deriveTopCategories, titleCase } from "@/constants/businessCategories";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { useMyLocation } from "@/hooks/useMyLocation";
import { haversineKm } from "@/lib/geo";
import { formatTagLabel } from "@/lib/tagName";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect, useNavigation } from "expo-router";
import { List, Map as MapIcon, Plus, Search, X } from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Keyboard,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const MAX_CAUSE_CHIPS = 8;
const MAX_CATEGORY_CHIPS = 6;
/** Search row and topic chips, as they float over the map. */
const CONTROLS_HEIGHT = 8 + 46 + 12 + 38 + 12;

const liveTags = (b: CardBusiness) => (b.tags ?? []).filter((t) => t.status !== "DISPUTED");

/** Case-insensitive match against name, categories, cause tags and address. */
function matchesQuery(b: CardBusiness, needle: string): boolean {
  if (!needle) return true;
  return [
    b.name,
    ...(b.type ?? []),
    ...liveTags(b).flatMap((t) => [t.tag.name, formatTagLabel(t.tag.name)]),
    b.location?.address,
  ].some((v) => (v ?? "").toLowerCase().includes(needle));
}

/** Explore: every business as a list of cards or on a map, filtered by cause, category or search. */
export default function ExploreScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { coords, refresh } = useMyLocation();
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "map">("list");

  const { data, error, refetch, networkStatus } = useQuery<{ allBusinesses: CardBusiness[] }>(ALL_BUSINESSES, {
    notifyOnNetworkStatusChange: true,
  });
  const { data: meData } = useQuery<{ me: { followingCauses?: { id: string }[] | null } | null }>(ME_QUERY);
  const businesses = useMemo(() => data?.allBusinesses ?? [], [data]);
  const withCoords = useBusinessesWithCoords(businesses);

  // Most-used causes first, then business categories.
  const chips = useMemo<Chip[]>(() => {
    const causes = new Map<string, { label: string; count: number }>();
    for (const b of businesses) {
      for (const t of liveTags(b)) {
        const cur = causes.get(String(t.causeTagId));
        if (cur) cur.count += 1;
        else causes.set(String(t.causeTagId), { label: formatTagLabel(t.tag.name), count: 1 });
      }
    }
    const causeChips = [...causes.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, MAX_CAUSE_CHIPS)
      .map(([id, c]) => ({ id: `cause:${id}`, label: c.label }));
    const asTyped = businesses.map((b) => ({ type: b.type ?? undefined }));
    const categoryChips = deriveTopCategories(asTyped, MAX_CATEGORY_CHIPS).map((c) => ({
      id: `type:${c.value}`,
      label: titleCase(c.value),
    }));
    return [...causeChips, ...categoryChips];
  }, [businesses]);

  const rows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const followed = new Set((meData?.me?.followingCauses ?? []).map((c) => String(c.id)));
    const position = new Map(withCoords.map((w) => [String(w.business.id), w]));

    return businesses
      .filter((b) => {
        if (!matchesQuery(b, needle)) return false;
        if (!topic) return true;
        const value = topic.slice(topic.indexOf(":") + 1);
        return topic.startsWith("cause:")
          ? liveTags(b).some((t) => String(t.causeTagId) === value)
          : businessMatchesCategory({ type: b.type ?? undefined }, value);
      })
      .map((business) => {
        const at = position.get(String(business.id));
        return {
          business,
          meters: coords && at ? haversineKm(coords.lat, coords.lng, at.lat, at.lng) * 1000 : null,
          forYou: liveTags(business).some((t) => followed.has(String(t.causeTagId))),
        };
      })
      // "for you" puts causes you follow first; everything else is nearest first.
      .sort(
        (a, b) =>
          (topic ? 0 : Number(b.forYou) - Number(a.forYou)) ||
          (a.meters ?? Number.MAX_VALUE) - (b.meters ?? Number.MAX_VALUE),
      );
  }, [businesses, withCoords, coords, meData, query, topic]);

  const places = useMemo<MapPlace[]>(() => {
    const matching = new Map(rows.map((r) => [String(r.business.id), r]));
    return withCoords.map(({ business, lat, lng }) => {
      const row = matching.get(String(business.id));
      return { business, lat, lng, meters: row?.meters ?? null, matches: !!row };
    });
  }, [rows, withCoords]);

  // The map takes the whole screen, so the tabs and check-in button step aside.
  const showMap = view === "map" && !(error && !data);
  const navigation = useNavigation();
  useEffect(() => {
    navigation.setOptions({ tabBarStyle: showMap ? { display: "none" } : undefined });
  }, [navigation, showMap]);

  // Android's back button returns to the list first.
  useFocusEffect(
    useCallback(() => {
      if (!showMap) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        setView("list");
        return true;
      });
      return () => sub.remove();
    }, [showMap]),
  );

  const onRefresh = () => {
    refetch();
    refresh();
  };

  const empty =
    error && !data ? (
      <LoadError onRetry={onRefresh} />
    ) : !data ? (
      <ActivityIndicator color={C.txt} style={styles.loader} />
    ) : (
      <View style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: C.txt }]}>
          {query.trim() ? `No matches for "${query.trim()}"` : "No businesses here yet"}
        </Text>
        <Text style={[styles.emptySub, { color: C.txt2 }]}>Know one that belongs here? Add it below.</Text>
      </View>
    );

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      {showMap ? (
        <ExploreMap
          places={places}
          me={coords}
          loaded={!!data}
          topInset={insets.top + CONTROLS_HEIGHT}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <TabHeader title="explore" />
      )}

      <View style={[styles.searchRow, showMap && { marginTop: insets.top + 8 }]}>
        <View style={[styles.search, { backgroundColor: C.card }]}>
          <Search size={18} color={C.txt2} strokeWidth={2.2} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search"
            placeholderTextColor={C.txt3}
            returnKeyType="search"
            autoCorrect={false}
            style={[styles.searchInput, { color: C.txt }]}
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={() => setQuery("")}
              activeOpacity={0.82}
              accessibilityLabel="Clear search"
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <X size={17} color={C.txt2} strokeWidth={2.2} />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity
          onPress={() => {
            Haptics.selectionAsync();
            Keyboard.dismiss();
            setView((v) => (v === "list" ? "map" : "list"));
          }}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel={view === "list" ? "Show map" : "Show list"}
          style={[styles.viewBtn, { backgroundColor: C.card2 }]}
        >
          {view === "list" ? (
            <MapIcon size={17} color={C.txt} strokeWidth={2.2} />
          ) : (
            <List size={17} color={C.txt} strokeWidth={2.2} />
          )}
          <Text style={[styles.viewBtnText, { color: C.txt }]}>{view === "list" ? "map" : "list"}</Text>
        </TouchableOpacity>
      </View>
      <ChipRow chips={chips} activeId={topic} onChange={setTopic} />

      {!showMap && (
        <FlatList
          data={rows}
          keyExtractor={(r) => String(r.business.id)}
          renderItem={({ item }) => <BusinessCard business={item.business} meters={item.meters} />}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + layout.tabClearance }}
          refreshControl={<RefreshControl refreshing={networkStatus === 4} onRefresh={onRefresh} tintColor={C.txt2} />}
          ListEmptyComponent={empty}
          ListFooterComponent={
            data ? (
              <TouchableOpacity
                onPress={() => router.push({ pathname: "/add-business", params: { name: query.trim() } })}
                activeOpacity={0.82}
                style={styles.add}
              >
                <Plus size={17} color={C.txt} strokeWidth={2.4} />
                <Text style={[styles.addText, { color: C.txt }]}>Add a business</Text>
              </TouchableOpacity>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  searchRow: { flexDirection: "row", gap: 8, marginHorizontal: 14, marginBottom: 12 },
  viewBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
  },
  viewBtnText: { fontFamily: "Roobert-Bold", fontSize: 15, letterSpacing: -0.2 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    flex: 1,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 23,
  },
  searchInput: { flex: 1, height: "100%", fontFamily: "Roobert-Regular", fontSize: 15 },
  loader: { marginTop: 60 },
  empty: { alignItems: "center", paddingHorizontal: 40, paddingVertical: 48, gap: 6 },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.4, textAlign: "center" },
  emptySub: { fontFamily: "Roobert-Regular", fontSize: 14, textAlign: "center" },
  add: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 52 },
  addText: { fontFamily: "Roobert-SemiBold", fontSize: 15 },
});
