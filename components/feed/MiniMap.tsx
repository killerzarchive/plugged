import { squircle } from "@/constants/layout";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { useColors } from "@/contexts/theme";
import React from "react";
import { Alert, Linking, Platform, StyleSheet, TouchableOpacity, View, ViewStyle } from "react-native";
import MapView from "react-native-maps";

export interface MiniMapProps {
  name: string;
  lat: number;
  lng: number;
  size?: number;
  style?: ViewStyle;
}

const SPAN = 0.006;

/**
 * A small, still map centred on a business. Tapping it opens the phone's maps app.
 *
 * @example <MiniMap name={b.name} lat={30.26} lng={-97.74} />
 */
export function MiniMap({ name, lat, lng, size = 84, style }: MiniMapProps) {
  const C = useColors();

  async function openMaps() {
    const label = encodeURIComponent(name);
    const url =
      Platform.OS === "ios"
        ? `https://maps.apple.com/?ll=${lat},${lng}&q=${label}`
        : `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert("Couldn't open maps", "Please try again.");
    }
  }

  return (
    <TouchableOpacity
      onPress={openMaps}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={`Open ${name} in maps`}
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: squircle(size) - 4, backgroundColor: C.card2 },
        style,
      ]}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <MapView
          style={StyleSheet.absoluteFill}
          region={{ latitude: lat, longitude: lng, latitudeDelta: SPAN, longitudeDelta: SPAN }}
          liteMode
          userInterfaceStyle={C.dark ? "dark" : "light"}
          customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          toolbarEnabled={false}
          showsCompass={false}
          showsPointsOfInterests={false}
        />
        {/* The map is always centred on the business, so a plain view is the
            pin. Real markers are costly and crash-prone inside lists. */}
        <View style={styles.pinWrap}>
          <View style={[styles.pin, { backgroundColor: C.accent, borderColor: C.accentInv }]} />
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  tile: { borderWidth: 2, borderColor: "#FFFFFF", overflow: "hidden" },
  pinWrap: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  pin: { width: 16, height: 16, borderRadius: 8, borderWidth: 3 },
});
