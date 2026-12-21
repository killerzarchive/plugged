import { ALL_BUSINESSES, ME_QUERY } from "@/app/apollo/queries/general";
import { Avatar } from "@/components/ui/Avatar";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { getCityState } from "@/lib/address";
import { formatTagLabel } from "@/lib/tagName";
import { gql } from "@apollo/client";
import { useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ChevronRight, Pencil, Settings, Store } from "lucide-react-native";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// People you "plugged in": they checked in from one of your proof posts.
// Its own query (errors ignored), so the profile still loads on a server without it.
const MY_PLUGS = gql`
  query MyPlugs {
    me {
      id
      plugsCount
    }
  }
`;

interface MeData {
  me: {
    id: string;
    name: string;
    pfp?: string | null;
    bio?: string | null;
    points?: number | null;
    visits?: number | null;
    location?: { address?: string | null } | null;
    checkins?: {
      id: string;
      createdAt: string;
      business?: { id: string; name: string; avatar?: string | null; location?: { address?: string | null } | null } | null;
    }[] | null;
    followingCauses?: { id: string; name: string; icon?: string | null }[] | null;
    businesses?: { id: string; name: string; avatar?: string | null }[] | null;
  } | null;
}

interface BizTags {
  allBusinesses: { id: string; tags?: { status?: string | null; tag: { id: string; name: string } }[] | null }[];
}

const DAY_MS = 86_400_000;

