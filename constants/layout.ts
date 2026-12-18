import { StyleSheet } from 'react-native';

// Soft, generous radii: big rounded cards, pill buttons and chips,
// square-ish avatars. Cards are filled, not outlined or shadowed.
export const layout = {
  screenPadding: 24,
  cardPadding:   18,
  cardRadius:    22,
  cardRadiusLg:  30,
  pillRadius:    20,
  inputHeight:   50,
  inputRadius:   18,
  btnHeight:     52,
  btnRadius:     26,
  tabBarHeight:  78,
  // Scroll padding (plus the bottom inset) that clears the tabs and floating button.
  tabClearance:  140,
  // The spots panel on the Explore map, which the floating button sits above.
  mapPanelHeight: 198,
  dynamicIsland: { width: 108, height: 30, borderRadius: 16 },
  avatarSm:      36,
  avatarMd:      44,
  avatarLg:      72,
  badgeSize:     34,
  borderWidth:   StyleSheet.hairlineWidth,
  // Shape language: squircle avatars, pill buttons and chips, big soft cards.
  chipRadius:    18,
  photoRadius:   24,
  gap: {
    xs:  4,
    sm:  8,
    md:  12,
    lg:  20,
    xl:  28,
    xxl: 40,
  },
}

/** Corner radius for a square-ish ("squircle") avatar or tile of this size. */
export function squircle(size: number): number {
  return Math.round(size * 0.32);
}

/** Height of the bottom tabs, including the safe area, without the floating button. */
export function tabDockHeight(bottomInset: number): number {
  return 52 + tabDockPadding(bottomInset);
}

export function tabDockPadding(bottomInset: number): number {
  return Math.max(bottomInset - 14, 6);
}
