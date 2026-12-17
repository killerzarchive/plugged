import { StyleSheet } from 'react-native';

// Gallery-minimalist scale: tighter, less "bubbly" radii and more generous
// spacing than a typical consumer-app default — surfaces read as thin
// hairline-bordered planes rather than shadowed cards. See C.elevation1/2
// in contexts/theme.tsx for the (now sparingly-used) exception cases.
export const layout = {
  screenPadding: 24,
  cardPadding:   18,
  cardRadius:    14,
  cardRadiusLg:  18,
  pillRadius:    14,
  inputHeight:   50,
  inputRadius:   12,
  btnHeight:     52,
  btnRadius:     12,
  tabBarHeight:  78,
  dynamicIsland: { width: 108, height: 30, borderRadius: 16 },
  avatarSm:      36,
  avatarMd:      44,
  avatarLg:      72,
  badgeSize:     34,
  borderWidth:   StyleSheet.hairlineWidth,
  // Shape language (Clubhouse / Threads / BeReal): squircle avatars,
  // rounded-rectangle buttons and chips, big soft photo cards. Reserve true
  // circles for tiny dots and toggles only.
  chipRadius:    10,
  photoRadius:   20,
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
