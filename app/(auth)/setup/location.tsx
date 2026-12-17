import { layout } from "@/constants/layout";
import { type } from "@/constants/typography";
import { useColors } from "@/contexts/theme";
import { useMutation } from "@apollo/client/react";
import * as ExpoLocation from "expo-location";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import React from "react";
import {
  ActivityIndicator,
  SafeAreaView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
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

  // Derive a friendly city/state label
  const cityLabel = React.useMemo(() => {
    if (!address) return null;
    const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 3) return `${parts[parts.length - 3]}, ${parts[parts.length - 2]}`;
    if (parts.length === 2) return `${parts[0]}, ${parts[1]}`;
    return parts[0] ?? null;
  }, [address]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />
      <View style={{ flex: 1, paddingHorizontal: layout.screenPadding, justifyContent: "space-between", paddingVertical: 24 }}>

        {/* Progress indicator */}
        <View style={{ flexDirection: "row", gap: 6 }}>
          <View style={{ height: 4, flex: 1, backgroundColor: C.accent, borderRadius: 2 }} />
          <View style={{ height: 4, flex: 1, backgroundColor: C.accent, borderRadius: 2 }} />
        </View>

        {/* Content */}
        <View>
          <Text style={{ ...type.h1, color: C.txt, marginTop: 24, marginBottom: 8 }}>
            Where are you based?
          </Text>
          <Text style={{ ...type.body, color: C.txt2, marginBottom: 32 }}>
            We'll show you what's happening near you and help your friends find you.
          </Text>

          {/* Error */}
          {error ? (
            <View style={{ backgroundColor: C.bg3, borderRadius: layout.cardRadius, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 20 }}>
              <Text style={{ color: C.danger, fontSize: 13, fontFamily: "Roobert-Medium" }}>
                {error}
              </Text>
            </View>
          ) : null}

          {/* Location result card */}
          {location && (
            <View style={[{ backgroundColor: C.card, borderRadius: layout.cardRadiusLg, padding: 20, marginBottom: 20 }, C.elevation1]}>
              <Text style={{ ...type.label, color: C.txt3, marginBottom: 6, textTransform: "uppercase" }}>
                Your location
              </Text>
              {cityLabel ? (
                <Text style={{ color: C.txt, fontSize: 20, fontFamily: "Roobert-SemiBold" }}>
                  {cityLabel}
                </Text>
              ) : null}
              {address ? (
                <Text style={{ color: C.txt2, fontSize: 13, marginTop: 4, fontFamily: "Roobert-Regular" }}>
                  {address}
                </Text>
              ) : null}
            </View>
          )}
        </View>

        {/* Actions */}
        <View style={{ gap: 12 }}>
          {!location ? (
            <TouchableOpacity
              onPress={requestLocation}
              disabled={loading}
              activeOpacity={0.85}
              style={[
                { width: "100%", backgroundColor: C.accent, paddingVertical: 16, borderRadius: layout.btnRadius, alignItems: "center", opacity: loading ? 0.4 : 1 },
                C.elevation1,
              ]}
            >
              {loading ? (
                <ActivityIndicator color={C.accentInv} size="small" />
              ) : (
                <Text style={{ color: C.accentInv, fontSize: 15, fontFamily: "Roobert-SemiBold" }}>
                  Use my location
                </Text>
              )}
            </TouchableOpacity>
          ) : (
            <>
              <TouchableOpacity
                onPress={saveLocation}
                disabled={updating}
                activeOpacity={0.85}
                style={[
                  { width: "100%", backgroundColor: C.accent, paddingVertical: 16, borderRadius: layout.btnRadius, alignItems: "center", opacity: updating ? 0.4 : 1 },
                  C.elevation1,
                ]}
              >
                {updating ? (
                  <ActivityIndicator color={C.accentInv} size="small" />
                ) : (
                  <Text style={{ color: C.accentInv, fontSize: 15, fontFamily: "Roobert-SemiBold" }}>
                    Confirm location
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={requestLocation}
                disabled={loading}
                activeOpacity={0.85}
                style={{ width: "100%", backgroundColor: C.card, paddingVertical: 16, borderRadius: layout.btnRadius, alignItems: "center" }}
              >
                <Text style={{ color: C.txt, fontSize: 15, fontFamily: "Roobert-SemiBold" }}>
                  Try again
                </Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity
            onPress={async () => {
              await SecureStore.setItemAsync("onboardingComplete", "true");
              router.replace("/(tabs)/feed");
            }}
            activeOpacity={0.7}
            style={{ alignItems: "center", paddingVertical: 10 }}
          >
            <Text style={{ color: C.txt3, fontSize: 13, fontFamily: "Roobert-Medium" }}>
              Skip for now
            </Text>
          </TouchableOpacity>
        </View>

      </View>
    </SafeAreaView>
  );
}
