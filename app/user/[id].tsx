import { DARK_MAP_STYLE, LIGHT_MAP_STYLE } from "@/constants/mapStyle";
import { useColors } from "@/contexts/theme";
import { type Palette, useThemedStyles } from "@/hooks/useThemedStyles";
import { getAvatarColor } from "@/lib/avatarColor";
import { gql } from "@apollo/client";
import { useMutation, useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { Marker, PROVIDER_GOOGLE } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

const BLUE = "#0A84FF";
const MAP_H = 200;
const AVATAR_SIZE = 72;

const USER_QUERY = gql`
  query user($userId: Int!) {
    user(userId: $userId) {
      id
      name
      pfp
      bio
      visits
      ratings
      followersCount
      followingCount
      isFollowingUser
      location {
        latitude
        longitude
        address
      }
    }
  }
`;

const ME_QUERY = gql`
  query Me { me { id } }
`;

const FOLLOW_USER = gql`
  mutation FollowUser($userId: Int!) {
    followUser(userId: $userId) { id isFollowingUser followersCount }
  }
`;

const UNFOLLOW_USER = gql`
  mutation UnfollowUser($userId: Int!) {
    unfollowUser(userId: $userId) { id isFollowingUser followersCount }
  }
`;

interface User {
  id: string;
  name: string;
  pfp?: string;
  bio?: string;
  visits: number;
  ratings: number;
  followersCount: number;
  followingCount: number;
  isFollowingUser: boolean;
  location?: { latitude: number; longitude: number; address?: string };
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function UserPin({ uri, name }: { uri?: string; name: string }) {
  const C = useColors();
  const pinStyles = useThemedStyles(makePinStyles);
  const initial = name[0]?.toUpperCase() ?? "?";
  return (
    <View style={{ alignItems: "center" }}>
      <View style={pinStyles.circle}>
        {uri ? (
          <Image source={{ uri }} style={{ width: "100%", height: "100%", borderRadius: 999 }} resizeMode="cover" />
        ) : (
          <Text style={[pinStyles.initial, { color: C.txt }]}>{initial}</Text>
        )}
      </View>
      <View style={pinStyles.triangle} />
    </View>
  );
}

const makePinStyles = (C: Palette) => StyleSheet.create({
  initial: { fontFamily: "Roobert-Bold", fontSize: 14 },
  circle: {
    width: 42, height: 42, borderRadius: 21,
    backgroundColor: C.card, borderWidth: 2, borderColor: C.accent,
    overflow: "hidden", alignItems: "center", justifyContent: "center",
  },
  triangle: {
    width: 0, height: 0,
    borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 9,
    borderLeftColor: "transparent", borderRightColor: "transparent",
    borderTopColor: C.accent, marginTop: -1,
  },
});

export default function UserPage() {
  const C = useColors();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const { data, loading, error, refetch } = useQuery<{ user: User }>(USER_QUERY, {
    variables: { userId: id ? parseInt(id, 10) : 0 },
    skip: !id,
  });
  const { data: meData } = useQuery<{ me: { id: string } }>(ME_QUERY);
  const [followUser, { loading: followLoading }] = useMutation(FOLLOW_USER);
  const [unfollowUser, { loading: unfollowLoading }] = useMutation(UNFOLLOW_USER);

  const user = data?.user;
  const isOwnProfile = meData?.me?.id != null && String(meData.me.id) === String(id);
  const initial = user?.name?.[0]?.toUpperCase() ?? "?";
  const hasLocation = !!(
    user?.location?.latitude && user?.location?.longitude &&
    !(user.location.latitude === 0 && user.location.longitude === 0)
  );

  const handleFollowToggle = async () => {
    if (!id || !user) return;
    try {
      Haptics.selectionAsync();
      if (user.isFollowingUser) {
        await unfollowUser({ variables: { userId: parseInt(id, 10) } });
      } else {
        await followUser({ variables: { userId: parseInt(id, 10) } });
      }
      await refetch();
    } catch {}
  };

  if (loading && !user) {
    return (
      <View style={[styles.center, { backgroundColor: C.bg }]}>
        <StatusBar barStyle={C.statusBar} />
        <ActivityIndicator color={C.txt} />
      </View>
    );
  }

  if (error || !user) {
    return (
      <View style={[styles.center, styles.centerPad, { backgroundColor: C.bg }]}>
        <StatusBar barStyle={C.statusBar} />
        <Text style={styles.notFound}>User not found</Text>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.82}>
          <Text style={{ color: BLUE, fontFamily: "Roobert-SemiBold", fontSize: 14 }}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 120 }}>

        {/* ── Nav bar ───────────────────────────────────────────────────────── */}
        <View style={[styles.navBar, { marginTop: insets.top }]}>
          <TouchableOpacity onPress={() => { Haptics.selectionAsync(); router.back(); }} activeOpacity={0.82} style={styles.navBack}>
            <ArrowLeft size={18} color={C.txt} strokeWidth={2} />
          </TouchableOpacity>
          <Text style={styles.navTitle}>{user.name}</Text>
          <View style={[styles.navAvatar, !user.pfp && { backgroundColor: getAvatarColor(user.name) }]}>
            {user.pfp ? (
              <Image source={{ uri: user.pfp }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
            ) : (
              <Text style={{ color: "#000000", fontFamily: "Roobert-Bold", fontSize: 13 }}>{initial}</Text>
            )}
          </View>
        </View>

        {/* ── Map zone ──────────────────────────────────────────────────────── */}
        <View style={{ position: "relative" }}>
          <View style={{ height: MAP_H + insets.top, borderTopLeftRadius: 40, borderTopRightRadius: 40, overflow: "hidden" }}>
            {hasLocation ? (
              <MapView
                style={StyleSheet.absoluteFill}
                provider={PROVIDER_GOOGLE}
                customMapStyle={C.dark ? DARK_MAP_STYLE : LIGHT_MAP_STYLE}
                initialRegion={{
                  latitude: user.location!.latitude,
                  longitude: user.location!.longitude,
                  latitudeDelta: 0.025,
                  longitudeDelta: 0.025,
                }}
                scrollEnabled={false} zoomEnabled={false} rotateEnabled={false}
                pitchEnabled={false} showsUserLocation={false} showsMyLocationButton={false}
                showsCompass={false} showsBuildings={false} showsTraffic={false}
                moveOnMarkerPress={false}
              >
                <Marker
                  coordinate={{ latitude: user.location!.latitude, longitude: user.location!.longitude }}
                  anchor={{ x: 0.5, y: 1 }} tracksViewChanges={false}
                >
                  <UserPin uri={user.pfp} name={user.name} />
                </Marker>
              </MapView>
            ) : (
              <LinearGradient
                colors={[C.txt4, C.bg]}
                start={{ x: 0.4, y: 0 }} end={{ x: 0.6, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
            )}
          </View>
        </View>

        {/* ── Profile panel ─────────────────────────────────────────────────── */}
        <View style={{ position: "relative" }}>
          <View style={styles.avatarFloater}>
            <View style={[styles.avatar, { backgroundColor: user.pfp ? C.card : getAvatarColor(user.name) }]}>
              {user.pfp ? (
                <Image source={{ uri: user.pfp }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              ) : (
                <Text style={[styles.avatarInitial, { color: "#000000" }]}>{initial}</Text>
              )}
            </View>
          </View>

          <View style={styles.panel}>
            {/* Identity */}
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: BLUE }} />
              <Text style={styles.name}>{user.name}</Text>
            </View>

            {user.bio ? <Text style={styles.bio}>{user.bio}</Text> : null}

            {user.location?.address ? (
              <Text style={styles.locationText} numberOfLines={1}>{user.location.address}</Text>
            ) : null}

            {/* Follow button */}
            {!isOwnProfile && (
              <TouchableOpacity
                onPress={handleFollowToggle}
                activeOpacity={0.82}
                disabled={followLoading || unfollowLoading}
                style={[styles.followBtn, user.isFollowingUser && styles.followBtnFollowing]}
              >
                {followLoading || unfollowLoading ? (
                  <ActivityIndicator color={user.isFollowingUser ? C.txt : C.accentInv} size="small" />
                ) : (
                  <Text style={[styles.followBtnText, user.isFollowingUser && { color: C.txt }]}>
                    {user.isFollowingUser ? "Following" : "Follow"}
                  </Text>
                )}
              </TouchableOpacity>
            )}

            {/* Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                <Text style={styles.statNum}>{fmtNum(user.followersCount)}</Text>
                <Text style={styles.statLabel}>Followers</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNum}>{fmtNum(user.followingCount)}</Text>
                <Text style={styles.statLabel}>Following</Text>
              </View>
              <View style={styles.statDivider} />
              <View style={styles.statItem}>
                <Text style={styles.statNum}>{fmtNum(user.visits)}</Text>
                <Text style={styles.statLabel}>Check-ins</Text>
              </View>
            </View>
          </View>
        </View>

      </ScrollView>
    </View>
  );
}

const makeStyles = (C: Palette) => StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  centerPad: { padding: 24 },
  notFound: { color: C.txt, fontFamily: "Roobert-Bold", fontSize: 16, marginBottom: 8 },
  navBar: {
    paddingBottom: 12,
    paddingHorizontal: 16,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  navBack: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: C.card,
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border,
    alignItems: "center", justifyContent: "center",
  },
  navTitle: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 18, letterSpacing: -0.4,
    flex: 1, textAlign: "center", marginHorizontal: 10,
  },
  navAvatar: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: C.card, borderWidth: 2, borderColor: C.accent,
    overflow: "hidden", alignItems: "center", justifyContent: "center",
  },
  avatarFloater: {
    position: "absolute",
    top: -AVATAR_SIZE,
    left: 0, right: 0,
    alignItems: "center",
    zIndex: 10,
  },
  avatar: {
    width: AVATAR_SIZE, height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    overflow: "hidden", alignItems: "center", justifyContent: "center",
    borderWidth: 5, borderColor: C.bg,
  },
  avatarInitial: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 32,
  },
  panel: {
    marginTop: -42,
    borderRadius: 40,
    backgroundColor: C.bg,
    paddingTop: AVATAR_SIZE / 2 + 12,
    paddingBottom: 22,
    overflow: "hidden",
  },
  name: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 22,
    letterSpacing: -0.5, textAlign: "center",
  },
  bio: {
    color: C.txt2, fontFamily: "Roobert-Medium", fontSize: 12.5,
    lineHeight: 19, textAlign: "center", paddingHorizontal: 24, marginTop: 8,
  },
  locationText: {
    color: C.txt3, fontFamily: "Roobert-Regular", fontSize: 12,
    textAlign: "center", marginTop: 5, paddingHorizontal: 24,
  },
  followBtn: {
    alignSelf: "center", marginTop: 16,
    height: 40, paddingHorizontal: 36,
    borderRadius: 12, backgroundColor: C.accent,
    alignItems: "center", justifyContent: "center",
  },
  followBtnFollowing: {
    backgroundColor: "transparent",
    borderWidth: StyleSheet.hairlineWidth, borderColor: C.border2,
  },
  followBtnText: {
    color: C.accentInv, fontFamily: "Roobert-Bold", fontSize: 14, letterSpacing: -0.2,
  },
  statsRow: {
    flexDirection: "row",
    marginHorizontal: 48,
    marginTop: 20,
    borderRadius: 14,
    overflow: "hidden",
  },
  statItem: {
    flex: 1, alignItems: "center", paddingVertical: 14, gap: 2,
  },
  statNum: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 15, letterSpacing: -0.5,
  },
  statLabel: {
    color: C.txt3, fontFamily: "Roobert-SemiBold", fontSize: 11, letterSpacing: 0.1,
  },
  statDivider: {
    marginVertical: 10,
  },
  section: {
    marginTop: 10, marginHorizontal: 12,
  },
  sectionHeader: {
    flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", marginBottom: 10,
  },
  sectionTitle: {
    color: C.txt, fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.4,
  },
  emptyText: {
    color: C.txt3, fontFamily: "Roobert-Regular",
    fontSize: 13, paddingVertical: 16,
  },
});
