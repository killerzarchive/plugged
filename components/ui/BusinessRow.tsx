import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useEffect, useRef } from "react";
import { Animated, Image, StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface BusinessRowData {
  id: string;
  name: string;
  avatar?: string;
  type?: string | (string | null)[];
  location?: { latitude?: number; longitude?: number; address?: string };
  posts?: { id: string; media?: string }[];
  checkinCount?: number;
  userCount?: number;
  rating?: number;
  lastPostAt?: string;
  followersCount?: number;
  followers?: { id: string; name: string; pfp?: string }[];
}

export function getActivityStatus(score: number): { color: string; label: string } {
  if (score === 0) return { color: "#EF4444", label: "Dead" };
  if (score <= 3)  return { color: "#0A84FF", label: "Steady" };
  if (score <= 8)  return { color: "#833AB4", label: "Active" };
  return { color: "#E1306C", label: "Poppin'" };
}

export function PulseDot({ color = "#fff", size = 5 }: { color?: string; size?: number }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.15, duration: 500, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1,    duration: 500, useNativeDriver: true }),
      ]),
    );
    anim.start();
    return () => anim.stop();
  }, []);
  return (
    <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity, alignSelf: "center" }} />
  );
}

interface Props {
  business: BusinessRowData;
  isLast: boolean;
  activityScore?: number;
  showFollowers?: boolean;
  disableSwipe?: boolean;
}

export function BusinessRow({ business, isLast, activityScore = 0, showFollowers = false }: Props) {
  const C = useColors();
  const typeLabel = Array.isArray(business.type) ? business.type.filter(Boolean)[0] : business.type;

  const avatarContent = (
    <>
      {business.avatar
        ? <Image source={{ uri: business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
        : <Text style={{ color: "#000000", fontFamily: "Roobert-Bold", fontSize: 14 }}>{business.name[0]?.toUpperCase()}</Text>
      }
    </>
  );

  return (
    <View style={!isLast && {}}>
      <TouchableOpacity
        onPress={() => { Haptics.selectionAsync(); router.push(`/business/${business.id}` as any); }}
        activeOpacity={0.82}
        style={styles.row}
      >
        {(business.lastPostAt && Date.now() - new Date(business.lastPostAt).getTime() < 86400000) ? (
          <LinearGradient
            colors={["#833AB4", "#0A84FF", "#833AB4"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.storyRing}
          >
            <View style={[styles.storyInner, { backgroundColor: C.bg }]}>
              <View style={[styles.avatar, { backgroundColor: business.avatar ? "#000" : getAvatarColor(business.name) }]}>
                {avatarContent}
              </View>
            </View>
          </LinearGradient>
        ) : (
          <View style={[styles.avatar, { backgroundColor: business.avatar ? C.bg3 : getAvatarColor(business.name) }]}>
            {avatarContent}
          </View>
        )}

        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Text style={[styles.name, { color: C.txt }]} numberOfLines={1}>{business.name}</Text>
            {typeLabel && (
              <View style={{ borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 }}>
                <Text style={{ color: "#0A84FF", fontFamily: "Roobert-Bold", fontSize: 10, letterSpacing: 0.2 }}>{typeLabel}</Text>
              </View>
            )}
          </View>

          {business.location?.address && (
            <Text style={[styles.sub, { color: 'white' }]} numberOfLines={1}>{business.location.address}</Text>
          )}

          {(() => {
            const parts: string[] = [];
            const postCount = (business.posts ?? []).length;
            if (postCount > 0) parts.push(`${postCount} post${postCount !== 1 ? "s" : ""}`);
            if (business.checkinCount) parts.push(`${business.checkinCount} check-in${business.checkinCount !== 1 ? "s" : ""}`);
            if (business.userCount) parts.push(`${business.userCount} here`);
            if (!parts.length) return null;
            return (
              <Text style={[styles.stats, { color: '#fff' }]} numberOfLines={1}>{parts.join(" · ")}</Text>
            );
          })()}

        
        </View>

        {(() => {
          const media = (business.posts ?? []).filter(p => p.media);
          if (!media.length) return null;
          const visible = media.slice(0, 3);
          const overflow = media.length - 3;
          return (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              {visible.map((p, i) => (
                <View key={p.id} style={{ width: 28, height: 28, borderRadius: 14, overflow: "hidden", backgroundColor: C.bg3, borderWidth: 2, borderColor: C.bg, marginLeft: i === 0 ? 0 : -8, zIndex: 3 - i }}>
                  <Image source={{ uri: p.media! }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                </View>
              ))}
              {overflow > 0 && (
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.bg3, borderWidth: 2, borderColor: C.bg, marginLeft: -8, zIndex: 0, alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: C.txt2, fontFamily: "Roobert-Bold", fontSize: 8 }}>+{overflow}</Text>
                </View>
              )}
            </View>
          );
        })()}

        {showFollowers ? (() => {
          const followers = business.followers ?? [];
          const total = business.followersCount ?? followers.length;
          const visible = followers.slice(0, 3);
          const remainder = total - visible.length;
          return (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={{ flexDirection: "row" }}>
                {visible.map((f, i) => (
                  <View
                    key={f.id}
                    style={{
                      width: 22, height: 22, borderRadius: 11,
                      overflow: "hidden",
                      backgroundColor: f.pfp ? "#1C1C1E" : getAvatarColor(f.name),
                      marginLeft: i === 0 ? 0 : -7,
                      zIndex: visible.length - i,
                      alignItems: "center", justifyContent: "center",
                    }}
                  >
                    {f.pfp
                      ? <Image source={{ uri: f.pfp }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
                      : <Text style={{ color: "#000000", fontFamily: "Roobert-Bold", fontSize: 8 }}>{f.name.charAt(0)}</Text>
                    }
                  </View>
                ))}
              </View>
              {remainder > 0 && (
                <Text style={[styles.status, { color: C.txt2 }]}>+{remainder}</Text>
              )}
            </View>
          );
        })() : (() => {
          const { color: sc, label: sl } = getActivityStatus(activityScore);
          return (
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <PulseDot color={sc} size={5} />
              <Text style={[styles.status, { color: sc }]}>{sl}</Text>
            </View>
          );
        })()}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 8,
    paddingVertical: 11,
  },
  storyRing: {
    width: 74,
    height: 74,
    borderRadius: 26,
    padding: 2.5,
    alignItems: "center",
    justifyContent: "center",
  },
  storyInner: {
    width: "100%",
    height: "100%",
    borderRadius: 23,
    padding: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 22,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 13,
    letterSpacing: -0.3,
  },
  sub: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 11,
    marginTop: 2,
  },
  stats: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 10,
    marginTop: 2,
  },
  status: {
    fontFamily: "Roobert-Bold",
    fontSize: 10,
  },
});
