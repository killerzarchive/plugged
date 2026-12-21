import { ME_QUERY, UNREAD_NOTIFICATION_COUNT } from "@/app/apollo/queries/general";
import { RingAvatar } from "@/components/ui/RingAvatar";
import { useColors } from "@/contexts/theme";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { Bell, List, MailPlus, Map as MapIcon, Settings } from "lucide-react-native";
import React, { useEffect } from "react";
import { Keyboard, Share, StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface TabHeaderProps {
  title: string;
  /** Show the list/map switch. Only Explore has a map. */
  mapToggle?: boolean;
  /** A blue dot after the title (the Home wordmark). */
  dot?: boolean;
  /** A settings gear before the invite envelope (Profile only). */
  settings?: boolean;
  style?: ViewStyle;
}

const HIT = { top: 10, bottom: 10, left: 6, right: 6 };
/** Your avatar here and on the Profile tab. */
export const AVATAR = 25;
/** Its ring here, and on the Profile tab when that tab isn't open. */
export const AVATAR_RING_COLOR = '#222';
const PILL_W = 50;
const PILL_H = 30;
const KNOB = 24;
const KNOB_TRAVEL = PILL_W - KNOB - (PILL_H - KNOB);

/**
 * Big lowercase title on the left. On the right: invite a friend,
 * notifications, a list/map switch (Explore only, `mapToggle`) and your avatar
 * (opens your profile).
 *
 * The switch keeps its state in the route as `view=map`, so the tab bar can tell
 * the map is open. Read it with `useMapView()`.
 *
 * @example <TabHeader title="explore" mapToggle />
 */
/** The header's row of title and buttons, between its top and bottom padding. */
const ROW = 36;

/** The header's full height, for content placed below it (e.g. over a map). */
export function tabHeaderHeight(topInset: number): number {
  return topInset + 8 + ROW + 16;
}

/** True when this tab is showing its map rather than its list. */
export function useMapView(): boolean {
  const { view } = useLocalSearchParams<{ view?: string }>();
  return view === "map";
}

export function TabHeader({ title, mapToggle = false, dot = false, settings = false, style }: TabHeaderProps) {
  const C = useColors();
  const mapOpen = useMapView();
  const insets = useSafeAreaInsets();
  const { data } = useQuery<{ unreadNotificationCount: number }>(UNREAD_NOTIFICATION_COUNT);
  const unread = data?.unreadNotificationCount ?? 0;
  const { data: meData } = useQuery<{ me: { id: string; name?: string | null; pfp?: string | null } | null }>(ME_QUERY);
  const me = meData?.me;

  const knobX = useSharedValue(mapOpen ? KNOB_TRAVEL : 0);
  useEffect(() => {
    knobX.value = withTiming(mapOpen ? KNOB_TRAVEL : 0, { duration: 150 });
  }, [mapOpen, knobX]);
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: knobX.value }] }));

  const invite = async () => {
    Haptics.selectionAsync();
    try {
      await Share.share({
        message: "I'm finding local businesses that share my values on Plugged. Come check in with me.",
      });
    } catch {
      // Closing the share sheet is not an error worth showing.
    }
  };

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8, height: tabHeaderHeight(insets.top) }, style]}>
      <View style={styles.titleRow}>
        <Text style={[styles.title, { color: C.txt }]} numberOfLines={1}>{title}</Text>
        {dot && <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />}
      </View>
      <View style={styles.actions}>
        {settings && (
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              router.push("/settings");
            }}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={HIT}
          >
            <Settings size={25} color={C.txt} strokeWidth={2.2} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={invite}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Invite a friend"
          hitSlop={HIT}
        >
          <MailPlus size={26} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/notifications")}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
          hitSlop={HIT}
        >
          <Bell size={25} color={C.txt} strokeWidth={2.2} />
          {unread > 0 && (
            <View style={[styles.badge, { backgroundColor: C.checkin, borderColor: C.bg }]}>
              <Text style={[styles.badgeText, { color: C.onCheckin }]}>{unread > 9 ? "9+" : unread}</Text>
            </View>
          )}
        </TouchableOpacity>

        {mapToggle && (
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              Keyboard.dismiss();
              router.setParams({ view: mapOpen ? undefined : "map" });
            }}
            activeOpacity={0.82}
            accessibilityRole="switch"
            accessibilityLabel="Map view"
            accessibilityState={{ checked: mapOpen }}
            hitSlop={HIT}
            style={[styles.pill, { backgroundColor: C.card2 }]}
          >
            <Animated.View style={[styles.knob, { backgroundColor: C.bg }, knobStyle]}>
              {mapOpen
                ? <MapIcon size={14} color={C.txt} strokeWidth={2.2} />
                : <List size={15} color={C.txt} strokeWidth={2.4} />}
            </Animated.View>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => router.push("/profile")}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Your profile"
          hitSlop={HIT}
        >
          <RingAvatar uri={me?.pfp} name={me?.name ?? undefined} size={AVATAR} ringColor={AVATAR_RING_COLOR} />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  titleRow: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 1 },
  titleDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  title: { flexShrink: 1, fontFamily: "Roobert-Heavy", fontSize: 25, letterSpacing: -1.4 },
  actions: { flexDirection: "row", alignItems: "center", gap: 18, marginLeft: 12 },
  badge: {
    position: "absolute",
    top: -6,
    right: -7,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontFamily: "Roobert-Bold", fontSize: 10 },
  pill: {
    width: PILL_W,
    height: PILL_H,
    borderRadius: PILL_H / 2,
    padding: (PILL_H - KNOB) / 2,
    justifyContent: "center",
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    alignItems: "center",
    justifyContent: "center",
  },
});
