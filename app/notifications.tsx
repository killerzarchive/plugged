import { MY_NOTIFICATIONS } from "@/app/apollo/queries/general";
import { MARK_NOTIFICATIONS_READ } from "@/app/apollo/mutations/app";
import { Avatar } from "@/components/ui/Avatar";
import { ChipRow, type Chip } from "@/components/ui/ChipRow";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import { useMutation, useQuery } from "@apollo/client/react";
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  FileText,
  Flame,
  type LucideIcon,
  MapPin,
  Megaphone,
  Plug,
  ShieldCheck,
  UserPlus,
  XCircle,
} from "lucide-react-native";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ─── Types ────────────────────────────────────────────────────────────────────
type NotifType =
  | "NEW_FOLLOWER"
  | "CHECKIN"
  | "VIA_CHECKIN"
  | "PSA"
  | "NEW_POST"
  | "TRENDING"
  | "TAG_CONFIRMED"
  | "CLAIM_APPROVED"
  | "CLAIM_REJECTED";

interface Notification {
  id: string;
  createdAt: string;
  read: boolean;
  type: NotifType;
  message: string;
  actorId?: string;
  businessId?: string;
  postId?: string;
  actor?: { id: string; name: string; pfp?: string };
  business?: { id: string; name: string; avatar?: string };
}

interface NotifData {
  myNotifications: Notification[];
  unreadNotificationCount: number;
}

// Following people isn't part of Plugged, so there's no "followers" filter.
const FILTERS: (Chip & { types: NotifType[] })[] = [
  { id: "checkins", label: "check-ins", Icon: MapPin, types: ["CHECKIN", "VIA_CHECKIN"] },
  { id: "alerts", label: "alerts", Icon: Megaphone, types: ["PSA", "TRENDING", "TAG_CONFIRMED", "CLAIM_APPROVED", "CLAIM_REJECTED"] },
];

/** Check-ins and plugs are blue ("check in, proof"); everything else is white. */
const CHECKIN_TYPES: NotifType[] = ["CHECKIN", "VIA_CHECKIN"];

// ─── Helpers ──────────────────────────────────────────────────────────────────
function timeAgo(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function sectionLabel(iso: string): string {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 86400) return "Today";
  if (diff < 172800) return "Yesterday";
  if (diff < 604800) return "This week";
  return "Earlier";
}

const ICONS: Record<NotifType, LucideIcon> = {
  NEW_FOLLOWER: UserPlus,
  CHECKIN: MapPin,
  VIA_CHECKIN: Plug,
  PSA: Megaphone,
  NEW_POST: FileText,
  TRENDING: Flame,
  TAG_CONFIRMED: ShieldCheck,
  CLAIM_APPROVED: CheckCircle2,
  CLAIM_REJECTED: XCircle,
};

/** The icon for a notification type (a bell for anything unknown). */
function TypeIcon({ type, size, color, strokeWidth }: { type: NotifType; size: number; color: string; strokeWidth: number }) {
  const Icon = ICONS[type] ?? Bell;
  return <Icon size={size} color={color} strokeWidth={strokeWidth} />;
}

// ─── Notification row ─────────────────────────────────────────────────────────
export interface NotifRowProps {
  notif: Notification;
  onPress: () => void;
  style?: ViewStyle;
}

/**
 * One notification: the person's or business's round picture with a type badge
 * (blue for check-ins and plugs), the message, the place and time, and a blue
 * dot while unread.
 * Usage: <NotifRow notif={n} onPress={() => open(n)} />
 */
function NotifRow({ notif, onPress, style }: NotifRowProps) {
  const C = useColors();
  const blue = CHECKIN_TYPES.includes(notif.type);
  const who = notif.actor ?? null;
  const pic = who?.pfp ?? notif.business?.avatar ?? null;
  const name = who?.name ?? notif.business?.name ?? "";
  const colorId = String(who?.id ?? notif.business?.id ?? notif.id);

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={`${notif.read ? "" : "New: "}${notif.message}`}
      style={[styles.row, { borderColor: notif.read ? C.border : C.border2, backgroundColor: notif.read ? C.bg : C.card }, style]}
    >
      <View>
        {pic || name ? (
          <Avatar uri={pic} name={name} size={48} radius={24} color={getAvatarColor(colorId)} />
        ) : (
          <View style={[styles.iconCircle, { backgroundColor: C.card2 }]}>
            <TypeIcon type={notif.type} size={20} color={C.txt2} strokeWidth={1.8} />
          </View>
        )}
        <View style={[styles.badge, { backgroundColor: blue ? C.checkin : C.accent, borderColor: notif.read ? C.bg : C.card }]}>
          <TypeIcon type={notif.type} size={10} color={blue ? C.onCheckin : C.accentInv} strokeWidth={2.4} />
        </View>
      </View>

      <View style={styles.flex}>
        <Text
          style={[styles.message, { color: notif.read ? C.txt2 : C.txt }, !notif.read && styles.messageUnread]}
          numberOfLines={2}
        >
          {notif.message}
        </Text>
        <Text style={[styles.meta, { color: C.txt3 }]} numberOfLines={1}>
          {notif.business ? `${notif.business.name} · ` : ""}
          {timeAgo(notif.createdAt)}
        </Text>
      </View>

      {!notif.read ? <View style={[styles.unreadDot, { backgroundColor: C.checkin }]} /> : null}
    </TouchableOpacity>
  );
}

