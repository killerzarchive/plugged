import { CREATE_BUSINESS, CREATE_CAUSE_TAG } from "@/app/apollo/mutations/app";
import { ALL_BUSINESSES, CAUSE_TAGS } from "@/app/apollo/queries/general";
import { LabeledInput } from "@/components/ui/LabeledInput";
import { CANONICAL_CATEGORIES } from "@/constants/businessCategories";
import { allCauseTagGroups, CauseTagGroup } from "@/constants/causeTagGroups";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { formatTagLabel, sanitizeTagInput } from "@/lib/tagName";
import { pickBusinessImage, uploadBusinessImage } from "@/lib/uploadBusinessImage";
import { useMutation, useQuery } from "@apollo/client/react";
import * as ExpoLocation from "expo-location";
import { router, useLocalSearchParams } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { ArrowLeft, ImagePlus, MapPin, Pencil, Plus, X } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface CreatedBusiness {
  createBusiness: { id: string };
}

/**
 * Add a business that isn't on Plugged yet. Reached from the check-in flow
 * ("Can't find it?") and the map. With `?returnTo=checkin` it sends the user
 * straight back to check in at the business they just added.
 */
/** Only these groups take new tags; Ownership, Offerings and Community are a fixed list on the server. */
const OPEN_CAUSE_GROUPS: CauseTagGroup[] = ["PRACTICES", "SUPPORTS"];

