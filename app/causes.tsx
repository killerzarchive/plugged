import { FOLLOW_CAUSE, UNFOLLOW_CAUSE } from "@/app/apollo/mutations/app";
import { CAUSE_TAGS, ME_QUERY } from "@/app/apollo/queries/general";
import { CauseTagGroup, groupCauseTags } from "@/constants/causeTagGroups";
import { useColors } from "@/contexts/theme";
import { formatTagLabel } from "@/lib/tagName";
import { useMutation, useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ArrowLeft, Check, Plus } from "lucide-react-native";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface CauseTag {
  id: string;
  name: string;
  icon?: string | null;
  group: CauseTagGroup;
  followersCount?: number | null;
  isFollowingCause?: boolean | null;
}

/** Follow the causes you care about — powers alerts and your profile. */
export default function CausesScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { data, loading } = useQuery<{ causeTags: CauseTag[] }>(CAUSE_TAGS, { fetchPolicy: "cache-and-network" });
  const [followCause] = useMutation(FOLLOW_CAUSE, { refetchQueries: [{ query: ME_QUERY }] });
  const [unfollowCause] = useMutation(UNFOLLOW_CAUSE, { refetchQueries: [{ query: ME_QUERY }] });
  const [busyId, setBusyId] = useState<string | null>(null);

  const groups = groupCauseTags(data?.causeTags ?? []);

  async function toggle(tag: CauseTag) {
    Haptics.selectionAsync();
    setBusyId(tag.id);
    try {
      const variables = { causeTagId: parseInt(tag.id, 10) };
      if (tag.isFollowingCause) await unfollowCause({ variables });
      else await followCause({ variables });
    } catch {
      Alert.alert("Couldn't update", "Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  const followingCount = (data?.causeTags ?? []).filter((t) => t.isFollowingCause).length;

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.circleBtn, { borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: C.txt }]}>causes</Text>
          <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />
        </View>
        {followingCount > 0 ? (
          <View style={[styles.countPill, { borderColor: C.border }]}>
            <Text style={[styles.countText, { color: C.txt }]}>{followingCount} following</Text>
          </View>
        ) : (
          <View style={styles.circleSpacer} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <Text style={[styles.intro, { color: C.txt2 }]}>
          Follow what you care about. We&apos;ll let you know when places that stand for it join or get support near you.
        </Text>

        {loading && !data ? (
          <ActivityIndicator color={C.txt} style={styles.loader} />
        ) : groups.length === 0 ? (
          <Text style={[styles.intro, { color: C.txt2 }]}>No causes yet.</Text>
        ) : (
          groups.map(({ group, label, tags }) => (
            <View key={group}>
              <View style={styles.sectionRow}>
                <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
                <Text style={[styles.sectionTitle, { color: C.txt }]}>{label}</Text>
              </View>
              <View style={styles.tags}>
                {tags.map((tag) => {
                  const on = !!tag.isFollowingCause;
                  const busy = busyId === tag.id;
                  return (
                    <TouchableOpacity
                      key={tag.id}
                      onPress={() => toggle(tag)}
                      disabled={busy}
                      activeOpacity={0.82}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${on ? "Unfollow" : "Follow"} ${formatTagLabel(tag.name)}`}
                      style={[styles.tag, on ? { backgroundColor: C.accent, borderColor: C.accent } : { borderColor: C.border }]}
                    >
                      {busy ? (
                        <ActivityIndicator size="small" color={on ? C.accentInv : C.txt} />
                      ) : on ? (
                        <Check size={14} color={C.accentInv} strokeWidth={2.6} />
                      ) : (
                        <Plus size={14} color={C.txt2} strokeWidth={2.6} />
                      )}
                      <Text style={[styles.tagText, { color: on ? C.accentInv : C.txt }]}>#{formatTagLabel(tag.name)}</Text>
                      {tag.followersCount ? (
                        <Text style={[styles.tagCount, { color: on ? C.accentInv : C.txt3 }]}>{tag.followersCount}</Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 6,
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
  titleWrap: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 1 },
  title: { fontFamily: "Roobert-Heavy", fontSize: 25, letterSpacing: -1.4 },
  titleDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  countPill: { height: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth * 2, justifyContent: "center" },
  countText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  intro: { fontFamily: "Roobert-Medium", fontSize: 14, lineHeight: 20, marginHorizontal: 18, marginTop: 10 },
  loader: { marginTop: 40 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginTop: 24, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginHorizontal: 14 },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  tagText: { fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  tagCount: { fontFamily: "Roobert-Medium", fontSize: 12 },
});
