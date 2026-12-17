import { useColors } from "@/contexts/theme";
import { useMemo } from "react";

export type Palette = ReturnType<typeof useColors>;

/**
 * Builds a StyleSheet from the current theme, rebuilt only when the theme
 * flips between light and dark.
 *
 * @example
 * const makeStyles = (C: Palette) => StyleSheet.create({ root: { backgroundColor: C.bg } });
 * const styles = useThemedStyles(makeStyles);
 */
export function useThemedStyles<T>(factory: (C: Palette) => T): T {
  const C = useColors();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => factory(C), [C.dark, factory]);
}
