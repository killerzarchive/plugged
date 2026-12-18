import { BusinessCard, CardBusiness } from "@/components/explore/BusinessCard";
import { Avatar } from "@/components/ui/Avatar";
import { layout, squircle, tabDockHeight } from "@/constants/layout";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { useColors } from "@/contexts/theme";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, Text, useWindowDimensions, View, ViewStyle } from "react-native";
import MapView, { Marker, Region } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface MapPlace {
  business: CardBusiness;
  lat: number;
  lng: number;
  meters: number | null;
  /** False when filtered out: the pin is faded rather than removed. */
  matches: boolean;
}

export interface ExploreMapProps {
  /** Every business with a location, including ones that don't match. */
  places: MapPlace[];
  me: { lat: number; lng: number } | null;
  /** True once businesses have loaded, so an empty result isn't shown too early. */
  loaded: boolean;
  /** Height covered by the controls floating over the top of the map. */
  topInset: number;
  style?: ViewStyle;
}

const PIN = 38;
const FIT_COUNT = 10;
const NEARBY_M = 50_000;
const MIN_SPAN = 0.02;

const CARD_HEIGHT = 140;
const CARD_GAP = 8;
/** How much narrower a card is than the screen, so the next one peeks in. */
const CARD_PEEK = 40;
/** Space the floating check-in button takes above the panel. */
const BUTTON_SPACE = 70;

/** Frames the nearest spots (already sorted), plus the user when they're reasonably close. */
function regionFor(spots: MapPlace[], me: ExploreMapProps["me"]): Region | null {
  const nearest = spots.slice(0, FIT_COUNT);
  const points: { lat: number; lng: number }[] = [...nearest];
  if (me && (!nearest.length || (nearest[0].meters ?? Number.MAX_VALUE) < NEARBY_M)) points.push(me);
  if (!points.length) return null;

  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
  return {
    latitude: (south + north) / 2,
    longitude: (west + east) / 2,
    latitudeDelta: Math.min(Math.max((north - south) * 1.6, MIN_SPAN), 120),
    longitudeDelta: Math.min(Math.max((east - west) * 1.6, MIN_SPAN), 120),
  };
}

