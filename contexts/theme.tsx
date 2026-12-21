import { dark as darkTokens, type Theme } from "@/constants/colors";
import React, { createContext, useContext } from "react";

// ─── Context ──────────────────────────────────────────────────────────────────
// Plugged is dark only: there is no light/dark switch. The light tokens stay in
// constants/colors.ts in case a light theme comes back.
interface ThemeContextValue {
  isDark: true;
  tokens: Theme;
}

const VALUE: ThemeContextValue = { isDark: true, tokens: darkTokens };
const ThemeContext = createContext<ThemeContextValue>(VALUE);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return <ThemeContext.Provider value={VALUE}>{children}</ThemeContext.Provider>;
}

/** The theme itself; Plugged is always dark. */
export function useTheme() {
  return useContext(ThemeContext);
}

// ─── useColors — returns spec tokens + utility values ─────────────────────────
export function useColors() {
  const { tokens, isDark } = useContext(ThemeContext);
  return {
    bg:          tokens.bg,
    bg2:         tokens.bg2,
    bg3:         tokens.bg3,
    border:      tokens.border,
    border2:     tokens.border2,
    txt:         tokens.txt,
    txt2:        tokens.txt2,
    txt3:        tokens.txt3,
    txt4:        tokens.txt4,
    iconMuted:   tokens.iconMuted,
    accent:      tokens.accent,
    accentInv:   tokens.accentInv,
    card:        tokens.card,
    card2:       tokens.card2,
    input:       tokens.input,
    inputBorder: tokens.inputBorder,
    pill:        tokens.pill,
    pillBorder:  tokens.pillBorder,
    blue:        tokens.accent,
    danger:      tokens.danger,
    checkin:     tokens.checkin,
    gold:        tokens.gold,
    onCheckin:   tokens.onCheckin,
    success:     tokens.success,
    shadow:      tokens.shadow,
    dark:        isDark,
    statusBar:   (isDark ? "light-content" : "dark-content") as "light-content" | "dark-content",
    mapType:     "mutedStandard" as const,
    // Elevation presets — soft shadow instead of a hard border, cross-platform.
    // Spread onto a View's style: style={[{ ...styles }, C.elevation1]}
    elevation1: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0.35 : 0.08,
      shadowRadius: 8,
      elevation: 3,
    } as const,
    elevation2: {
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: isDark ? 0.45 : 0.12,
      shadowRadius: 24,
      elevation: 8,
    } as const,
    // Legacy aliases
    label:       tokens.txt,
    sub:         tokens.txt2,
    muted:       tokens.txt3,
    fill:        tokens.pill,
    fillFocus:   tokens.bg3,
    surface:     tokens.bg2,
    separator:   tokens.border,
    brand:       tokens.accent,
    primary:     tokens.txt,
    secondary:   tokens.txt2,
    tertiary:    tokens.txt3,
  };
}
