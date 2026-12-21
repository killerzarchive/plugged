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
import { ArrowLeft, ImagePlus, MapPin, Plus } from "lucide-react-native";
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
  const { data: causeTagsData } = useQuery<{ causeTags: { id: string; name: string; icon?: string; group: CauseTagGroup }[] }>(CAUSE_TAGS);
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
        <Text style={[styles.headerTitle, { color: C.txt }]}>Add a business</Text>
        <View style={styles.backBtn} />
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.root}>
        <ScrollView
          style={styles.root}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingTop: 16, paddingBottom: insets.bottom + 40 }}
          keyboardShouldPersistTaps="handled"
        >
            <View style={styles.section}>
              {/* Avatar / cover image picker */}
              <TouchableOpacity
                onPress={pickBusinessAvatar}
                disabled={pickingImage}
                activeOpacity={0.85}
                style={[styles.mediaBox, { backgroundColor: C.card2, borderColor: C.border }]}
              >
                {pickingImage ? (
                  <View style={styles.mediaOverlayCenter}>
                    <ActivityIndicator color={C.txt} />
                  </View>
                ) : imageUrl ? (
                  <>
                    <Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    <View style={[styles.mediaOverlayCenter, { backgroundColor: "rgba(0,0,0,0.4)" }]}>
                      <ImagePlus size={22} color="#fff" strokeWidth={1.8} />
                      <Text style={styles.mediaOverlayText}>Tap to change image</Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.mediaEmpty}>
                    <ImagePlus size={26} color={C.txt3} strokeWidth={1.6} />
                    <Text style={[styles.mediaEmptyText, { color: C.txt3 }]}>Tap to add avatar image</Text>
                  </View>
                )}
              </TouchableOpacity>

              <LabeledInput label="Name" value={name} onChangeText={setName} placeholder="Business name" />
              <LabeledInput
                label="Description"
                value={description}
                onChangeText={setDescription}
                placeholder="What is this business?"
                multiline
                style={{ height: 70, textAlignVertical: "top", paddingTop: 12 }}
              />

              {/* Category pills — what kind of business this is, so people
                  interested in that category can find it. Multi-select. */}
              <View style={{ marginBottom: layout.gap.md }}>
                <Text style={styles.fieldLabel}>Category</Text>
                <View style={styles.pillRow}>
                  {CANONICAL_CATEGORIES.map((tag) => {
                    const active = type.includes(tag);
                    return (
                      <TouchableOpacity
                        key={tag}
                        onPress={() => setType((prev) => (active ? prev.filter((t) => t !== tag) : [...prev, tag]))}
                        activeOpacity={0.82}
                        style={[styles.pill, { backgroundColor: active ? C.accent : C.card, borderColor: active ? C.accent : C.border }]}
                      >
                        <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: active ? C.accentInv : C.txt }}>
                          {tag}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  {type.filter((t) => !CANONICAL_CATEGORIES.includes(t)).map((tag) => (
                    <TouchableOpacity
                      key={tag}
                      onPress={() => setType((prev) => prev.filter((t) => t !== tag))}
                      activeOpacity={0.82}
                      style={[styles.pill, { backgroundColor: C.accent, borderColor: C.accent }]}
                    >
                      <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: C.accentInv }}>
                        {tag} ✕
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={styles.inlineRow}>
                  <TextInput
                    value={customType}
                    onChangeText={setCustomType}
                    placeholder="Other category…"
                    placeholderTextColor={C.txt3}
                    style={[styles.inlineInput, { borderColor: C.inputBorder, color: C.txt, backgroundColor: C.input }]}
                    onSubmitEditing={() => {
                      const val = customType.trim();
                      if (val && !type.includes(val)) setType((prev) => [...prev, val]);
                      setCustomType("");
                    }}
                    returnKeyType="done"
                  />
                  <TouchableOpacity
                    onPress={() => {
                      const val = customType.trim();
                      if (val && !type.includes(val)) setType((prev) => [...prev, val]);
                      setCustomType("");
                    }}
                    disabled={!customType.trim()}
                    activeOpacity={0.82}
                    style={[
                      styles.inlineAddBtn,
                      { backgroundColor: customType.trim() ? C.accent : C.card, borderColor: customType.trim() ? C.accent : C.border },
                    ]}
                  >
                    <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: customType.trim() ? C.accentInv : C.txt3 }}>
                      Add
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Cause tags — so people who care about a cause can find this
                  business. Self-added, so they start pending community
                  confirmation just like tags added after the fact. */}
              <View style={{ marginBottom: layout.gap.md, gap: 10 }}>
                <Text style={styles.fieldLabel}>Causes this business supports</Text>
                {tagsByGroup.map(({ group, label, tags }) => (
                  <View key={group}>
                    <Text style={[styles.groupLabel, { color: C.txt3 }]}>{label}</Text>
                    <View style={styles.pillRow}>
                      {tags.map((tag) => {
                        const active = selectedCauseTagIds.includes(tag.id);
                        return (
                          <TouchableOpacity
                            key={tag.id}
                            onPress={() =>
                              setSelectedCauseTagIds((prev) =>
                                active ? prev.filter((id) => id !== tag.id) : [...prev, tag.id],
                              )
                            }
                            activeOpacity={0.82}
                            style={[styles.pill, { backgroundColor: active ? C.accent : C.card, borderColor: active ? C.accent : C.border }]}
                          >
                            <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: active ? C.accentInv : C.txt }}>
                              {formatTagLabel(tag.name)}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}

                      {!OPEN_CAUSE_GROUPS.includes(group) ? null : addingTagToGroup === group ? (
                        <View style={styles.inlineRow}>
                          <TextInput
                            value={newTagName}
                            onChangeText={(text) => setNewTagName(sanitizeTagInput(text))}
                            placeholder={`New ${label.toLowerCase()} tag…`}
                            placeholderTextColor={C.txt3}
                            autoFocus
                            onSubmitEditing={() => handleCreateCauseTag(group)}
                            style={[styles.inlineInput, { minWidth: 140, borderColor: C.inputBorder, color: C.txt, backgroundColor: C.input }]}
                          />
                          <TouchableOpacity
                            onPress={() => handleCreateCauseTag(group)}
                            disabled={!newTagName.trim() || creatingCauseTag}
                            activeOpacity={0.82}
                            style={[
                              styles.inlineAddBtn,
                              { backgroundColor: newTagName.trim() ? C.accent : C.card, borderColor: newTagName.trim() ? C.accent : C.border },
                            ]}
                          >
                            {creatingCauseTag ? (
                              <ActivityIndicator size="small" color={C.accentInv} />
                            ) : (
                              <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: newTagName.trim() ? C.accentInv : C.txt3 }}>
                                Add
                              </Text>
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
                          style={[styles.dashedPill, { borderColor: C.border }]}
                        >
                          <Plus size={12} color={C.txt3} strokeWidth={2.2} />
                          <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: C.txt3 }}>
                            Add tag
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))}
                {selectedCauseTagIds.length > 0 && (
                  <Text style={[styles.hintText, { color: C.txt3 }]}>
                    New tags start pending until the community confirms them.
                  </Text>
                )}
              </View>

              {/* Contact */}
              <LabeledInput
                label="Phone"
                value={number}
                onChangeText={setNumber}
                placeholder="123-456-7890"
                keyboardType="phone-pad"
              />
              <View style={styles.fieldRow}>
                <LabeledInput
                  label="Link"
                  value={site}
                  onChangeText={setSite}
                  placeholder="Example.com"
                  autoCapitalize="none"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
                <LabeledInput
                  label="Email"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="contact@gmail.com"
                  autoCapitalize="none"
                  keyboardType="email-address"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
              </View>
              <View style={{ height: layout.gap.md }} />

              {/* Location */}
              <LabeledInput label="Address" value={addressLine} onChangeText={setAddressLine} placeholder="123 Main St" />
              <View style={styles.fieldRow}>
                <LabeledInput
                  label="City"
                  value={city}
                  onChangeText={setCity}
                  placeholder="City"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
                <LabeledInput
                  label="State"
                  value={region}
                  onChangeText={setRegion}
                  placeholder="State"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
              </View>
              <View style={{ height: layout.gap.md }} />
              <View style={styles.fieldRow}>
                <LabeledInput
                  label="Postal code"
                  value={postalCode}
                  onChangeText={setPostalCode}
                  placeholder="12345"
                  keyboardType="number-pad"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
                <LabeledInput
                  label="Country"
                  value={country}
                  onChangeText={setCountry}
                  placeholder="USA"
                  containerStyle={{ flex: 1, marginBottom: 0 }}
                />
              </View>

              {composedAddress ? (
                <View style={styles.addressPreviewRow}>
                  <MapPin size={12} color={C.txt3} />
                  <Text style={[styles.addressPreviewText, { color: C.txt3 }]}>{composedAddress}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                onPress={submitBusiness}
                disabled={creatingBusiness}
                activeOpacity={0.82}
                style={[styles.primaryBtn, { backgroundColor: C.accent, opacity: creatingBusiness ? 0.6 : 1 }]}
              >
                {creatingBusiness ? (
                  <ActivityIndicator color={C.accentInv} />
                ) : (
                  <Text style={[styles.primaryBtnText, { color: C.accentInv }]}>Add business</Text>
                )}
              </TouchableOpacity>
            </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
    alignItems: "center",
    justifyContent: "center",
    borderWidth: layout.borderWidth,
  },
  headerTitle: {
    fontFamily: "Roobert-Bold",
    fontSize: 16,
    letterSpacing: -0.4,
  },
  screenTitle: {
    fontFamily: "Roobert-Bold",
    fontSize: 26,
    letterSpacing: -1.0,
    paddingHorizontal: layout.screenPadding,
    marginBottom: layout.gap.lg,
  },
  section: {
    paddingHorizontal: layout.screenPadding,
    marginBottom: layout.gap.xl,
  },
  segment: {
    flexDirection: "row",
    borderRadius: 10,
    borderWidth: layout.borderWidth,
    padding: 3,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 7,
    alignItems: "center",
  },
  mediaBox: {
    height: 190,
    borderRadius: layout.cardRadiusLg,
    borderWidth: layout.borderWidth,
    overflow: "hidden",
    marginBottom: layout.gap.md,
  },
  mediaEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  mediaEmptyText: {
    fontFamily: "Roobert-Medium",
    fontSize: 13,
  },
  mediaOverlayCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  mediaOverlayText: {
    color: "#fff",
    fontFamily: "Roobert-Medium",
    fontSize: 12,
  },
  fieldLabel: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 11,
    letterSpacing: 0.06,
    marginBottom: 8,
  },
  groupLabel: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 10,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 6,
  },
  pillRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: layout.borderWidth,
  },
  dashedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: layout.borderWidth,
    borderStyle: "dashed",
  },
  pillAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  inlineRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  inlineInput: {
    flex: 1,
    borderWidth: layout.borderWidth,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12,
    fontFamily: "Roobert-Medium",
  },
  inlineAddBtn: {
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: layout.borderWidth,
  },
  hintText: {
    fontFamily: "Roobert-Regular",
    fontSize: 11,
  },
  fieldRow: {
    flexDirection: "row",
    gap: layout.gap.sm,
  },
  centerPad: {
    paddingVertical: 24,
    alignItems: "center",
  },
  emptyText: {
    fontFamily: "Roobert-Medium",
    fontSize: 11,
  },
  listCard: {
    borderRadius: layout.cardRadius,
    borderWidth: layout.borderWidth,
    overflow: "hidden",
    marginBottom: layout.gap.lg,
  },
  checkinRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  checkinIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  checkinName: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 14,
  },
  checkinAddress: {
    fontFamily: "Roobert-Regular",
    fontSize: 11,
    marginTop: 1,
  },
  confirmCard: {
    borderRadius: layout.cardRadiusLg,
    borderWidth: layout.borderWidth,
    padding: 16,
    marginBottom: layout.gap.lg,
  },
  confirmLabel: {
    fontFamily: "Roobert-Regular",
    fontSize: 11,
    marginBottom: 4,
  },
  confirmName: {
    fontFamily: "Roobert-Bold",
    fontSize: 17,
  },
  confirmAddress: {
    fontFamily: "Roobert-Regular",
    fontSize: 12,
    marginTop: 3,
  },
  addressPreviewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginBottom: layout.gap.md,
  },
  addressPreviewText: {
    fontFamily: "Roobert-Regular",
    fontSize: 11,
  },
  primaryBtn: {
    height: layout.btnHeight,
    borderRadius: layout.btnRadius,
    alignItems: "center",
    justifyContent: "center",
  },
  primaryBtnText: {
    fontFamily: "Roobert-Bold",
    fontSize: 15,
    letterSpacing: -0.3,
  },
});
