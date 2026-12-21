import { HouseIcon, TabIconProps } from "@/components/ui/TabIcons";
import { RingAvatar } from "@/components/ui/RingAvatar";
import { AVATAR, AVATAR_RING_COLOR } from "@/components/ui/TabHeader";
import { layout, tabDockPadding } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import type { BottomTabBarProps } from "expo-router/tabs";
import { Plus, Search, Trophy } from "lucide-react-native";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

interface TabConfig {
  name: string;
  label: string;
  /** Omitted for Profile, which shows the user's avatar. */
  Icon?: React.ComponentType<TabIconProps>;
}

const TABS: TabConfig[] = [
  { name: "feed", label: "Home", Icon: HouseIcon },
  { name: "explore", label: "Explore", Icon: Search },
  { name: "leaderboard", label: "Board", Icon: Trophy },
  { name: "profile", label: "Profile" },
];

export interface CustomTabBarProps extends BottomTabBarProps {
  avatarUri?: string;
  avatarName?: string;
}

/**
 * Four icon tabs with the "check in" button floating above them. Content fades
 * out behind the button. Screens leave room with `layout.tabClearance`.
 */
export function CustomTabBar({ state, emitter, navigateToTab, insets, avatarUri, avatarName }: CustomTabBarProps) {
  const C = useColors();
  const activeKey = state.routes[state.index].key;

  // Any tab can show a map; on Explore's the button floats above the panel of spots.
  const current = state.routes[state.index];
  const onMap = (current.params as { view?: string } | undefined)?.view === "map";
  const abovePanel = onMap && current.name === "explore";

  return (
    <View style={styles.container} pointerEvents="box-none">
      {/* Off the map the whole bar is a fade: content shows faintly behind the tabs and turns black at the bottom. */}
      {!onMap && (
        <LinearGradient
          colors={[`${C.bg}00`, `${C.bg}CC`, C.bg]}
          locations={[0, 0.5, 1]}
          style={styles.fade}
          pointerEvents="none"
        />
      )}

      <View
        style={[styles.floating, abovePanel && { paddingBottom: layout.mapPanelHeight + 12 }]}
        pointerEvents="box-none"
      >
        <TouchableOpacity
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            router.push("/checkin");
          }}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Check in"
          style={[styles.addBtn, { backgroundColor: C.checkin }]}
        >
          <Plus size={22} color={C.onCheckin} strokeWidth={2.6} />
          <Text style={[styles.addText, { color: C.onCheckin }]}>check in</Text>
        </TouchableOpacity>
      </View>

      <View style={[styles.dock, { backgroundColor: onMap ? C.bg : "transparent", paddingBottom: tabDockPadding(insets.bottom) }]}>
        {TABS.map(({ name, label, Icon }) => {
          const route = state.routes.find((r) => r.name === name);
          if (!route) return null;
          const active = route.key === activeKey;

          return (
            <TouchableOpacity
              key={route.key}
              onPress={() => {
                const event = emitter.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
                if (!active && !event.defaultPrevented) navigateToTab(route.key);
              }}
              activeOpacity={0.82}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: active }}
              style={styles.tab}
            >
              {Icon ? (
                <Icon size={27} color={active ? C.txt : C.iconMuted} strokeWidth={active ? 2.7 : 2.1} />
              ) : (
                <RingAvatar
                  uri={avatarUri}
                  name={avatarName}
                  size={AVATAR}
                  ringColor={active ? C.txt : AVATAR_RING_COLOR}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: "absolute", left: 0, right: 0, bottom: 0 },
  fade: { position: "absolute", left: 0, right: 0, top: -34, bottom: 0 },
  floating: { alignItems: "center", paddingBottom: 8 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 50,
    paddingLeft: 20,
    paddingRight: 25,
    borderRadius: 28,
  },
  addText: { fontFamily: "Roobert-Bold", fontSize: 15, letterSpacing: -0.4 },
  dock: { flexDirection: "row", paddingHorizontal: 12 },
  tab: { flex: 1, height: 52, alignItems: "center", justifyContent: "center" },
});