function BusinessMarker({ place, active, onPress }: { place: MapPlace; active: boolean; onPress: () => void }) {
  const C = useColors();
  const { business, matches } = place;
  // Pins redraw briefly after a visual change (and while pictures load), then
  // freeze, because constantly redrawing markers is slow.
  const look = `${active}-${C.dark}-${business.avatar ?? ""}`;
  const [drawnLook, setDrawnLook] = useState<string | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setDrawnLook(look), 2000);
    return () => clearTimeout(t);
  }, [look]);

  return (
    <Marker
      coordinate={{ latitude: place.lat, longitude: place.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      opacity={matches ? 1 : 0.15}
      zIndex={active ? 2 : matches ? 1 : 0}
      tracksViewChanges={drawnLook !== look}
      accessibilityLabel={business.name}
      onPress={() => matches && onPress()}
    >
      <View style={[styles.pin, { backgroundColor: active ? C.accent : C.bg }]}>
        <Avatar uri={business.avatar} name={business.name} size={PIN} />
      </View>
    </Marker>
  );
}

/**
 * Full-screen Explore map with a fixed panel of spots just above the tabs. The
 * spot showing in the panel is the highlighted pin: swiping the spots moves the
 * map, and tapping a pin brings up its spot.
 *
 * @example <ExploreMap places={places} me={coords} loaded topInset={170} />
 */
export function ExploreMap({ places, me, loaded, topInset, style }: ExploreMapProps) {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const mapRef = useRef<MapView>(null);
  const listRef = useRef<FlatList<MapPlace>>(null);

  const spots = useMemo(
    () =>
      places
        .filter((p) => p.matches)
        .sort((a, b) => (a.meters ?? Number.MAX_VALUE) - (b.meters ?? Number.MAX_VALUE)),
    [places],
  );
  // New results start again from the first spot.
  const spotsKey = spots.map((p) => p.business.id).join(",");
  const [chosen, setChosen] = useState({ spotsKey, index: 0 });
  const index = chosen.spotsKey === spotsKey ? chosen.index : 0;
  const selectedId = spots[index]?.business.id;

  const target = useMemo(() => regionFor(spots, me), [spots, me]);
  const targetKey = JSON.stringify(target);
  const [initialRegion] = useState(target);

  // Reframe when the search, topic or location changes the results.
  useEffect(() => {
    const region = JSON.parse(targetKey) as Region | null;
    if (!region) return;
    const t = setTimeout(() => mapRef.current?.animateToRegion(region, 400), 350);
    return () => clearTimeout(t);
  }, [targetKey]);

  function choose(next: number) {
    const place = spots[next];
    if (!place || next === index) return;
    Haptics.selectionAsync();
    setChosen({ spotsKey, index: next });
    mapRef.current?.animateCamera({ center: { latitude: place.lat, longitude: place.lng } }, { duration: 350 });
  }

  const cardWidth = width - CARD_PEEK;
  const step = cardWidth + CARD_GAP;
  const dock = tabDockHeight(insets.bottom);

  return (
    <View style={[styles.wrap, { backgroundColor: C.card2 }, style]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion ?? undefined}
        userInterfaceStyle={C.dark ? "dark" : "light"}
        customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
        mapPadding={{ top: topInset, left: 0, right: 0, bottom: layout.mapPanelHeight + BUTTON_SPACE + dock }}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        showsPointsOfInterests={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        moveOnMarkerPress={false}
      >
        {places.map((place) => {
          const id = place.business.id;
          return (
            <BusinessMarker
              key={String(id)}
              place={place}
              active={id === selectedId}
              onPress={() => {
                const next = spots.findIndex((p) => p.business.id === id);
                choose(next);
                listRef.current?.scrollToOffset({ offset: next * step, animated: true });
              }}
            />
          );
        })}
      </MapView>

      <View style={[styles.panel, { backgroundColor: C.bg, bottom: dock }]}>
        <Text style={[styles.count, { color: C.txt }]}>
          {!loaded ? "Finding spots…" : `${spots.length} ${spots.length === 1 ? "spot" : "spots"}`}
        </Text>
        {spots.length === 0 ? (
          <View style={styles.empty}>
            <Text style={[styles.emptyText, { color: C.txt2 }]}>
              {loaded ? "Nothing matches on the map. Try another search or topic." : ""}
            </Text>
          </View>
        ) : (
          <FlatList
            key={spotsKey}
            ref={listRef}
            horizontal
            data={spots}
            extraData={cardWidth}
            keyExtractor={(p) => String(p.business.id)}
            renderItem={({ item }) => (
              <BusinessCard business={item.business} meters={item.meters} style={{ ...styles.card, width: cardWidth }} />
            )}
            getItemLayout={(_, i) => ({ length: step, offset: step * i, index: i })}
            snapToInterval={step}
            decelerationRate="fast"
            scrollEnabled={spots.length > 1}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.spots}
            style={styles.list}
            onMomentumScrollEnd={(e) => {
              const next = Math.round(e.nativeEvent.contentOffset.x / step);
              choose(Math.min(Math.max(next, 0), spots.length - 1));
            }}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden" },
  pin: { padding: 3, borderRadius: squircle(PIN) + 3 },
  panel: {
    position: "absolute",
    left: 0,
    right: 0,
    height: layout.mapPanelHeight,
    paddingTop: 18,
    paddingBottom: 6,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  count: { fontFamily: "Roobert-Bold", fontSize: 18, lineHeight: 22, letterSpacing: -0.4, paddingHorizontal: 20 },
  list: { height: CARD_HEIGHT, marginTop: 12, flexGrow: 0 },
  spots: { paddingHorizontal: CARD_PEEK / 2, gap: CARD_GAP },
  card: { height: CARD_HEIGHT, marginHorizontal: 0, marginBottom: 0 },
  empty: { height: CARD_HEIGHT, marginTop: 12, paddingHorizontal: 20 },
  emptyText: { fontFamily: "Roobert-Regular", fontSize: 14, lineHeight: 20 },
});
