import { SectionHeader } from "@/components/ui/SectionHeader";
import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE, Region } from "react-native-maps";

export interface NearbyMapPin {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

export interface NearbyMiniMapProps {
  userCoords: { lat: number; lng: number } | null;
  pins: NearbyMapPin[];
  onPress?: () => void;
}

export function NearbyMiniMap({ userCoords, pins, onPress }: NearbyMiniMapProps) {
  const C = useColors();

  if (!userCoords) {
    return (
      <View>
        <SectionHeader title="Nearby" onSeeAll={onPress} />
        <View style={[styles.box, styles.empty, { borderColor: C.border2 }]}>
          <Text style={[styles.emptyText, { color: C.txt3 }]}>
            Turn on location to see what's nearby
          </Text>
        </View>
      </View>
    );
  }

  const region: Region = {
    latitude: userCoords.lat,
    longitude: userCoords.lng,
    latitudeDelta: 0.03,
    longitudeDelta: 0.03,
  };

  return (
    <View>
      <SectionHeader title="Mapview" onSeeAll={onPress} />
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.9}
        style={[styles.box, { borderColor: C.border }]}
      >
        <MapView
          style={StyleSheet.absoluteFill}
          provider={PROVIDER_GOOGLE}
          customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
          initialRegion={region}
          scrollEnabled={false}
          zoomEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          showsUserLocation={false}
          showsMyLocationButton={false}
          showsCompass={false}
          showsBuildings={false}
          showsTraffic={false}
          pointerEvents="none"
        >
          {pins.slice(0, 12).map((pin) => (
            <Marker
              key={pin.id}
              coordinate={{ latitude: pin.lat, longitude: pin.lng }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges={false}
            >
              <View style={[styles.pin, { backgroundColor: C.accent, borderColor: C.bg }]} />
            </Marker>
          ))}
        </MapView>

        <View style={[styles.tag, { backgroundColor: C.card, borderColor: C.border, width: '100%' }]}>
          <Text style={[styles.tagText, { color: C.txt }]}>Live mapview</Text>
        </View>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    height: 150,
    marginHorizontal: layout.screenPadding,
    borderRadius: layout.cardRadiusLg,
    borderWidth: layout.borderWidth,
    overflow: "hidden",
  },
  empty: {
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  emptyText: {
    fontFamily: "Roobert-Medium",
    fontSize: 12,
    paddingHorizontal: 24,
    textAlign: "center",
  },
  pin: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 2,
  },
  tag: {
    position: "absolute",
    bottom: 0,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  tagText: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 11,
  },
});