export default function AddBusinessScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ name?: string; returnTo?: string }>();

  const [name, setName] = React.useState(typeof params.name === "string" ? params.name : "");
  const [description, setDescription] = React.useState("");
  const [type, setType] = React.useState<string[]>([]);
  const [customType, setCustomType] = React.useState("");
  const [selectedCauseTagIds, setSelectedCauseTagIds] = React.useState<string[]>([]);
  const { data: causeTagsData } = useQuery<{ causeTags: { id: string; name: string; icon?: string; group: CauseTagGroup }[] }>(CAUSE_TAGS, {
    // Always ask the server too, so newly added official tags show up.
    fetchPolicy: "cache-and-network",
  });
  const causeTagOptions = React.useMemo(() => causeTagsData?.causeTags ?? [], [causeTagsData]);
  // All 5 groups, even ones with no tags yet, so an empty Practices or
  // Causes group still shows up with just an "Add tag" button.
  const tagsByGroup = React.useMemo(
    () => allCauseTagGroups().map((g) => ({ ...g, tags: causeTagOptions.filter((t) => t.group === g.group) })),
    [causeTagOptions],
  );
  const [addingTagToGroup, setAddingTagToGroup] = React.useState<CauseTagGroup | null>(null);
  const [newTagName, setNewTagName] = React.useState("");
  const [createCauseTag, { loading: creatingCauseTag }] = useMutation<{ createCauseTag: { id: string } }>(
    CREATE_CAUSE_TAG,
    { refetchQueries: [{ query: CAUSE_TAGS }] },
  );

  const handleCreateCauseTag = React.useCallback(
    async (group: CauseTagGroup) => {
      const tagName = sanitizeTagInput(newTagName.trim());
      if (!tagName) return;
      try {
        const { data } = await createCauseTag({ variables: { name: tagName, group } });
        const created = data?.createCauseTag;
        if (created?.id) {
          setSelectedCauseTagIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
        }
      } catch {
        Alert.alert("Couldn't add tag", "Please try again.");
      } finally {
        setNewTagName("");
        setAddingTagToGroup(null);
      }
    },
    [newTagName, createCauseTag],
  );
  const [site, setSite] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [number, setNumber] = React.useState("");
  const [imageUrl, setImageUrl] = React.useState<string | null>(null);
  const [pickingImage, setPickingImage] = React.useState(false);
  const [addressLine, setAddressLine] = React.useState("");
  const [city, setCity] = React.useState("");
  const [region, setRegion] = React.useState("");
  const [postalCode, setPostalCode] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [createBusiness] = useMutation<CreatedBusiness>(CREATE_BUSINESS, {
    refetchQueries: [{ query: ALL_BUSINESSES }],
  });

  const composedAddress = React.useMemo(
    () =>
      [addressLine, city, region, postalCode, country]
        .map((p) => p.trim())
        .filter(Boolean)
        .join(", "),
    [addressLine, city, region, postalCode, country],
  );

  const pickBusinessAvatar = React.useCallback(async () => {
    try {
      setPickingImage(true);
      const uri = await pickBusinessImage();
      if (!uri) return;
      const userId = (await SecureStore.getItemAsync("userId")) || "anonymous";
      const uploaded = await uploadBusinessImage(userId, uri);
      setImageUrl(uploaded.publicUrl);
    } catch (e) {
      Alert.alert("Image upload failed", e instanceof Error ? e.message : String(e));
    } finally {
      setPickingImage(false);
    }
  }, []);

  const submitBusiness = async () => {
    if (!name.trim()) {
      Alert.alert("Name required");
      return;
    }
    if (!composedAddress.trim()) {
      Alert.alert("Address required");
      return;
    }
    setSaving(true);
    try {
      // Real coordinates matter: check-ins are only accepted near the
      // business, so geocode the address up front.
      const geo = await ExpoLocation.geocodeAsync(composedAddress).catch(() => []);
      const point = geo[0];
      if (!point) {
        Alert.alert("Address not found", "Check the street, city and state, then try again.");
        return;
      }
      const data: Record<string, unknown> = {
        name: name.trim(),
        description: description.trim() || undefined,
        type: type.length ? type : undefined,
        site: site.trim() || undefined,
        email: email.trim() || undefined,
        number: number.trim() || undefined,
        location: { address: composedAddress, latitude: point.latitude, longitude: point.longitude },
        causeTagIds: selectedCauseTagIds.length ? selectedCauseTagIds.map((id) => parseInt(id, 10)) : undefined,
        avatar: imageUrl ?? undefined,
      };
      Object.keys(data).forEach((k) => data[k] === undefined && delete data[k]);
      const { data: res } = await createBusiness({ variables: { data } });
      const newId = res?.createBusiness?.id;
      if (params.returnTo === "checkin" && newId) {
        router.dismissTo({ pathname: "/checkin", params: { businessId: String(newId) } });
      } else if (newId) {
        router.replace(`/business/${newId}`);
      } else {
        router.back();
      }
    } catch (e) {
      Alert.alert("Couldn't add business", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };
  const creatingBusiness = saving;

  const fromCheckin = params.returnTo === "checkin";
  const addCustomType = () => {
    const val = customType.trim();
    if (val && !type.includes(val)) setType((prev) => [...prev, val]);
    setCustomType("");
  };

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          style={[styles.circleBtn, { borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: C.txt }]}>add a business</Text>
          <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />
        </View>
        <View style={styles.circleSpacer} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root}>
        <ScrollView
          style={styles.root}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Picture: round, like business pictures everywhere else. */}
          <View style={styles.photoWrap}>
            <TouchableOpacity
              onPress={pickBusinessAvatar}
              disabled={pickingImage}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={imageUrl ? "Change the picture" : "Add a picture"}
              style={[styles.photo, { backgroundColor: C.card, borderColor: C.border }]}
            >
              {pickingImage ? (
                <ActivityIndicator color={C.txt} />
              ) : imageUrl ? (
                <Image source={{ uri: imageUrl }} style={styles.photoImg} resizeMode="cover" />
              ) : (
                <ImagePlus size={28} color={C.txt2} strokeWidth={1.6} />
              )}
            </TouchableOpacity>
            {imageUrl && !pickingImage ? (
              <View style={[styles.photoFab, { backgroundColor: C.accent, borderColor: C.bg }]} pointerEvents="none">
                <Pencil size={13} color={C.accentInv} strokeWidth={2.4} />
              </View>
            ) : null}
            <Text style={[styles.photoHint, { color: C.txt2 }]}>{imageUrl ? "Tap to change" : "Add a picture"}</Text>
          </View>

          <SectionTitle title="Details" />
          <View style={styles.section}>
            <LabeledInput label="Name" value={name} onChangeText={setName} placeholder="Business name" />
            <LabeledInput
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="What is this business?"
              multiline
            />
          </View>

          {/* Category: what kind of business this is, so people can find it. Multi-select. */}
          <SectionTitle title="Category" />
          <View style={styles.section}>
            <View style={styles.pillRow}>
              {CANONICAL_CATEGORIES.map((tag) => {
                const active = type.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    onPress={() => setType((prev) => (active ? prev.filter((t) => t !== tag) : [...prev, tag]))}
                    activeOpacity={0.82}
                    accessibilityState={{ selected: active }}
                    style={[styles.pill, active ? { backgroundColor: C.accent, borderColor: C.accent } : { borderColor: C.border }]}
                  >
                    <Text style={[styles.pillText, { color: active ? C.accentInv : C.txt }]}>{tag}</Text>
                  </TouchableOpacity>
                );
              })}
              {type.filter((t) => !CANONICAL_CATEGORIES.includes(t)).map((tag) => (
                <TouchableOpacity
                  key={tag}
                  onPress={() => setType((prev) => prev.filter((t) => t !== tag))}
                  activeOpacity={0.82}
                  accessibilityLabel={`Remove ${tag}`}
                  style={[styles.pill, styles.pillWithIcon, { backgroundColor: C.accent, borderColor: C.accent }]}
                >
                  <Text style={[styles.pillText, { color: C.accentInv }]}>{tag}</Text>
                  <X size={12} color={C.accentInv} strokeWidth={2.6} />
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.inlineRow}>
              <TextInput
                value={customType}
                onChangeText={setCustomType}
                placeholder="Other category…"
                placeholderTextColor={C.txt3}
                style={[styles.inlineInput, { color: C.txt, backgroundColor: C.card }]}
                onSubmitEditing={addCustomType}
                returnKeyType="done"
              />
              <TouchableOpacity
                onPress={addCustomType}
                disabled={!customType.trim()}
                activeOpacity={0.82}
                style={[styles.inlineAddBtn, customType.trim() ? { backgroundColor: C.accent } : { borderColor: C.border, borderWidth: StyleSheet.hairlineWidth * 2 }]}
              >
                <Text style={[styles.pillText, { color: customType.trim() ? C.accentInv : C.txt3 }]}>Add</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Causes: so people who care about a cause can find this business.
              They start pending until the community confirms them. */}
          <SectionTitle title="Causes" />
          <View style={[styles.section, styles.causeGroups]}>
            {tagsByGroup.map(({ group, label, tags }) => (
              <View key={group}>
                <Text style={[styles.groupLabel, { color: C.txt2 }]}>{label}</Text>
                <View style={styles.pillRow}>
                  {tags.map((tag) => {
                    const active = selectedCauseTagIds.includes(tag.id);
                    return (
                      <TouchableOpacity
                        key={tag.id}
                        onPress={() =>
                          setSelectedCauseTagIds((prev) => (active ? prev.filter((id) => id !== tag.id) : [...prev, tag.id]))
                        }
                        activeOpacity={0.82}
                        accessibilityState={{ selected: active }}
                        style={[styles.pill, active ? { backgroundColor: C.accent, borderColor: C.accent } : { borderColor: C.border }]}
                      >
                        <Text style={[styles.pillText, { color: active ? C.accentInv : C.txt }]}>#{formatTagLabel(tag.name)}</Text>
                      </TouchableOpacity>
                    );
                  })}

                  {!OPEN_CAUSE_GROUPS.includes(group) ? null : addingTagToGroup === group ? (
                    <View style={[styles.inlineRow, styles.fullWidth]}>
                      <TextInput
                        value={newTagName}
                        onChangeText={(text) => setNewTagName(sanitizeTagInput(text))}
                        placeholder={`New ${label.toLowerCase()} tag…`}
                        placeholderTextColor={C.txt3}
                        autoFocus
                        onSubmitEditing={() => handleCreateCauseTag(group)}
                        style={[styles.inlineInput, { color: C.txt, backgroundColor: C.card }]}
                      />
                      <TouchableOpacity
                        onPress={() => handleCreateCauseTag(group)}
                        disabled={!newTagName.trim() || creatingCauseTag}
                        activeOpacity={0.82}
                        style={[styles.inlineAddBtn, newTagName.trim() ? { backgroundColor: C.accent } : { borderColor: C.border, borderWidth: StyleSheet.hairlineWidth * 2 }]}
                      >
                        {creatingCauseTag ? (
                          <ActivityIndicator size="small" color={C.accentInv} />
                        ) : (
                          <Text style={[styles.pillText, { color: newTagName.trim() ? C.accentInv : C.txt3 }]}>Add</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <TouchableOpacity
                      onPress={() => {
                        setAddingTagToGroup(group);
                        setNewTagName("");
                      }}
                      activeOpacity={0.82}
                      style={[styles.pill, styles.pillWithIcon, styles.dashed, { borderColor: C.border }]}
                    >
                      <Plus size={12} color={C.txt2} strokeWidth={2.4} />
                      <Text style={[styles.pillText, { color: C.txt2 }]}>New tag</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ))}
            {selectedCauseTagIds.length > 0 && (
              <Text style={[styles.hintText, { color: C.txt3 }]}>Causes start pending until the community confirms them.</Text>
            )}
          </View>

          <SectionTitle title="Contact" />
          <View style={styles.section}>
            <LabeledInput label="Phone" value={number} onChangeText={setNumber} placeholder="123-456-7890" keyboardType="phone-pad" />
            <View style={styles.fieldRow}>
              <LabeledInput
                label="Link"
                value={site}
                onChangeText={setSite}
                placeholder="example.com"
                autoCapitalize="none"
                containerStyle={styles.fieldHalf}
              />
              <LabeledInput
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="hello@example.com"
                autoCapitalize="none"
                keyboardType="email-address"
                containerStyle={styles.fieldHalf}
              />
            </View>
          </View>

          {/* Location: geocoded on save, since check-ins are only accepted nearby. */}
          <SectionTitle title="Location" />
          <View style={styles.section}>
            <LabeledInput label="Address" value={addressLine} onChangeText={setAddressLine} placeholder="123 Main St" />
            <View style={styles.fieldRow}>
              <LabeledInput label="City" value={city} onChangeText={setCity} placeholder="City" containerStyle={styles.fieldHalf} />
              <LabeledInput label="State" value={region} onChangeText={setRegion} placeholder="State" containerStyle={styles.fieldHalf} />
            </View>
            <View style={styles.fieldRow}>
              <LabeledInput
                label="Postal code"
                value={postalCode}
                onChangeText={setPostalCode}
                placeholder="12345"
                keyboardType="number-pad"
                containerStyle={styles.fieldHalf}
              />
              <LabeledInput label="Country" value={country} onChangeText={setCountry} placeholder="USA" containerStyle={styles.fieldHalf} />
            </View>
            {composedAddress ? (
              <View style={[styles.addressPreview, { borderColor: C.border }]}>
                <MapPin size={14} color={C.txt2} strokeWidth={2} />
                <Text style={[styles.addressPreviewText, { color: C.txt2 }]} numberOfLines={2}>{composedAddress}</Text>
              </View>
            ) : null}

            {/* From check-in this goes straight on to checking in, so it's the blue check-in pill. */}
            <TouchableOpacity
              onPress={submitBusiness}
              disabled={creatingBusiness}
              activeOpacity={0.82}
              accessibilityRole="button"
              style={[
                styles.primaryBtn,
                { backgroundColor: fromCheckin ? C.checkin : C.accent, opacity: creatingBusiness ? 0.6 : 1 },
              ]}
            >
              {creatingBusiness ? (
                <ActivityIndicator color={fromCheckin ? C.onCheckin : C.accentInv} />
              ) : (
                <Text style={[styles.primaryBtnText, { color: fromCheckin ? C.onCheckin : C.accentInv }]}>
                  {fromCheckin ? "Add and check in" : "Add business"}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

/** A section title with the blue dot, as on Profile and the business page. */
function SectionTitle({ title }: { title: string }) {
  const C = useColors();
  return (
    <View style={styles.sectionRow}>
      <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
      <Text style={[styles.sectionTitle, { color: C.txt }]}>{title}</Text>
    </View>
  );
}

const PHOTO = 108;

const styles = StyleSheet.create({
  root: { flex: 1 },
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
  circleSpacer: { width: 40 },
  titleWrap: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 1 },
  title: { fontFamily: "Roobert-Heavy", fontSize: 25, letterSpacing: -1.4 },
  titleDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  photoWrap: { alignItems: "center", marginTop: 8 },
  photo: {
    width: PHOTO,
    height: PHOTO,
    borderRadius: PHOTO / 2,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderStyle: "dashed",
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  photoImg: { width: PHOTO, height: PHOTO },
  photoFab: {
    position: "absolute",
    top: PHOTO - 30,
    left: "50%",
    marginLeft: PHOTO / 2 - 30,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  photoHint: { fontFamily: "Roobert-SemiBold", fontSize: 13, marginTop: 10 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 18, marginTop: 26, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  section: { paddingHorizontal: 14 },
  causeGroups: { gap: 14 },
  groupLabel: { fontFamily: "Roobert-SemiBold", fontSize: 13, marginBottom: 8, marginLeft: 4 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  pill: {
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth * 2,
    justifyContent: "center",
  },
  pillWithIcon: { flexDirection: "row", alignItems: "center", gap: 6 },
  dashed: { borderStyle: "dashed" },
  pillText: { fontFamily: "Roobert-SemiBold", fontSize: 13, letterSpacing: -0.1 },
  inlineRow: { flexDirection: "row", gap: 8, marginTop: 10 },
  fullWidth: { width: "100%" },
  inlineInput: { flex: 1, height: 42, borderRadius: 21, paddingHorizontal: 16, fontFamily: "Roobert-Medium", fontSize: 14 },
  inlineAddBtn: { height: 42, paddingHorizontal: 18, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  hintText: { fontFamily: "Roobert-Medium", fontSize: 12, marginLeft: 4 },
  fieldRow: { flexDirection: "row", gap: 8 },
  fieldHalf: { flex: 1 },
  addressPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth * 2,
    marginBottom: 16,
  },
  addressPreviewText: { flex: 1, fontFamily: "Roobert-Medium", fontSize: 13 },
  primaryBtn: { height: layout.btnHeight, borderRadius: layout.btnHeight / 2, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { fontFamily: "Roobert-Bold", fontSize: 15, letterSpacing: -0.3 },
});
