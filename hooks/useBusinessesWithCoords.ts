import { geocodeCache } from "@/lib/geocodeCache";
import * as Location from "expo-location";
import { useEffect, useMemo, useState } from "react";

function hasStoredCoords(b: BusinessLike): boolean {
  const lat = b.location?.latitude;
  const lng = b.location?.longitude;
  return lat != null && lng != null && !(lat === 0 && lng === 0);
}

interface BusinessLike {
  id: string;
  location?: { latitude?: number | null; longitude?: number | null; address?: string | null } | null;
}

export interface WithCoords<T> {
  business: T;
  lat: number;
  lng: number;
}

/**
 * Resolves a lat/lng for each business — using stored coordinates when
 * they're real, otherwise geocoding the stored address (batched, since
 * CLGeocoder rate-limits to ~50/min) and caching the result in
 * `geocodeCache` so repeat visits across screens don't re-geocode.
 */
export function useBusinessesWithCoords<T extends BusinessLike>(businesses: T[]): WithCoords<T>[] {
  const [geocodeTick, setGeocodeTick] = useState(0);

  useEffect(() => {
    const needsGeocode = businesses.filter(
      (h) => !hasStoredCoords(h) && !!h.location?.address && !geocodeCache.has(h.id),
    );
    if (!needsGeocode.length) return;

    let cancelled = false;
    (async () => {
      let didUpdate = false;
      for (let i = 0; i < needsGeocode.length; i += 5) {
        await Promise.all(
          needsGeocode.slice(i, i + 5).map(async (h) => {
            try {
              const results = await Location.geocodeAsync(h.location!.address!);
              if (results?.[0]) {
                geocodeCache.set(h.id, { lat: results[0].latitude, lng: results[0].longitude });
                didUpdate = true;
              }
            } catch {}
          }),
        );
      }
      if (didUpdate && !cancelled) setGeocodeTick((t) => t + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [businesses]);

  return useMemo(
    () =>
      businesses
        .map((h) => {
          const geo = geocodeCache.get(h.id);
          // Stored coordinates win: the server checks distance against them.
          const stored = hasStoredCoords(h);
          const lat = stored ? h.location!.latitude : geo?.lat;
          const lng = stored ? h.location!.longitude : geo?.lng;
          if (lat == null || lng == null) return null;
          return { business: h, lat, lng };
        })
        .filter((x): x is WithCoords<T> => x !== null),
    // geocodeTick isn't read inside: it changes when the shared geocode cache
    // fills in, which is what should rebuild this list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [businesses, geocodeTick],
  );
}
