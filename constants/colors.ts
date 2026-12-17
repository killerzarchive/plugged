// Apple system-color-accurate palette, kept monochrome at the core: accent
// is white in dark mode / black in light mode — no blue, no fixed hue as
// the "primary" interactive color. Variety comes from ART_PALETTE
// (constants/artPalette.ts) applied per-item (tags, categories) instead,
// so the UI stays colorful without any single color owning "brand".

export const dark = {
  bg:          '#000000',              // systemBackground
  bg2:         '#1C1C1E',              // secondarySystemBackground
  bg3:         '#2C2C2E',              // tertiarySystemBackground
  border:      'rgba(84,84,88,0.65)',  // separator (non-opaque)
  border2:     'rgba(99,99,102,0.9)',  // opaqueSeparator-ish, slightly stronger
  txt:         '#FFFFFF',              // label
  txt2:        'rgba(235,235,245,0.6)',  // secondaryLabel
  txt3:        'rgba(235,235,245,0.3)',  // tertiaryLabel
  txt4:        'rgba(235,235,245,0.18)', // quaternaryLabel
  iconMuted:   '#3a3a3b',              // systemGray — solid, not alpha-blended
  accent:      '#FFFFFF',              // primary — white on dark
  accentInv:   '#000000',              // content drawn on top of accent
  card:        '#1C1C1E',
  card2:       '#2C2C2E',
  input:       '#1C1C1E',
  inputBorder: 'rgba(120,120,128,0.24)', // tertiarySystemFill-ish
  pill:        'rgba(120,120,128,0.24)', // tertiarySystemFill
  pillBorder:  'rgba(120,120,128,0.32)', // secondarySystemFill-ish
  secondary:   '#FF375F',              // systemPink (dark) — reserved, not used as UI accent
  danger:      '#FF453A',              // systemRed (dark)
  success:     '#32D74B',              // systemGreen (dark)
  shadow:      'rgba(0,0,0,0.55)',
}

export const light = {
  bg:          '#FFFFFF',              // systemBackground
  bg2:         '#F2F2F7',              // secondarySystemBackground
  bg3:         '#FFFFFF',              // tertiarySystemBackground
  border:      'rgba(60,60,67,0.29)',  // separator
  border2:     'rgba(60,60,67,0.36)',
  txt:         '#000000',              // label
  txt2:        'rgba(60,60,67,0.6)',   // secondaryLabel
  txt3:        'rgba(60,60,67,0.3)',   // tertiaryLabel
  txt4:        'rgba(60,60,67,0.18)',  // quaternaryLabel
  iconMuted:   '#8E8E93',              // systemGray — solid, not alpha-blended
  accent:      '#000000',              // secondary — black on light
  accentInv:   '#FFFFFF',              // content drawn on top of accent
  card:        '#FFFFFF',
  card2:       '#F2F2F7',
  input:       '#FFFFFF',
  inputBorder: 'rgba(120,120,128,0.2)', // tertiarySystemFill-ish
  pill:        'rgba(120,120,128,0.2)', // tertiarySystemFill
  pillBorder:  'rgba(120,120,128,0.28)',
  secondary:   '#FF2D55',              // systemPink (light) — reserved, not used as UI accent
  danger:      '#FF3B30',              // systemRed (light)
  success:     '#34C759',              // systemGreen (light)
  shadow:      'rgba(0,0,0,0.12)',
}

export type Theme = typeof dark
