// Warm neutrals: white (or black) backgrounds with soft cream (or charcoal)
// cards. The accent stays black in light mode and white in dark mode. Red is
// the only hue, for errors and destructive actions.

export const dark = {
  bg:          '#000000',              // systemBackground
  bg2:         '#1B1A17',
  bg3:         '#2A2824',
  border:      'rgba(245,240,228,0.16)',
  border2:     'rgba(245,240,228,0.26)',
  txt:         '#FFFFFF',              // label
  txt2:        'rgba(245,240,228,0.68)',
  txt3:        'rgba(245,240,228,0.50)',
  txt4:        'rgba(235,235,245,0.18)', // quaternaryLabel
  iconMuted:   '#7D786E',
  accent:      '#FFFFFF',              // primary — white on dark
  accentInv:   '#000000',              // content drawn on top of accent
  card:        '#1B1A17',
  card2:       '#2E2B26',
  input:       '#1B1A17',
  inputBorder: 'rgba(120,120,128,0.24)', // tertiarySystemFill-ish
  pill:        'rgba(120,120,128,0.24)', // tertiarySystemFill
  pillBorder:  'rgba(120,120,128,0.32)', // secondarySystemFill-ish
  secondary:   '#FF375F',              // systemPink (dark) — reserved, not used as UI accent
  danger:      '#FF453A',              // systemRed (dark)
  checkin:     '#1877F2',              // check-in button
  gold:        '#F5C542',              // the crown on the Board's first place
  onCheckin:   '#FFFFFF',
  success:     '#32D74B',              // systemGreen (dark)
  shadow:      'rgba(0,0,0,0.55)',
}

export const light = {
  bg:          '#FFFFFF',              // systemBackground
  bg2:         '#FAF7EC',
  bg3:         '#F1EBDA',
  border:      'rgba(60,50,25,0.14)',
  border2:     'rgba(60,50,25,0.24)',
  txt:         '#000000',              // label
  txt2:        'rgba(45,40,30,0.72)',
  txt3:        'rgba(45,40,30,0.58)',
  txt4:        'rgba(60,60,67,0.18)',  // quaternaryLabel
  iconMuted:   '#8C877C',
  accent:      '#000000',              // secondary — black on light
  accentInv:   '#FFFFFF',              // content drawn on top of accent
  card:        '#FAF7EC',
  card2:       '#EFE8D6',
  input:       '#FAF7EC',
  inputBorder: 'rgba(120,120,128,0.2)', // tertiarySystemFill-ish
  pill:        'rgba(120,120,128,0.2)', // tertiarySystemFill
  pillBorder:  'rgba(120,120,128,0.28)',
  secondary:   '#FF2D55',              // systemPink (light) — reserved, not used as UI accent
  danger:      '#FF3B30',              // systemRed (light)
  checkin:     '#1877F2',              // check-in button
  gold:        '#F5C542',              // the crown on the Board's first place
  onCheckin:   '#FFFFFF',
  success:     '#34C759',              // systemGreen (light)
  shadow:      'rgba(0,0,0,0.12)',
}

export type Theme = typeof dark
