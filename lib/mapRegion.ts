import type { Region } from "react-native-maps";

/** A pin's position and its distance from the viewer, if known. */
interface Spot {
  lat: number;
  lng: number;
  meters: number | null;
}

const FIT_COUNT = 10;
const NEARBY_M = 50_000;
const MIN_SPAN = 0.02;

/** Frames the nearest spots (sorted nearest first), plus the user when they're reasonably close. */
export function regionFor(spots: Spot[], me: { lat: number; lng: number } | null): Region | null {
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

