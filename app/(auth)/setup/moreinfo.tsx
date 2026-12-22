import React from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery } from "@apollo/client/react";
import { Camera, Pencil } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PFP_MUTATION } from "@/app/apollo/mutations/app";
import { ME_QUERY } from "@/app/apollo/queries/general";
import { Avatar } from "@/components/ui/Avatar";
import { LabeledInput } from "@/components/ui/LabeledInput";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import { pickImage, uploadPfp } from "@/lib/uploadPfp";

const USER_TYPES = ["Supporting local", "Finding causes I care about", "Exploring my city", "I own a business", "Other"];
const BIO_MAX = 160;
const AVATAR = 104;
const STEPS = 2;

interface MeData {
  me: { id: string; name?: string | null } | null;
}

/** Onboarding step 1 of 2: photo, why you're here, and a short bio. Then location. */
export default function MoreInfoScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { data: meData } = useQuery<MeData>(ME_QUERY);
  const me = meData?.me;
  const [pfpUri, setPfpUri] = React.useState<string | null>(null);
  const [bio, setBio] = React.useState("");
  const [userType, setUserType] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  const [updateProfile] = useMutation(PFP_MUTATION, { refetchQueries: [{ query: ME_QUERY }] });

  const handlePick = async () => {
    try {
      setUploading(true);
      setError("");
      const uri = await pickImage();
      if (uri) setPfpUri(uri);
    } catch {
      setError("Couldn't open your photos");
    } finally {
      setUploading(false);
    }
  };

  const handleContinue = async () => {
    try {
      setSaving(true);
      setError("");
      const updates: { bio?: string; type?: string; pfp?: string } = {};
      if (bio.trim()) updates.bio = bio.trim();
      if (userType) updates.type = userType;
      if (pfpUri) {
        if (!me?.id) throw new Error("Profile not loaded yet");
        const { publicUrl } = await uploadPfp(me.id, pfpUri);
        updates.pfp = publicUrl;
      }
      if (Object.keys(updates).length > 0) {
        await updateProfile({ variables: { data: updates } });
      }
      router.push("/(auth)/setup/location");
    } catch {
      setError("Couldn't save that. Try again, or skip for now.");
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || uploading;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: C.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar barStyle={C.statusBar} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.steps} accessibilityLabel={`Step 1 of ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <View key={i} style={[styles.step, { backgroundColor: i === 0 ? C.checkin : C.card2 }]} />
          ))}
        </View>
        <Text style={[styles.stepLabel, { color: C.txt2 }]}>Step 1 of {STEPS}</Text>

        <Text style={[styles.heading, { color: C.txt }]}>
          Set up your <Text style={{ color: C.checkin }}>profile</Text>
        </Text>
        <Text style={[styles.sub, { color: C.txt2 }]}>So people know who&apos;s backing their favourite spots.</Text>

        <View style={styles.avatarSection}>
          <TouchableOpacity
            onPress={handlePick}
            disabled={uploading}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel={pfpUri ? "Change your photo" : "Add a photo"}
            style={[styles.avatarRing, { borderColor: C.checkin }, !pfpUri && styles.dashed]}
          >
            {pfpUri ? (
              <Avatar uri={pfpUri} name={me?.name ?? undefined} size={AVATAR} radius={AVATAR / 2} color={getAvatarColor(me?.id)} />
            ) : (
              <View style={[styles.emptyAvatar, { backgroundColor: C.card }]}>
                {uploading ? <ActivityIndicator color={C.txt} /> : <Camera size={30} color={C.txt2} strokeWidth={1.8} />}
              </View>
            )}
          </TouchableOpacity>
          <View style={[styles.fab, { backgroundColor: C.checkin, borderColor: C.bg }]} pointerEvents="none">
            <Pencil size={14} color={C.onCheckin} strokeWidth={2.4} />
          </View>
          <Text style={[styles.avatarHint, { color: C.txt2 }]}>{pfpUri ? "Tap to change" : "Add a photo"}</Text>
        </View>

        <View style={styles.sectionRow}>
          <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
          <Text style={[styles.sectionTitle, { color: C.txt }]}>What brings you here?</Text>
        </View>
        <View style={styles.pills}>
          {USER_TYPES.map((t) => {
            const selected = userType === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setUserType(selected ? null : t)}
                activeOpacity={0.82}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                style={[
                  styles.pill,
                  selected ? { backgroundColor: C.checkin, borderColor: C.checkin } : [styles.dashed, { borderColor: C.border2 }],
                ]}
              >
                <Text style={[styles.pillText, { color: selected ? C.onCheckin : C.txt }]}>{t}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <LabeledInput
          label="Bio"
          value={bio}
          onChangeText={setBio}
          placeholder="What do you care about?"
          multiline
          maxLength={BIO_MAX}
          focusColor={C.checkin}
          containerStyle={styles.bio}
        />
        <Text style={[styles.counter, { color: C.txt3 }]}>{bio.length}/{BIO_MAX}</Text>

        {error ? (
          <View style={[styles.errorBox, { borderColor: C.danger }]}>
            <Text style={[styles.errorText, { color: C.danger }]}>{error}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          onPress={handleContinue}
          disabled={busy}
          activeOpacity={0.82}
          accessibilityRole="button"
          style={[styles.primaryBtn, { backgroundColor: C.checkin }, busy && styles.dim]}
        >
          {saving ? (
            <ActivityIndicator color={C.onCheckin} />
          ) : (
            <Text style={[styles.primaryText, { color: C.onCheckin }]}>Continue</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => router.push("/(auth)/setup/location")}
          disabled={saving}
          activeOpacity={0.82}
          accessibilityRole="button"
          style={styles.skipBtn}
        >
          <Text style={[styles.skipText, { color: C.txt2 }]}>Skip for now</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 14 },
  steps: { flexDirection: "row", gap: 6, marginHorizontal: 4 },
  step: { flex: 1, height: 4, borderRadius: 2 },
  stepLabel: { fontFamily: "Roobert-SemiBold", fontSize: 13, marginTop: 10, marginHorizontal: 4 },
  heading: { fontFamily: "Roobert-Bold", fontSize: 32, letterSpacing: -1.2, marginTop: 20, marginHorizontal: 4 },
  sub: { fontFamily: "Roobert-Medium", fontSize: 15, lineHeight: 21, marginTop: 6, marginHorizontal: 4 },
  avatarSection: { alignItems: "center", marginTop: 26 },
  avatarRing: { padding: 4, borderRadius: AVATAR / 2 + 7, borderWidth: 3 },
  dashed: { borderStyle: "dashed" },
  emptyAvatar: { width: AVATAR, height: AVATAR, borderRadius: AVATAR / 2, alignItems: "center", justifyContent: "center" },
  fab: {
    position: "absolute",
    top: AVATAR - 20,
    left: "50%",
    marginLeft: AVATAR / 2 - 22,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarHint: { fontFamily: "Roobert-SemiBold", fontSize: 13, marginTop: 10 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 4, marginTop: 28, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  pills: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 22 },
  pill: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 3,
    justifyContent: "center",
  },
  pillText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  bio: { marginBottom: 6 },
  counter: { fontFamily: "Roobert-Medium", fontSize: 12, textAlign: "right", marginRight: 6, marginBottom: 16 },
  errorBox: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 14, paddingVertical: 11, marginBottom: 12 },
  errorText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  primaryBtn: { height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center" },
  primaryText: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  dim: { opacity: 0.4 },
  skipBtn: { height: 46, alignItems: "center", justifyContent: "center", marginTop: 4 },
  skipText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
});
