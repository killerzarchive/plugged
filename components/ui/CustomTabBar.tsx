import { layout } from "@/constants/layout";
import { ProfileIcon, TabIconProps } from "@/components/ui/TabIcons";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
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
      <View
        style={[
          styles.dock,
          {
            backgroundColor: C.bg,
            paddingBottom: insets.bottom,
            borderTopLeftRadius: layout.cardRadiusLg,
            borderTopRightRadius: layout.cardRadiusLg,
          },
        ]}
      >
        <View style={styles.dockRow}>
          {SLOT_ORDER.map((slot) => {
            const route = visibleRoutes.find((r) => r.name === slot);
            const config = TAB_CONFIG[slot];
            if (!route || !config) return null;
            const { Icon, label } = config;
            const isActive = route.key === activeKey;

            return (
              <TouchableOpacity
                key={route.key}
                onPress={() => navigateTo(route)}
                activeOpacity={0.82}
                style={styles.btn}
              >
                {slot === "checkin" ? (
                  <View style={[styles.checkinBtn, { backgroundColor: C.accent, borderColor: C.bg }]}>
                    <Icon size={20} color={C.accentInv} strokeWidth={2} />
                  </View>
                ) : slot === "profile" ? (
                  avatarUri ? (
                    <Image source={{ uri: avatarUri }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: getAvatarColor(avatarName) }]}>
                      <Text style={styles.avatarFallbackText}>
                        {avatarName ? avatarName.charAt(0).toUpperCase() : "?"}
                      </Text>
                    </View>
                  )
                ) : (
                  <Icon size={20} color={isActive ? C.txt : C.iconMuted} strokeWidth={1.8} />
                )}
                <Text
                  style={[styles.label, { color: isActive ? C.txt : C.iconMuted }]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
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
  },
  dockRow: {
    flexDirection: "row",
    alignItems: "center",
    height: DOCK_HEIGHT,
    paddingHorizontal: 6,
  },
  btn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    height: "100%",
  },
  checkinBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -18,
  },
  avatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
    overflow: "hidden",
  },
  avatarFallback: {
    alignItems: "center",
    justifyContent: "center",
  },
  avatarFallbackText: {
    color: "#000000",
    fontFamily: "Roobert-Bold",
    fontSize: 10,
  },
  label: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 9,
    letterSpacing: 0.02,
  },
});
