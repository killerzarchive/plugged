import { dark as darkTokens, light as lightTokens, type Theme } from "@/constants/colors";
import * as SecureStore from "expo-secure-store";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useColorScheme } from "react-native";

// ─── Context ──────────────────────────────────────────────────────────────────
export type ThemeMode = "auto" | "light" | "dark";

const STORAGE_KEY = "theme_mode";

interface ThemeContextValue {
  isDark: boolean;
  mode: ThemeMode;
  tokens: Theme;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  isDark: true,
  mode: "auto",
  tokens: darkTokens,
  setMode: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // "auto" (the default) follows the device's system appearance; a manual
  // toggle pins it to light/dark and remembers that choice across launches.
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("auto");

  useEffect(() => {
    (async () => {
      try {
        const stored = await SecureStore.getItemAsync(STORAGE_KEY);
        if (stored === "light" || stored === "dark" || stored === "auto") {
          setModeState(stored);
        }
      } catch {}
    })();
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    SecureStore.setItemAsync(STORAGE_KEY, next).catch(() => {});
  }, []);

  const isDark = mode === "auto" ? systemScheme !== "light" : mode === "dark";

  const toggleTheme = useCallback(() => {
    setMode(isDark ? "light" : "dark");
  }, [isDark, setMode]);

  const tokens = isDark ? darkTokens : lightTokens;

  const value = useMemo(
    () => ({ isDark, mode, tokens, setMode, toggleTheme }),
    [isDark, mode, tokens, setMode, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Access theme mode + the raw switching controls (for a settings toggle etc). */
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
