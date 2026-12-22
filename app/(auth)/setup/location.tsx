import { useColors } from "@/contexts/theme";
import { getCityState } from "@/lib/address";
import { useMutation } from "@apollo/client/react";
import * as ExpoLocation from "expo-location";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { MapPin, Navigation } from "lucide-react-native";
import React from "react";
import { ActivityIndicator, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { UPDATE_LOCATION } from "../../apollo/mutations/location";

interface LocationCoords {
  latitude: number;
  longitude: number;
  altitude: number | null;
  accuracy: number | null;
  altitudeAccuracy: number | null;
  heading: number | null;
  speed: number | null;
}

interface LocationData {
  id: string;
  latitude: number;
  longitude: number;
  address?: string;
}

interface LocationScreenProps {
  onComplete?: () => void;
}

export default function LocationScreen({ onComplete }: LocationScreenProps) {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const [location, setLocation] = React.useState<LocationCoords | null>(null);
  const [address, setAddress] = React.useState<string>("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string>("");

  const [updateLocation, { loading: updating }] = useMutation<
    { updateLocation: LocationData },
    { latitude: number; longitude: number; address?: string }
  >(UPDATE_LOCATION);

  const requestLocation = React.useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setError("Location permission was denied. You can update this in settings.");
        return;
      }

      const loc = await ExpoLocation.getCurrentPositionAsync({
        accuracy: ExpoLocation.Accuracy.Balanced,
      });
      setLocation(loc.coords);

      const geocode = await ExpoLocation.reverseGeocodeAsync({
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
      });

      if (geocode.length > 0) {
        const place = geocode[0];
        // Build a friendly address: "City, State" or full if available
        const parts = [
          place.streetNumber,
          place.street,
          place.city,
          place.region,
          place.postalCode,
        ].filter(Boolean);
        setAddress(parts.join(", "));
      }
    } catch (e) {
      setError("Couldn't get your location. Please try again.");
      console.warn("Location error:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  const saveLocation = React.useCallback(async () => {
    if (!location) return;
    try {
      await updateLocation({
        variables: {
          latitude: location.latitude,
          longitude: location.longitude,
          address: address || undefined,
        },
      });
      await SecureStore.setItemAsync("onboardingComplete", "true");
      try {
        router.replace("/(tabs)/feed");
      } catch {
        onComplete?.();
      }
    } catch (e) {
      setError("Couldn't save your location. Please try again.");
      console.warn("Save location error:", e);
    }
  }, [location, address, updateLocation, onComplete]);

  const cityLabel = getCityState(address);

  const finish = async () => {
    await SecureStore.setItemAsync("onboardingComplete", "true");
    router.replace("/(tabs)/feed");
  };

  return (
    <View style={[styles.root, { backgroundColor: C.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16 }]}>
      <StatusBar barStyle={C.statusBar} />

      <View style={styles.steps} accessibilityLabel="Step 2 of 2">
        <View style={[styles.step, { backgroundColor: C.checkin }]} />
        <View style={[styles.step, { backgroundColor: C.checkin }]} />
      </View>
      <Text style={[styles.stepLabel, { color: C.txt2 }]}>Step 2 of 2</Text>

      <Text style={[styles.heading, { color: C.txt }]}>
        Where are you <Text style={{ color: C.checkin }}>based?</Text>
      </Text>
      <Text style={[styles.sub, { color: C.txt2 }]}>
        We&apos;ll show you places near you and your city&apos;s weekly board.
      </Text>

      <View style={styles.middle}>
        {location ? (
          <View style={[styles.card, { borderColor: C.border }]}>
            <View style={[styles.pinCircle, { backgroundColor: C.checkin }]}>
              <MapPin size={22} color={C.onCheckin} strokeWidth={2.4} />
            </View>
            <View style={styles.cardCopy}>
              <Text style={[styles.cardLabel, { color: C.txt2 }]}>You&apos;re in</Text>
              <Text style={[styles.city, { color: C.txt }]} numberOfLines={1}>{cityLabel ?? "Your current spot"}</Text>
              {address ? (
                <Text style={[styles.address, { color: C.txt2 }]} numberOfLines={2}>{address}</Text>
              ) : null}
            </View>
          </View>
        ) : (
          <View style={styles.rings} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={[styles.ring, styles.ringOuter, { borderColor: C.border2 }]} />
            <View style={[styles.ring, styles.ringMid, { borderColor: C.checkin }]} />
            <View style={[styles.pinBig, { backgroundColor: C.checkin }]}>
              {loading ? <ActivityIndicator color={C.onCheckin} /> : <MapPin size={34} color={C.onCheckin} strokeWidth={2.2} />}
            </View>
          </View>
        )}

        {error ? (
          <View style={[styles.errorBox, { borderColor: C.danger }]}>
            <Text style={[styles.errorText, { color: C.danger }]}>{error}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.actions}>
        {!location ? (
          <TouchableOpacity
            onPress={requestLocation}
            disabled={loading}
            activeOpacity={0.82}
            accessibilityRole="button"
            style={[styles.primaryBtn, { backgroundColor: C.checkin }, loading && styles.dim]}
          >
            {loading ? (
              <ActivityIndicator color={C.onCheckin} />
            ) : (
              <View style={styles.btnRow}>
                <Navigation size={17} color={C.onCheckin} strokeWidth={2.4} />
                <Text style={[styles.primaryText, { color: C.onCheckin }]}>Use my location</Text>
              </View>
            )}
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity
              onPress={saveLocation}
              disabled={updating}
              activeOpacity={0.82}
              accessibilityRole="button"
              style={[styles.primaryBtn, { backgroundColor: C.checkin }, updating && styles.dim]}
            >
              {updating ? (
                <ActivityIndicator color={C.onCheckin} />
              ) : (
                <Text style={[styles.primaryText, { color: C.onCheckin }]}>Confirm and start</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={requestLocation}
              disabled={loading}
              activeOpacity={0.82}
              accessibilityRole="button"
              style={[styles.secondaryBtn, { borderColor: C.checkin }]}
            >
              <Text style={[styles.secondaryText, { color: C.checkin }]}>{loading ? "Finding you…" : "Try again"}</Text>
            </TouchableOpacity>
          </>
        )}
        <TouchableOpacity onPress={finish} activeOpacity={0.82} accessibilityRole="button" style={styles.skipBtn}>
          <Text style={[styles.skipText, { color: C.txt2 }]}>Skip for now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const PIN = 92;

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 14 },
  steps: { flexDirection: "row", gap: 6, marginHorizontal: 4 },
  step: { flex: 1, height: 4, borderRadius: 2 },
  stepLabel: { fontFamily: "Roobert-SemiBold", fontSize: 13, marginTop: 10, marginHorizontal: 4 },
  heading: { fontFamily: "Roobert-Bold", fontSize: 32, letterSpacing: -1.2, marginTop: 20, marginHorizontal: 4 },
  sub: { fontFamily: "Roobert-Medium", fontSize: 15, lineHeight: 21, marginTop: 6, marginHorizontal: 4 },
  middle: { flex: 1, justifyContent: "center", gap: 16 },
  rings: { alignSelf: "center", width: PIN * 2.6, height: PIN * 2.6, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute", borderStyle: "dashed", borderWidth: StyleSheet.hairlineWidth * 3 },
  ringOuter: { width: PIN * 2.6, height: PIN * 2.6, borderRadius: PIN * 1.3 },
  ringMid: { width: PIN * 1.75, height: PIN * 1.75, borderRadius: PIN * 0.875 },
  pinBig: { width: PIN, height: PIN, borderRadius: PIN / 2, alignItems: "center", justifyContent: "center" },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  pinCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  cardCopy: { flex: 1, gap: 2 },
  cardLabel: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  city: { fontFamily: "Roobert-Bold", fontSize: 22, letterSpacing: -0.6 },
  address: { fontFamily: "Roobert-Medium", fontSize: 13, lineHeight: 18 },
  errorBox: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 14, paddingVertical: 11 },
  errorText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  actions: { gap: 10 },
  primaryBtn: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  btnRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  primaryText: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  secondaryBtn: {
    height: 50,
    borderRadius: 25,
    borderWidth: StyleSheet.hairlineWidth * 3,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryText: { fontFamily: "Roobert-Bold", fontSize: 15 },
  dim: { opacity: 0.4 },
  skipBtn: { height: 44, alignItems: "center", justifyContent: "center" },
  skipText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
});
