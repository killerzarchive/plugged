import { HouseIcon, TabIconProps } from "@/components/ui/TabIcons";
import { Avatar } from "@/components/ui/Avatar";
import { tabDockPadding } from "@/constants/layout";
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

  // The Explore map has its own panel where the button would float.
  const params = state.routes[state.index].params as { view?: string } | undefined;
  const onMap = params?.view === "map";

  return (
    <View style={styles.container} pointerEvents="box-none">
      {!onMap && (
        <>
          <LinearGradient colors={[`${C.bg}00`, C.bg]} style={styles.fade} pointerEvents="none" />

          <View style={styles.floating} pointerEvents="box-none">
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.push("/checkin");
              }}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel="Check in"
              style={[styles.addBtn, { backgroundColor: C.accent }]}
            >
              <Plus size={22} color={C.accentInv} strokeWidth={2.6} />
              <Text style={[styles.addText, { color: C.accentInv }]}>check in</Text>
            </TouchableOpacity>
          </View>
        </>
      )}

      <View style={[styles.dock, { backgroundColor: C.bg, paddingBottom: tabDockPadding(insets.bottom) }]}>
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
                <View style={[styles.avatarRing, { borderColor: active ? C.txt : "transparent" }]}>
                  <Avatar uri={avatarUri} name={avatarName} size={27} />
                </View>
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
  fade: { position: "absolute", left: 0, right: 0, top: -34, height: 102 },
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
  avatarRing: { padding: 2, borderWidth: 2, borderRadius: 13 },
});
