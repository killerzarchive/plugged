import { layout } from "@/constants/layout";
import { ProfileIcon, TabIconProps } from "@/components/ui/TabIcons";
import { useColors } from "@/contexts/theme";
import type {
  BottomTabBarProps,
  BottomTabNavigationOptions,
} from "expo-router/tabs";
import { Camera, Compass, Map, Trophy } from "lucide-react-native";
import React from "react";
import { Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface TabConfig {
  Icon: React.ComponentType<TabIconProps>;
  label: string;
}

const TAB_CONFIG: Record<string, TabConfig> = {
  feed: { Icon: Compass, label: "Discover" },
  explore: { Icon: Map, label: "Map" },
  checkin: { Icon: Camera, label: "Check in" },
  leaderboard: { Icon: Trophy, label: "Board" },
  profile: { Icon: ProfileIcon, label: "Profile" },
};

// Fixed visual order of the bar.
const SLOT_ORDER = ["feed", "explore", "checkin", "leaderboard", "profile"] as const;

type TabOptions = BottomTabNavigationOptions & { href?: string | null };

export interface CustomTabBarProps extends BottomTabBarProps {
  avatarUri?: string;
  avatarName?: string;
}

const DOCK_HEIGHT = 56;

export function CustomTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
  avatarUri,
  avatarName,
}: CustomTabBarProps) {
  const C = useColors();
  const activeKey = state.routes[state.index].key;

  const visibleRoutes = state.routes.filter(
    (route) => (descriptors[route.key].options as TabOptions).href !== null,
  );

  function navigateTo(route: (typeof visibleRoutes)[number]) {
    const isActive = route.key === activeKey;
    const event = emitter.emit({
      type: "tabPress",
      target: route.key,
      canPreventDefault: true,
    });
    if (!isActive && !event.defaultPrevented) navigateToTab(route.key);
  }

  return (
    <View style={styles.container} pointerEvents="box-none">
      {/* Flush to the bottom edge with rounded top corners only — no fill
          behind it, so the rounding actually shows against the screen
          instead of being masked by an opaque square of the same color. */}
      {/* Flat, icon-only bar (Threads / X): hairline top, no labels. */}
      <View
        style={[
          styles.dock,
          { backgroundColor: C.bg, borderTopColor: C.border, paddingBottom: insets.bottom },
        ]}
      >
        <View style={styles.dockRow}>
          {SLOT_ORDER.map((slot) => {
            const route = visibleRoutes.find((r) => r.name === slot);
            const config = TAB_CONFIG[slot];
            if (!route || !config) return null;
            const { Icon, label } = config;
            const isActive = route.key === activeKey;
            const tint = isActive ? C.txt : C.iconMuted;

            return (
              <TouchableOpacity
                key={route.key}
                onPress={() => navigateTo(route)}
                activeOpacity={0.82}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: isActive }}
                style={styles.btn}
              >
                {slot === "checkin" ? (
                  <View style={[styles.checkinBtn, { backgroundColor: isActive ? C.accent : C.card, borderColor: C.border }]}>
                    <Icon size={20} color={isActive ? C.accentInv : C.txt} strokeWidth={2} />
                  </View>
                ) : slot === "profile" ? (
                  <View style={[styles.avatarRing, { borderColor: isActive ? C.txt : "transparent" }]}>
                    {avatarUri ? (
                      <Image source={{ uri: avatarUri }} style={[styles.avatar, { backgroundColor: C.card2 }]} />
                    ) : (
                      <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: C.card2 }]}>
                        <Text style={[styles.avatarFallbackText, { color: C.txt }]}>
                          {avatarName ? avatarName.charAt(0).toUpperCase() : "?"}
                        </Text>
                      </View>
                    )}
                  </View>
                ) : (
                  <Icon size={25} color={tint} strokeWidth={isActive ? 2.4 : 1.8} />
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    bottom: -20,
    left: 0,
    right: 0,
  },
  dock: {
    width: "100%",
    borderTopWidth: layout.borderWidth,
  },
  dockRow: {
    flexDirection: "row",
    alignItems: "center",
    height: DOCK_HEIGHT,
    paddingHorizontal: 8,
  },
  btn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    height: "100%",
  },
  checkinBtn: {
    width: 54,
    height: 40,
    borderRadius: 13,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarRing: {
    padding: 2,
    borderRadius: 11,
    borderWidth: 1.5,
  },
  avatar: {
    width: 24,
    height: 24,
    borderRadius: 8,
    overflow: "hidden",
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackText: {
    fontFamily: "Roobert-Bold",
    fontSize: 11,
  },
});
