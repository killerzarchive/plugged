import { BusinessCard, CardBusiness } from "@/components/explore/BusinessCard";
import { Avatar } from "@/components/ui/Avatar";
import { squircle } from "@/constants/layout";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { useColors } from "@/contexts/theme";
import * as Haptics from "expo-haptics";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View, ViewStyle } from "react-native";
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
  /** True once businesses have loaded, so "nothing here" isn't shown too early. */
  loaded: boolean;
  style?: ViewStyle;
}

const PIN = 38;
const FIT_COUNT = 10;
const NEARBY_M = 50_000;
const MIN_SPAN = 0.02;

/** Frames the nearest matches, plus the user when they're reasonably close. */
function regionFor(places: MapPlace[], me: ExploreMapProps["me"]): Region | null {
  const nearest = places
    .filter((p) => p.matches)
    .sort((a, b) => (a.meters ?? Number.MAX_VALUE) - (b.meters ?? Number.MAX_VALUE))
    .slice(0, FIT_COUNT);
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
 * Explore as a map: each business is its picture on a pin, and tapping one
 * shows its card above the tabs.
 *
 * @example <ExploreMap places={places} me={coords} loaded />
 */
export function ExploreMap({ places, me, loaded, style }: ExploreMapProps) {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapView>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const target = useMemo(() => regionFor(places, me), [places, me]);
  const [initialRegion] = useState(target);

  // Reframe when the search, topic or location changes the results.
  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => mapRef.current?.animateToRegion(target, 400), 350);
    return () => clearTimeout(t);
  }, [target]);

  const selected = places.find((p) => p.matches && String(p.business.id) === selectedId);
  const nothing = loaded && !places.some((p) => p.matches);
  const aboveTabs = Math.max(insets.bottom, 20) + 114;

  return (
    <View style={[styles.wrap, { backgroundColor: C.card2 }, style]}>
      <MapView
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion ?? undefined}
        userInterfaceStyle={C.dark ? "dark" : "light"}
        customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
        mapPadding={{ top: 0, left: 0, right: 0, bottom: aboveTabs }}
        showsUserLocation
        showsMyLocationButton={false}
        showsCompass={false}
        showsPointsOfInterests={false}
        toolbarEnabled={false}
        rotateEnabled={false}
        pitchEnabled={false}
        moveOnMarkerPress={false}
        onPress={(e) => {
          // Android also reports marker taps here.
          if (e.nativeEvent.action !== "marker-press") setSelectedId(null);
        }}
      >
        {places.map((place) => {
          const id = String(place.business.id);
          return (
            <BusinessMarker
              key={id}
              place={place}
              active={id === selectedId}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedId(id);
                // Keep the pin clear of its card.
                mapRef.current?.animateCamera({ center: { latitude: place.lat, longitude: place.lng } }, { duration: 350 });
              }}
            />
          );
        })}
      </MapView>

      {nothing && (
        <View style={[styles.notice, { backgroundColor: C.bg }]} pointerEvents="none">
          <Text style={[styles.noticeText, { color: C.txt }]}>No matches on the map</Text>
        </View>
      )}
      {selected && (
        <View style={[styles.card, { bottom: aboveTabs }]} pointerEvents="box-none">
          <BusinessCard business={selected.business} meters={selected.meters} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, borderTopLeftRadius: 30, borderTopRightRadius: 30, overflow: "hidden" },
  pin: { padding: 3, borderRadius: squircle(PIN) + 3 },
  notice: {
    position: "absolute",
    top: 16,
    alignSelf: "center",
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 19,
    justifyContent: "center",
  },
  noticeText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  card: { position: "absolute", left: 0, right: 0 },
});