/** Consecutive days with at least one check-in, counting back from today (or yesterday). */
function computeStreak(dates: string[], now: number): number {
  const days = new Set(dates.map((d) => Math.floor(new Date(d).getTime() / DAY_MS)));
  let day = Math.floor(now / DAY_MS);
  if (!days.has(day)) day -= 1; // today not done yet — streak still alive from yesterday
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

export default function ProfileScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const [now] = useState(() => Date.now());

  const { data, loading, refetch, networkStatus } = useQuery<MeData>(ME_QUERY, { notifyOnNetworkStatusChange: true });
  const { data: plugsData, refetch: refetchPlugs } = useQuery<{ me: { id: string; plugsCount: number } | null }>(
    MY_PLUGS,
    { errorPolicy: "ignore" },
  );
  const plugs = plugsData?.me?.plugsCount ?? 0;
  const { data: bizData } = useQuery<BizTags>(ALL_BUSINESSES);
  const me = data?.me;

  const checkins = useMemo(() => me?.checkins ?? [], [me]);
  const streak = useMemo(() => computeStreak(checkins.map((c) => c.createdAt), now), [checkins, now]);

  // Businesses you've supported, most recent first, with visit counts.
  const supported = useMemo(() => {
    const byId = new Map<string, { business: NonNullable<(typeof checkins)[number]["business"]>; count: number; last: string }>();
    for (const c of checkins) {
      if (!c.business) continue;
      const cur = byId.get(c.business.id);
      if (cur) {
        cur.count += 1;
        if (c.createdAt > cur.last) cur.last = c.createdAt;
      } else {
        byId.set(c.business.id, { business: c.business, count: 1, last: c.createdAt });
      }
    }
    return [...byId.values()].sort((a, b) => b.last.localeCompare(a.last));
  }, [checkins]);

  // Causes your check-ins went to, from the (non-disputed) tags on each business.
  const causes = useMemo(() => {
    const tagsByBiz = new Map((bizData?.allBusinesses ?? []).map((b) => [String(b.id), b.tags ?? []]));
    const counts = new Map<string, { name: string; count: number }>();
    for (const s of supported) {
      for (const t of tagsByBiz.get(String(s.business.id)) ?? []) {
        if (t.status === "DISPUTED") continue;
        const cur = counts.get(t.tag.id);
        if (cur) cur.count += s.count;
        else counts.set(t.tag.id, { name: t.tag.name, count: s.count });
      }
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 8);
  }, [supported, bizData]);

  if (loading && !me) {
    return (
      <View style={[styles.root, styles.center, { backgroundColor: C.bg }]}>
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  const city = getCityState(me?.location?.address ?? undefined);
  const followed = me?.followingCauses ?? [];
  const added = me?.businesses ?? [];

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + layout.tabClearance }}
        refreshControl={
          <RefreshControl
            refreshing={networkStatus === 4}
            onRefresh={() => {
              refetch();
              refetchPlugs();
            }}
            tintColor={C.txt3}
          />
        }
      >
        {/* Top actions */}
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => router.push("/edit-profile")}
            activeOpacity={0.82}
            style={[styles.iconBtn, { backgroundColor: C.card, borderColor: C.border }]}
          >
            <Pencil size={15} color={C.txt} strokeWidth={1.8} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => router.push("/settings")}
            activeOpacity={0.82}
            style={[styles.iconBtn, { backgroundColor: C.card, borderColor: C.border }]}
          >
            <Settings size={15} color={C.txt} strokeWidth={1.8} />
          </TouchableOpacity>
        </View>

        {/* Identity */}
        <View style={styles.identity}>
          <Avatar uri={me?.pfp} name={me?.name} size={72} />
          <Text style={[styles.name, { color: C.txt }]}>{me?.name ?? ""}</Text>
          {city ? <Text style={[styles.city, { color: C.txt3 }]}>{city}</Text> : null}
          {me?.bio ? <Text style={[styles.bio, { color: C.txt2 }]}>{me.bio}</Text> : null}
        </View>

        {/* Impact stats */}
        <View style={styles.stats}>
          {[
            { n: (me?.points ?? 0).toLocaleString(), label: "Points" },
            { n: String(plugs), label: "Plugs" },
            { n: String(checkins.length), label: "Check-ins" },
            { n: String(supported.length), label: "Businesses" },
            { n: String(streak), label: "Day streak" },
          ].map((s) => (
            <View key={s.label} style={[styles.stat, { backgroundColor: C.card, borderColor: C.border }]}>
              <Text style={[styles.statNum, { color: C.txt }]}>{s.n}</Text>
              <Text style={[styles.statLabel, { color: C.txt3 }]}>{s.label.toUpperCase()}</Text>
            </View>
          ))}
        </View>

        {/* Causes you've supported */}
        <Text style={[styles.sectionTitle, { color: C.txt }]}>Causes you&apos;ve supported</Text>
        {causes.length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>
            Check in at businesses to see the causes your support goes to.
          </Text>
        ) : (
          <View style={styles.chips}>
            {causes.map((c) => (
              <View key={c.name} style={[styles.chip, { backgroundColor: C.card, borderColor: C.border }]}>
                <Text style={[styles.chipText, { color: C.txt }]}>{formatTagLabel(c.name)}</Text>
                <Text style={[styles.chipCount, { color: C.txt3 }]}>{c.count}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Causes you follow */}
        <View style={styles.sectionHead}>
          <Text style={[styles.sectionTitleInline, { color: C.txt }]}>Causes you follow</Text>
          <TouchableOpacity onPress={() => router.push("/causes")} activeOpacity={0.82} style={styles.seeAll}>
            <Text style={[styles.seeAllText, { color: C.txt3 }]}>{followed.length ? "Manage" : "Follow"}</Text>
            <ChevronRight size={13} color={C.txt3} strokeWidth={2} />
          </TouchableOpacity>
        </View>
        {followed.length === 0 ? (
          <Text style={[styles.empty, { color: C.txt3 }]}>
            Follow causes to get alerts when new businesses join near you.
          </Text>
        ) : (
          <View style={styles.chips}>
            {followed.map((c) => (
              <View key={c.id} style={[styles.chip, { backgroundColor: C.accent, borderColor: C.accent }]}>
                <Text style={[styles.chipText, { color: C.accentInv }]}>{formatTagLabel(c.name)}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Businesses you've supported */}
        <Text style={[styles.sectionTitle, { color: C.txt }]}>Businesses you&apos;ve supported</Text>
        {supported.length === 0 ? (
          <TouchableOpacity
            onPress={() => router.push("/checkin")}
            activeOpacity={0.82}
            style={[styles.cta, { borderColor: C.border }]}
          >
            <Text style={[styles.ctaText, { color: C.txt }]}>Make your first check-in</Text>
          </TouchableOpacity>
        ) : (
          supported.slice(0, 20).map(({ business, count }) => (
            <TouchableOpacity
              key={business.id}
              onPress={() => {
                Haptics.selectionAsync();
                router.push(`/business/${business.id}`);
              }}
              activeOpacity={0.82}
              style={[styles.row, { backgroundColor: C.card }]}
            >
              <View style={[styles.rowAvatar, { backgroundColor: C.card2 }]}>
                {business.avatar ? (
                  <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                ) : (
                  <Store size={16} color={C.txt3} strokeWidth={1.8} />
                )}
              </View>
              <View style={styles.flex}>
                <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={1}>{business.name}</Text>
                <Text style={[styles.rowMeta, { color: C.txt3 }]} numberOfLines={1}>
                  {getCityState(business.location?.address ?? undefined) ?? ""}
                </Text>
              </View>
              <Text style={[styles.rowCount, { color: C.txt2 }]}>
                {count} visit{count === 1 ? "" : "s"}
              </Text>
            </TouchableOpacity>
          ))
        )}

        {/* Businesses you added */}
        {added.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: C.txt }]}>Businesses you added</Text>
            {added.map((b) => (
              <TouchableOpacity
                key={b.id}
                onPress={() => router.push(`/business/${b.id}`)}
                activeOpacity={0.82}
                style={[styles.row, { backgroundColor: C.card }]}
              >
                <View style={[styles.rowAvatar, { backgroundColor: C.card2 }]}>
                  {b.avatar ? (
                    <Image source={{ uri: b.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                  ) : (
                    <Store size={16} color={C.txt3} strokeWidth={1.8} />
                  )}
                </View>
                <Text style={[styles.rowName, styles.flex, { color: C.txt }]} numberOfLines={1}>{b.name}</Text>
                <ChevronRight size={15} color={C.txt3} strokeWidth={2} />
              </TouchableOpacity>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  topBar: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
    paddingHorizontal: 18,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: layout.borderWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  identity: { alignItems: "center", paddingHorizontal: 18, gap: 4 },
  name: { fontFamily: "Roobert-Bold", fontSize: 22, letterSpacing: -0.6, marginTop: 10 },
  city: { fontFamily: "Roobert-Regular", fontSize: 13 },
  bio: { fontFamily: "Roobert-Regular", fontSize: 13, lineHeight: 19, textAlign: "center", marginTop: 4 },
  stats: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 18,
    marginTop: 20,
  },
  stat: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: layout.borderWidth,
  },
  statNum: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  statLabel: { fontFamily: "Roobert-SemiBold", fontSize: 8, letterSpacing: 0.5, marginTop: 2 },
  sectionTitle: {
    fontFamily: "Roobert-Bold",
    fontSize: 17,
    letterSpacing: -0.4,
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 10,
  },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 26,
    paddingBottom: 10,
  },
  sectionTitleInline: { fontFamily: "Roobert-Bold", fontSize: 17, letterSpacing: -0.4 },
  seeAll: { flexDirection: "row", alignItems: "center", gap: 2 },
  seeAllText: { fontFamily: "Roobert-Medium", fontSize: 12 },
  empty: {
    fontFamily: "Roobert-Regular",
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: 18,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: 18 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 17,
    borderWidth: layout.borderWidth,
  },
  chipText: { fontFamily: "Roobert-SemiBold", fontSize: 12 },
  chipCount: { fontFamily: "Roobert-Medium", fontSize: 11 },
  cta: {
    marginHorizontal: layout.screenPadding,
    height: 48,
    borderRadius: layout.btnRadius,
    borderWidth: layout.borderWidth,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    marginHorizontal: 10,
    marginBottom: 8,
    borderRadius: layout.cardRadius,
  },
  rowAvatar: {
    width: 40,
    height: 40,
    borderRadius: 13,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  rowName: { fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  rowMeta: { fontFamily: "Roobert-Regular", fontSize: 11, marginTop: 2 },
  rowCount: { fontFamily: "Roobert-Medium", fontSize: 12 },
});
