import { UNREAD_NOTIFICATION_COUNT } from "@/app/apollo/queries/general";
import { useColors } from "@/contexts/theme";
import { useQuery } from "@apollo/client/react";
import { router } from "expo-router";
import { Bell } from "lucide-react-native";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface TabHeaderProps {
  title: string;
  style?: ViewStyle;
}

/**
 * Big lowercase title on the left, notifications on the right.
 *
 * @example <TabHeader title="explore" />
 */
export function TabHeader({ title, style }: TabHeaderProps) {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { data } = useQuery<{ unreadNotificationCount: number }>(UNREAD_NOTIFICATION_COUNT);
  const unread = data?.unreadNotificationCount ?? 0;

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 8 }, style]}>
      <Text style={[styles.title, { color: C.txt }]}>{title}</Text>
      <TouchableOpacity
        onPress={() => router.push("/notifications")}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <Bell size={26} color={C.txt} strokeWidth={2.2} />
        {unread > 0 && (
          <View style={[styles.badge, { backgroundColor: C.accent, borderColor: C.bg }]}>
            <Text style={[styles.badgeText, { color: C.accentInv }]}>{unread > 9 ? "9+" : unread}</Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 12,
  },
  title: { fontFamily: "Roobert-Heavy", fontSize: 30, letterSpacing: -1.4 },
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
});
