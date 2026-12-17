import { LabeledInput } from "@/components/ui/LabeledInput";
import { layout } from "@/constants/layout";
import { type } from "@/constants/typography";
import { useColors } from "@/contexts/theme";
import { useMutation } from "@apollo/client/react";
import { router } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  Image,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { pickImage, uploadPfp } from "../../../lib/uploadPfp";
import { PFP_MUTATION } from "../../apollo/mutations/app";
import { ME_QUERY } from "../../apollo/queries/general";

const USER_TYPES = [
  "Student",
  "Tourist",
  "Influencer",
  "Serial Traveler",
  "Creator",
  "Local Business",
  "Other",
];

export default function MoreInfoScreen() {
  const C = useColors();
  const [pfpUri, setPfpUri] = React.useState<string | null>(null);
  const [bio, setBio] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [userType, setUserType] = React.useState<string | null>(null);

  const [updateProfile] = useMutation(PFP_MUTATION, {
    refetchQueries: [{ query: ME_QUERY }],
  });

  const handlePick = React.useCallback(async () => {
    try {
      setUploading(true);
      const uri = await pickImage();
      if (uri) setPfpUri(uri);
    } catch (e) {
      console.warn("Failed to pick image", e);
    } finally {
      setUploading(false);
    }
  }, []);

  const handleContinue = React.useCallback(async () => {
    try {
      setSaving(true);
      const updates: any = {};
      if (bio.trim()) updates.bio = bio.trim();
      if (userType) updates.type = userType;
      if (pfpUri) {
        let uid = "anonymous";
        try {
          const SecureStore = await import("expo-secure-store");
          const storedUserId = await SecureStore.getItemAsync("userId");
          if (storedUserId) uid = storedUserId;
        } catch {}
        try {
          const uploaded = await uploadPfp(uid, pfpUri);
          if (uploaded?.publicUrl) updates.pfp = uploaded.publicUrl;
        } catch (e) {
          console.warn("PFP upload failed", e);
        }
      }
      if (Object.keys(updates).length > 0) {
        await updateProfile({ variables: { data: updates } });
      }
      router.push("/(auth)/setup/location");
    } catch (e) {
      console.warn("Failed to save profile", e);
    } finally {
      setSaving(false);
    }
  }, [bio, pfpUri, updateProfile, userType]);

  const busy = saving || uploading;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingVertical: 24 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Progress indicator */}
        <View style={{ flexDirection: "row", gap: 6, marginBottom: 28 }}>
          <View style={{ height: 4, flex: 1, backgroundColor: C.accent, borderRadius: 2 }} />
          <View style={{ height: 4, flex: 1, backgroundColor: C.bg3, borderRadius: 2 }} />
        </View>

        <Text style={{ ...type.h1, color: C.txt, marginBottom: 8 }}>
          Set up your profile
        </Text>
        <Text style={{ ...type.body, color: C.txt2, marginBottom: 28 }}>
          Help your community know who you are.
        </Text>

        {/* Profile photo */}
        <TouchableOpacity
          onPress={handlePick}
          activeOpacity={0.8}
          style={{ alignItems: "center", marginBottom: 28 }}
        >
          {pfpUri ? (
            <View style={C.elevation1}>
              <Image source={{ uri: pfpUri }} style={{ width: 96, height: 96, borderRadius: 48 }} />
            </View>
          ) : (
            <View
              style={[{ width: 96, height: 96, borderRadius: 48, backgroundColor: C.bg2, alignItems: "center", justifyContent: "center" }, C.elevation1]}
            >
              {uploading ? (
                <ActivityIndicator color={C.txt} size="small" />
              ) : (
                <Text style={{ color: C.txt2, fontSize: 32, fontFamily: "Roobert-Light" }}>
                  +
                </Text>
              )}
            </View>
          )}
          <Text style={{ color: C.txt3, fontSize: 11, marginTop: 10, fontFamily: "Roobert-Medium" }}>
            {pfpUri ? "Tap to change" : "Add photo"}
          </Text>
        </TouchableOpacity>

        {/* User type */}
        <Text style={{ color: C.txt, marginBottom: 12, fontFamily: "Roobert-SemiBold", fontSize: 15 }}>
          What brings you here?
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
          {USER_TYPES.map((t) => {
            const selected = userType === t;
            return (
              <TouchableOpacity
                key={t}
                onPress={() => setUserType(selected ? null : t)}
                activeOpacity={0.8}
                style={{
                  paddingHorizontal: 16, paddingVertical: 9, borderRadius: layout.pillRadius,
                  backgroundColor: selected ? C.accent : C.card,
                }}
              >
                <Text
                  style={{
                    fontSize: 13,
                    color: selected ? C.accentInv : C.txt2,
                    fontFamily: "Roobert-SemiBold",
                  }}
                >
                  {t}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Bio */}
        <LabeledInput
          label="Bio"
          value={bio}
          onChangeText={setBio}
          placeholder="Tell people what you're about…"
          multiline
          numberOfLines={3}
          containerStyle={{ marginBottom: 32 }}
        />

        {/* CTA */}
        <TouchableOpacity
          onPress={handleContinue}
          disabled={busy}
          activeOpacity={0.85}
          style={[
            { width: "100%", backgroundColor: C.accent, paddingVertical: 16, borderRadius: layout.btnRadius, alignItems: "center", opacity: busy ? 0.4 : 1 },
            C.elevation1,
          ]}
        >
          {saving ? (
            <ActivityIndicator color={C.accentInv} size="small" />
          ) : (
            <Text style={{ color: C.accentInv, fontSize: 15, fontFamily: "Roobert-SemiBold" }}>
              Continue
            </Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push("/(auth)/setup/location")}
          activeOpacity={0.7}
          style={{ alignItems: "center", marginTop: 16 }}
        >
          <Text style={{ color: C.txt3, fontSize: 13, fontFamily: "Roobert-Medium" }}>
            Skip for now
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}
