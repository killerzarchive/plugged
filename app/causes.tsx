import { FOLLOW_CAUSE, UNFOLLOW_CAUSE } from "@/app/apollo/mutations/app";
import { CAUSE_TAGS, ME_QUERY } from "@/app/apollo/queries/general";
import { CauseTagGroup, groupCauseTags } from "@/constants/causeTagGroups";
import { layout } from "@/constants/layout";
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

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      <View style={[styles.header, { paddingTop: insets.top + 8, borderBottomColor: C.border }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.82}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={[styles.backBtn, { backgroundColor: C.card, borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: C.txt }]}>Causes</Text>
        <View style={styles.backBtn} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}>
        <Text style={[styles.intro, { color: C.txt3 }]}>
          Follow causes to get alerts when businesses that share them join or get support near you.
        </Text>

        {loading && !data ? (
          <ActivityIndicator color={C.txt} style={styles.loader} />
        ) : groups.length === 0 ? (
          <Text style={[styles.intro, { color: C.txt3 }]}>
            No causes yet. They&apos;re created when people add businesses.
          </Text>
        ) : (
          groups.map(({ group, label, tags }) => (
            <View key={group}>
              <Text style={[styles.groupLabel, { color: C.txt3 }]}>{label.toUpperCase()}</Text>
              <View style={styles.chips}>
                {tags.map((tag) => {
                  const on = !!tag.isFollowingCause;
                  return (
                    <TouchableOpacity
                      key={tag.id}
                      onPress={() => toggle(tag)}
                      disabled={busyId === tag.id}
                      activeOpacity={0.82}
                      style={[
                        styles.chip,
                        { backgroundColor: on ? C.accent : C.card, borderColor: on ? C.accent : C.border },
                      ]}
                    >
                      {busyId === tag.id ? (
                        <ActivityIndicator size="small" color={on ? C.accentInv : C.txt} />
                      ) : on ? (
                        <Check size={13} color={C.accentInv} strokeWidth={2.5} />
                      ) : (
                        <Plus size={13} color={C.txt} strokeWidth={2.5} />
                      )}
                      <Text style={[styles.chipText, { color: on ? C.accentInv : C.txt }]}>
                        {formatTagLabel(tag.name)}
                      </Text>
                      {tag.followersCount ? (
                        <Text style={[styles.chipCount, { color: on ? C.accentInv : C.txt3 }]}>
                          {tag.followersCount}
                        </Text>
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
    paddingHorizontal: layout.screenPadding,
    paddingBottom: 12,
    borderBottomWidth: layout.borderWidth,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: layout.borderWidth,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.4 },
  intro: {
    fontFamily: "Roobert-Regular",
    fontSize: 13,
    lineHeight: 19,
    paddingHorizontal: layout.screenPadding,
    paddingTop: 16,
  },
  loader: { marginTop: 40 },
  groupLabel: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 10,
    letterSpacing: 0.6,
    paddingHorizontal: layout.screenPadding,
    paddingTop: 24,
    paddingBottom: 10,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, paddingHorizontal: layout.screenPadding },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: layout.borderWidth,
  },
  chipText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  chipCount: { fontFamily: "Roobert-Medium", fontSize: 11 },
});
