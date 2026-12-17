import type { ImageSourcePropType } from "react-native";

/**
 * Maps a cause tag group's display label (see CAUSE_TAG_GROUP_LABELS in
 * causeTagGroups.ts) to a local image asset — used by the 5-category pill
 * row in feed.tsx. Keys must match those labels exactly; a group without an
 * entry falls back to a generic Tag icon.
 */
export const CAUSE_TAG_IMAGES: Record<string, ImageSourcePropType> = {
  "Ownership": require("@/assets/images/1.png"),
  "Offerings": require("@/assets/images/2.png"),
  "Causes": require("@/assets/images/5.png"),
  "Practices": require("@/assets/images/3.png"),
  "Community": require("@/assets/images/4.png"),
 
};
