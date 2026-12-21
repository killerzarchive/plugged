// Light pastel tones only — never the dark or fully-saturated version of a
// color (e.g. light red, not dark red or regular red) so black initials
// text always reads clearly on top.
const AVATAR_COLORS = [
  "#FFD6D6", // light red
  "#D6E9FF", // light blue
  "#D9F5DD", // light green
  "#FFF3C4", // light yellow
  "#E6D9FF", // light purple
  "#FFE1C2", // light orange
  "#FFD6EC", // light pink
  "#CFF6F0", // light teal
];

/** Deterministic light-pastel background for a given name/id — same seed always picks the same color. */
export function getAvatarColor(seed?: string | null): string {
  const s = seed && seed.length > 0 ? seed : "?";
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash * 31 + s.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}
