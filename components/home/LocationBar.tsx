import { Avatar } from "@/components/ui/Avatar";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { Bell, Plus } from "lucide-react-native";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View, ViewStyle } from "react-native";

export interface LocationBarProps {
  address: string;
  hasNotification?: boolean;
  title: string;
  avatarUri?: string;
  avatarName?: string;
  onPressLocation?: () => void;
  onPressCreate?: () => void;
  onPressNotifications?: () => void;
  onPressAvatar?: () => void;
  style?: ViewStyle;
}

export function LocationBar({
  title,
  address,
  hasNotification = false,
  avatarUri,
  avatarName,
  onPressLocation,
  onPressCreate,
  onPressNotifications,
  onPressAvatar,
  style,
}: LocationBarProps) {
  const C = useColors();

  return (
    <View style={[styles.row, style]}>
      <TouchableOpacity
        onPress={onPressLocation}
        activeOpacity={0.82}
        style={styles.locationBtn}
      >
        <Text style={[styles.locationText, { color: C.txt }]} numberOfLines={1}>
          {title}
        </Text>
      </TouchableOpacity>

      <View style={styles.rightRow}>
        <TouchableOpacity
          onPress={onPressCreate}
          activeOpacity={0.82}
          style={[styles.iconBtn, { borderColor: C.border }]}
        >
          <Plus size={17} color={C.txt} strokeWidth={2} />
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onPressNotifications}
          activeOpacity={0.82}
          style={[styles.iconBtn, { borderColor: C.border }]}
        >
          <Bell size={16} color={C.txt} strokeWidth={1.8} />
          {hasNotification && (
            <View style={[styles.pip, { backgroundColor: C.accent, borderColor: C.bg }]} />
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={onPressAvatar} activeOpacity={0.82}>
          <Avatar uri={avatarUri} name={avatarName} size={32} active />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: layout.screenPadding,
    paddingVertical: 10,
  },
  locationBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flex: 1,
    marginRight: 12,
  },
  locationText: {
    fontFamily: "Roobert-Bold",
    fontSize: 34,
    letterSpacing: -0.2,
    flexShrink: 1,
  },
  rightRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: layout.borderWidth,
  },
  pip: {
    position: "absolute",
    top: 5,
    right: 6,
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
  },
});
