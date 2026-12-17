import { layout } from "@/constants/layout";
import { type } from "@/constants/typography";
import { useColors } from "@/contexts/theme";
import { useMutation, useQuery } from "@apollo/client/react";
import { Image } from "expo-image";
import { router } from "expo-router";
import React from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  ScrollView,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { pickImage, uploadPfp } from "../../../lib/uploadPfp";
import { PFP_MUTATION } from "../../apollo/mutations/app";
import { ME_QUERY } from "../../apollo/queries/general";

interface MeData {
  me: { id: string; name?: string | null; pfp?: string | null; bio?: string | null } | null;
}

export default function ProfileSetupScreen() {
  const C = useColors();
  const { data: meData } = useQuery<MeData>(ME_QUERY);
  const [bio, setBio] = React.useState("");
  const [pfpUri, setPfpUri] = React.useState<string | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState("");

  const [updateProfile] = useMutation(PFP_MUTATION);

  const handlePickImage = React.useCallback(async () => {
    try {
      setUploading(true);
      setError("");
      const uri = await pickImage();
      if (uri) {
        setPfpUri(uri);
      }
    } catch (e) {
      setError("Failed to pick image");
      console.warn("Image picker error:", e);
    } finally {
      setUploading(false);
    }
  }, []);

  const handleSave = React.useCallback(async () => {
    try {
      setSaving(true);
      setError("");

      const updates: { bio?: string; pfp?: string } = {};
      const userId = meData?.me?.id;

      if (!userId) {
        throw new Error("User ID not found");
      }

      // Upload profile picture using Supabase if selected
      const uploadPromise = pfpUri ? uploadPfp(userId, pfpUri) : null;

      // Add bio if provided
      if (bio.trim()) {
        updates.bio = bio.trim();
      }

      // Wait for upload to complete
      if (uploadPromise) {
        const { publicUrl } = await uploadPromise;
        updates.pfp = publicUrl;
      }

      // Only call mutation if there are updates
      if (Object.keys(updates).length > 0) {
        await updateProfile({ variables: { data: updates } });
      }

      // Proceed to location setup next (do not mark onboarding complete until location saved)
      router.push("/(auth)/setup/location");
    } catch (e) {
      setError("Failed to save profile");
      console.warn("Save profile error:", e);
      setSaving(false);
    }
  }, [pfpUri, bio, meData?.me?.id, updateProfile]);

  const handleSkip = React.useCallback(() => {
    router.push("/(auth)/setup/location");
  }, []);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingTop: 24, paddingBottom: 32, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ flex: 1 }}>
            <Text style={{ ...type.h1, color: C.txt, marginBottom: 6 }}>
              Complete your profile
            </Text>
            <Text style={{ ...type.body, color: C.txt2, marginBottom: 28 }}>
              Add a profile picture and bio to help others get to know you.
            </Text>

            {error ? (
              <View style={{ backgroundColor: C.bg3, borderRadius: 12, padding: 12, marginBottom: 16 }}>
                <Text style={{ color: C.danger, fontFamily: "Roobert-Medium", fontSize: 13 }}>{error}</Text>
              </View>
            ) : null}

            {/* Profile Picture Section */}
            <View style={{ alignItems: "center", marginBottom: 32 }}>
              <TouchableOpacity
                onPress={handlePickImage}
                disabled={uploading}
                style={[{ marginBottom: 12 }, C.elevation2]}
              >
                {pfpUri ? (
                  <Image
                    source={{ uri: pfpUri }}
                    style={{ height: 128, width: 128, borderRadius: 64 }}
                  />
                ) : (
                  <View
                    style={{
                      height: 128, width: 128, borderRadius: 64,
                      backgroundColor: C.bg2,
                      alignItems: "center", justifyContent: "center",
                    }}
                  >
                    {uploading ? (
                      <ActivityIndicator color={C.accent} />
                    ) : (
                      <Text style={{ color: C.txt3, fontSize: 40, fontFamily: "Roobert-Light" }}>+</Text>
                    )}
                  </View>
                )}
              </TouchableOpacity>
              <TouchableOpacity onPress={handlePickImage} disabled={uploading}>
                <Text style={{ color: C.accent, fontFamily: "Roobert-SemiBold", fontSize: 14 }}>
                  {pfpUri ? "Change photo" : "Add profile picture"}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Bio Section */}
            <View style={{ marginBottom: 28 }}>
              <Text style={{ ...type.label, color: C.txt2, marginBottom: 8, textTransform: "uppercase" }}>Bio</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                placeholder="Tell us about yourself..."
                placeholderTextColor={C.txt3}
                style={{
                  color: C.txt,
                  borderRadius: layout.inputRadius,
                  paddingHorizontal: 16, paddingVertical: 14,
                  backgroundColor: C.input,
                  minHeight: 96,
                  fontFamily: "Roobert-Regular",
                  fontSize: 14,
                }}
                multiline
                maxLength={160}
                textAlignVertical="top"
              />
              <Text style={{ color: C.txt3, fontSize: 11, marginTop: 6, textAlign: "right", fontFamily: "Roobert-Regular" }}>
                {bio.length}/160
              </Text>
            </View>

            {/* Action Buttons */}
            <View style={{ marginTop: "auto", gap: 12 }}>
              <TouchableOpacity
                onPress={handleSave}
                disabled={saving || uploading}
                style={[
                  {
                    backgroundColor: C.accent,
                    borderRadius: layout.btnRadius,
                    height: layout.btnHeight,
                    alignItems: "center", justifyContent: "center",
                    opacity: saving || uploading ? 0.5 : 1,
                  },
                  C.elevation1,
                ]}
              >
                {saving ? (
                  <ActivityIndicator color={C.accentInv} />
                ) : (
                  <Text style={{ color: C.accentInv, fontFamily: "Roobert-Bold", fontSize: 15 }}>
                    Continue
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleSkip}
                disabled={saving || uploading}
                style={{ paddingVertical: 12, alignItems: "center" }}
              >
                <Text style={{ color: C.txt2, fontFamily: "Roobert-SemiBold", fontSize: 14 }}>Skip for now</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
