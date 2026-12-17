// Shared across every screen that needs a business's coordinates when only
// a free-text address is on hand (many businesses are created with
// latitude/longitude left at 0 and just a typed address) — avoids
// re-geocoding the same business on every screen that visits it. iOS's
// CLGeocoder rate-limits to roughly 50 requests/min, so reuse matters.
export const geocodeCache = new Map<string, { lat: number; lng: number }>();