/** A section title with the blue dot, as on Profile and the business page. */
function SectionTitle({ label }: { label: string }) {
  const C = useColors();
  return (
    <View style={styles.sectionRow}>
      <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
      <Text style={[styles.section, { color: C.txt }]}>{label}</Text>
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function NotificationsScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { data, loading, error, refetch } = useQuery<NotifData>(MY_NOTIFICATIONS, {
    variables: { skip: 0, take: 50 },
    fetchPolicy: "cache-and-network",
  });
  const [markRead] = useMutation(MARK_NOTIFICATIONS_READ);
  const [filter, setFilter] = useState<string | null>(null);

  // Opening the screen marks everything read (the bell's badge clears); this
  // visit still shows which ones were new.
  const unreadCount = data?.unreadNotificationCount ?? 0;
  useEffect(() => {
    if (unreadCount > 0) markRead().catch(() => undefined);
  }, [unreadCount, markRead]);

  function handlePress(notif: Notification) {
    if (notif.type === "NEW_FOLLOWER" && notif.actorId) {
      router.push(`/user/${notif.actorId}`);
    } else if ((notif.type === "CLAIM_APPROVED" || notif.type === "CLAIM_REJECTED") && notif.businessId) {
      router.push({ pathname: "/claim-business", params: { businessId: notif.businessId } });
    } else if ((notif.type === "CHECKIN" || notif.type === "VIA_CHECKIN") && notif.businessId) {
      // A check-in or a plug: open that business's proof stories.
      router.push(`/stories/${notif.businessId}`);
    } else if (notif.businessId) {
      router.push(`/business/${notif.businessId}`);
    }
  }

  const notifications = useMemo(() => data?.myNotifications ?? [], [data]);
  const newCount = notifications.filter((n) => !n.read).length;

  const items = useMemo(() => {
    const types = FILTERS.find((f) => f.id === filter)?.types;
    const shown = types ? notifications.filter((n) => types.includes(n.type)) : notifications;
    const groups = new Map<string, Notification[]>();
    for (const n of shown) {
      const label = sectionLabel(n.createdAt);
      groups.set(label, [...(groups.get(label) ?? []), n]);
    }
    const out: ({ kind: "header"; label: string } | { kind: "item"; notif: Notification })[] = [];
    for (const label of ["Today", "Yesterday", "This week", "Earlier"]) {
      const list = groups.get(label);
      if (!list?.length) continue;
      out.push({ kind: "header", label });
      for (const n of list) out.push({ kind: "item", notif: n });
    }
    return out;
  }, [notifications, filter]);

  const Header = (
    <View>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => {
            Haptics.selectionAsync();
            router.back();
          }}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.circleBtn, { borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: C.txt }]}>activity</Text>
          <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />
        </View>
        {newCount > 0 ? (
          <View style={[styles.newPill, { borderColor: C.border }]}>
            <View style={[styles.unreadDot, { backgroundColor: C.checkin }]} />
            <Text style={[styles.newText, { color: C.txt }]}>{newCount} new</Text>
          </View>
        ) : (
          <View style={styles.circleSpacer} />
        )}
      </View>
      <ChipRow chips={FILTERS} activeId={filter} onChange={setFilter} allLabel="all" compact />
    </View>
  );

  let body: React.ReactNode = null;
  if (loading && notifications.length === 0) {
    body = (
      <View style={styles.center}>
        <ActivityIndicator color={C.txt3} />
      </View>
    );
  } else if (error && notifications.length === 0) {
    body = (
      <View style={[styles.center, styles.pad]}>
        <Text style={[styles.emptyTitle, { color: C.txt }]}>Couldn&apos;t load activity</Text>
        <TouchableOpacity
          onPress={() => refetch()}
          activeOpacity={0.82}
          style={[styles.retry, { backgroundColor: C.accent }]}
        >
          <Text style={[styles.retryText, { color: C.accentInv }]}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg, paddingTop: insets.top }]}>
      <StatusBar barStyle={C.statusBar} />
      {body ? (
        <>
          {Header}
          {body}
        </>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => (item.kind === "header" ? `h-${item.label}` : `n-${item.notif.id}`)}
          ListHeaderComponent={Header}
          ListEmptyComponent={
            <View style={[styles.empty, styles.pad]}>
              <Text style={[styles.emptyTitle, { color: C.txt }]}>All caught up</Text>
              <Text style={[styles.emptySub, { color: C.txt3 }]}>
                {filter
                  ? `No ${FILTERS.find((f) => f.id === filter)?.label ?? ""} yet.`
                  : "When someone checks in from your proof or a cause you follow gets a new spot, it shows up here."}
              </Text>
            </View>
          }
          renderItem={({ item }) =>
            item.kind === "header" ? (
              <SectionTitle label={item.label} />
            ) : (
              <NotifRow notif={item.notif} onPress={() => handlePress(item.notif)} />
            )
          }
          onRefresh={refetch}
          refreshing={loading}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  pad: { paddingHorizontal: 32, gap: 14 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 14,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  circleSpacer: { width: 40 },
  titleWrap: { flexDirection: "row", alignItems: "flex-end", gap: 3 },
  title: { fontFamily: "Roobert-Heavy", fontSize: 25, letterSpacing: -1.4 },
  titleDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  newPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  newText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginTop: 22, marginBottom: 10 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  section: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginHorizontal: 10,
    marginBottom: 8,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  iconCircle: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    right: -3,
    bottom: -3,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  message: { fontFamily: "Roobert-Medium", fontSize: 14, lineHeight: 19 },
  messageUnread: { fontFamily: "Roobert-SemiBold" },
  meta: { fontFamily: "Roobert-SemiBold", fontSize: 12, marginTop: 4 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
  empty: { paddingTop: 80, alignItems: "center" },
  emptyTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.5, textAlign: "center" },
  emptySub: { fontFamily: "Roobert-Medium", fontSize: 14, lineHeight: 20, textAlign: "center" },
  retry: { height: 44, paddingHorizontal: 24, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  retryText: { fontFamily: "Roobert-Bold", fontSize: 14 },
});
