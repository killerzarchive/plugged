import { PFP_MUTATION, UPDATE_LOCATION } from "@/app/apollo/mutations/app";
import { ME_QUERY } from "@/app/apollo/queries/general";
import { Avatar } from "@/components/ui/Avatar";
import { LabeledInput } from "@/components/ui/LabeledInput";
import { useColors } from "@/contexts/theme";
import { getAvatarColor } from "@/lib/avatarColor";
import { pickImage, uploadPfp } from "@/lib/uploadPfp";
import { useMutation, useQuery } from "@apollo/client/react";
import * as ExpoLocation from "expo-location";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { ArrowLeft, MapPin, Pencil } from "lucide-react-native";
import React, { useState } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";


interface MeData {
  me: {
    id: string;
    name: string;
    bio?: string;
    pfp?: string;
    location?: { latitude?: number; longitude?: number; address?: string };
  };
}

const BIO_MAX = 160;

export default function EditProfileScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { data: meData } = useQuery<MeData>(ME_QUERY);
  const me = meData?.me;

  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [address, setAddress] = useState("");
  const [pfpUri, setPfpUri] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Fill the form once, when your profile first arrives (React's "adjust state
  // while rendering" pattern, so later refetches don't wipe what you typed).
  const [filledFor, setFilledFor] = useState<string | null>(null);
  if (me && filledFor !== me.id) {
    setFilledFor(me.id);
    setName(me.name ?? "");
    setBio(me.bio ?? "");
    setAddress(me.location?.address ?? "");
  }

  const [updateProfile] = useMutation(PFP_MUTATION, {
    refetchQueries: [{ query: ME_QUERY }],
  });
  const [updateLocation] = useMutation(UPDATE_LOCATION, {
    refetchQueries: [{ query: ME_QUERY }],
  });

  const handlePickImage = async () => {
    try {
      setUploading(true);
      setError("");
      const uri = await pickImage();
      if (uri) setPfpUri(uri);
    } catch {
      setError("Failed to pick image");
    } finally {
      setUploading(false);
    }
  };

  const handleUseCurrentLocation = async () => {
    try {
      setLocating(true);
      setError("");
      const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setError("Location permission denied");
        return;
      }
      const pos = await ExpoLocation.getCurrentPositionAsync({});
      const [geo] = await ExpoLocation.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      const parts = [geo.name, geo.city, geo.region, geo.country].filter(Boolean);
      setAddress(parts.join(", "));
    } catch {
      setError("Failed to get location");
    } finally {
      setLocating(false);
    }
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      setError("");

      const profileUpdates: Record<string, string> = {};
      if (name.trim() && name.trim() !== me?.name) {
        profileUpdates.name = name.trim();
      }
      if (bio.trim() !== (me?.bio ?? "")) {
        profileUpdates.bio = bio.trim();
      }

      if (pfpUri && me?.id) {
        const { publicUrl } = await uploadPfp(me.id, pfpUri);
        profileUpdates.pfp = publicUrl;
      }

      if (Object.keys(profileUpdates).length > 0) {
        await updateProfile({ variables: { data: profileUpdates } });
      }

      if (address.trim() && address.trim() !== me?.location?.address) {
        const results = await ExpoLocation.geocodeAsync(address.trim());
        const loc = results?.[0];
        if (!loc) {
          setError("Couldn't find that location — try a city name");
          setSaving(false);
          return;
        }
        await updateLocation({
          variables: {
            latitude: loc.latitude,
            longitude: loc.longitude,
            address: address.trim(),
          },
        });
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch {
      setError("Failed to save changes");
      setSaving(false);
    }
  };

  const currentPfp = pfpUri ?? me?.pfp;

  return (
    <KeyboardAvoidingView
      style={[styles.root, { backgroundColor: C.bg }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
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
          <Text style={[styles.title, { color: C.txt }]}>edit profile</Text>
          <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />
        </View>
        <TouchableOpacity
          onPress={handleSave}
          activeOpacity={0.82}
          disabled={saving}
          accessibilityRole="button"
          style={[styles.saveBtn, { backgroundColor: C.accent }, saving && styles.dim]}
        >
          {saving ? (
            <ActivityIndicator color={C.accentInv} size="small" />
          ) : (
            <Text style={[styles.saveText, { color: C.accentInv }]}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        {error ? (
          <View style={[styles.errorBox, { borderColor: C.danger }]}>
            <Text style={[styles.errorText, { color: C.danger }]}>{error}</Text>
          </View>
        ) : null}

        {/* Round avatar with the same white pencil as on Profile. */}
        <View style={styles.avatarSection}>
          <TouchableOpacity
            onPress={handlePickImage}
            activeOpacity={0.82}
            disabled={uploading}
            accessibilityRole="button"
            accessibilityLabel="Change your photo"
            style={[styles.avatarRing, { borderColor: C.border }]}
          >
            <Avatar uri={currentPfp} name={me?.name} size={AVATAR} radius={AVATAR / 2} color={getAvatarColor(me?.id)} />
            {uploading ? (
              <View style={[styles.avatarBusy, { backgroundColor: C.shadow }]}>
                <ActivityIndicator color={C.txt} />
              </View>
            ) : null}
          </TouchableOpacity>
          <View style={[styles.editFab, { backgroundColor: C.accent, borderColor: C.bg }]} pointerEvents="none">
            <Pencil size={14} color={C.accentInv} strokeWidth={2.4} />
          </View>
          <Text style={[styles.avatarHint, { color: C.txt2 }]}>Tap to change photo</Text>
        </View>

        <LabeledInput
          label="Name"
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          autoCapitalize="words"
          returnKeyType="done"
          maxLength={50}
        />

        <LabeledInput
          label="Bio"
          value={bio}
          onChangeText={setBio}
          placeholder="A few words about you"
          multiline
          maxLength={BIO_MAX}
          containerStyle={styles.tight}
        />
        <Text style={[styles.counter, { color: C.txt3 }]}>{bio.length}/{BIO_MAX}</Text>

        <LabeledInput
          label="Location"
          value={address}
          onChangeText={setAddress}
          placeholder="Your city or address"
          returnKeyType="done"
          containerStyle={styles.tight}
        />
        <TouchableOpacity
          onPress={handleUseCurrentLocation}
          activeOpacity={0.82}
          disabled={locating}
          accessibilityRole="button"
          style={[styles.locatePill, { borderColor: C.border }]}
        >
          {locating ? (
            <ActivityIndicator color={C.txt} size="small" />
          ) : (
            <MapPin size={14} color={C.txt} strokeWidth={2} />
          )}
          <Text style={[styles.locateText, { color: C.txt }]}>{locating ? "Finding you…" : "Use current location"}</Text>
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const AVATAR = 96;

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 14 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  titleWrap: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 1 },
  title: { fontFamily: "Roobert-Heavy", fontSize: 25, letterSpacing: -1.4 },
  titleDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  saveBtn: { height: 36, minWidth: 68, paddingHorizontal: 18, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  saveText: { fontFamily: "Roobert-Bold", fontSize: 14, letterSpacing: -0.2 },
  dim: { opacity: 0.5 },
  errorBox: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 14, paddingVertical: 11, marginTop: 12 },
  errorText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  avatarSection: { alignItems: "center", paddingTop: 16, paddingBottom: 24 },
  avatarRing: { padding: 4, borderRadius: AVATAR / 2 + 7, borderWidth: 3 },
  avatarBusy: {
    position: "absolute",
    top: 4,
    left: 4,
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  editFab: {
    position: "absolute",
    top: 16 + AVATAR + 14 - 34,
    left: "50%",
    marginLeft: AVATAR / 2 - 22,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarHint: { fontFamily: "Roobert-SemiBold", fontSize: 13, marginTop: 12 },
  tight: { marginBottom: 6 },
  counter: { fontFamily: "Roobert-Medium", fontSize: 12, textAlign: "right", marginRight: 6, marginBottom: 14 },
  locatePill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 7,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth * 2,
    marginTop: 4,
  },
  locateText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
});
