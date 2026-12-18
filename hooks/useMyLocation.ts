import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";

export interface MyLocation {
  coords: { lat: number; lng: number } | null;
  city: string | null;
  refresh: () => Promise<void>;
}

/** The user's rough position and city, or nulls when location is off. */
export function useMyLocation(): MyLocation {
  const [coords, setCoords] = useState<MyLocation["coords"]>(null);
  const [city, setCity] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return;
      const { coords: c } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: c.latitude, lng: c.longitude });
      const [r] = await Location.reverseGeocodeAsync({ latitude: c.latitude, longitude: c.longitude });
      setCity(r?.city ?? r?.subregion ?? null);
    } catch {
      // Location is optional here: lists just fall back to unsorted.
    }
  }, []);

  useEffect(() => {
    (async () => {
      await refresh();
    })();
  }, [refresh]);

  return { coords, city, refresh };
}
