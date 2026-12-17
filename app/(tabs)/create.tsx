import { CREATE_CHECKIN, CREATE_BUSINESS, CREATE_POST, CREATE_CAUSE_TAG } from "@/app/apollo/mutations/app";
import { ALL_BUSINESSES, CAUSE_TAGS, ME_QUERY } from "@/app/apollo/queries/general";
import { LabeledInput } from "@/components/ui/LabeledInput";
import { CANONICAL_CATEGORIES } from "@/constants/businessCategories";
import { allCauseTagGroups, CauseTagGroup } from "@/constants/causeTagGroups";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { formatTagLabel, sanitizeTagInput } from "@/lib/tagName";
import { pickBusinessImage, uploadBusinessImage } from "@/lib/uploadBusinessImage";
import { pickPostMedia, uploadPostMedia } from "@/lib/uploadPostMedia";
import { useMutation, useQuery } from "@apollo/client/react";
import { VideoPlayer } from "@/components/ui/VideoPlayer";
import { useLocalSearchParams } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { CheckCircle, ImagePlus, MapPin, Play, Plus } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const POST_TAGS = [
  "Packed", "Chill", "Lit", "Vibes", "Long Line",
  "Live Music", "DJ Set", "Dancing", "Good Drinks",
  "Dress Code", "Free Entry", "Rooftop", "Hidden Gem",
  "Must Try", "Overrated",
];

const MODES = [
  { key: "POST", label: "Post" },
  { key: "CHECKIN", label: "Check In" },
  { key: "BUSINESS", label: "Business" },
] as const;

interface BusinessItem {
  id: string;
  name: string;
  avatar: string;
  type: string;
  description: string;
  location: {
    id: string;
    latitude: number;
    longitude: number;
    address: string;
  };
}

export default function CreateScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ mode?: string; businessId?: string }>();
  const [mode, setMode] = React.useState<"POST" | "CHECKIN" | "BUSINESS">(
    params.mode === "POST" || params.mode === "CHECKIN" ? params.mode : "BUSINESS",
  );

  // The tab screen instance can already be mounted (e.g. from an earlier
  // visit) when a link asks for a specific mode — sync on top of whatever
  // the initial state picked.
  React.useEffect(() => {
    if (params.mode === "BUSINESS" || params.mode === "CHECKIN" || params.mode === "POST") {
      setMode(params.mode);
    }
  }, [params.mode]);

  // Check-in state
  const [checkinQuery, setCheckinQuery] = React.useState("");
  const [selectedCheckinBusiness, setSelectedCheckinBusiness] = React.useState<BusinessItem | null>(null);
  const [createCheckin, { loading: creatingCheckin }] = useMutation(CREATE_CHECKIN, {
    refetchQueries: [{ query: ME_QUERY }],
  });

  // Post creation state
  const [postType, setPostType] = React.useState<
    "REVIEW" | "PSA" | "CHECK_IN" | null
  >(null);
  const [postTitle, setPostTitle] = React.useState("");
  const [postContent, setPostContent] = React.useState("");
  const [postTags, setPostTags] = React.useState<string[]>([]);
  const [businessQuery, setBusinessQuery] = React.useState("");
  const [selectedBusiness, setSelectedBusiness] =
    React.useState<BusinessItem | null>(null);
  const [mediaItems, setMediaItems] = React.useState<{ uri: string; type: string; uploading?: boolean }[]>([]);

  const togglePostTag = React.useCallback((tag: string) => {
    setPostTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }, []);

  const { data: businessData, loading: businessesLoading } = useQuery<{
    allBusinesses: BusinessItem[];
  }>(ALL_BUSINESSES);
  const { data: meData } = useQuery(ME_QUERY);

  const filteredBusinesses = React.useMemo(() => {
    const list = businessData?.allBusinesses ?? [];
    const followedIds = new Set<number>(((meData as any)?.me?.followingBusinesses ?? []).map((h: any) => Number(h.id)));
    // If no query, prefer showing only businesses the user follows. If user follows none, fall back to first 25.
    if (!businessQuery.trim()) {
      const followed = list.filter((h) => followedIds.has(Number(h.id)));
      return followed.length > 0 ? followed : list.slice(0, 30);
    }
    const q = businessQuery.toLowerCase();
    return list.filter((h) => h.name.toLowerCase().includes(q)).slice(0, 50);
  }, [businessData, businessQuery, meData]);

  React.useEffect(() => {
    if (!selectedBusiness && filteredBusinesses.length === 1) {
      setSelectedBusiness(filteredBusinesses[0]);
    }
  }, [filteredBusinesses, selectedBusiness]);

  // Deep link from a business page ("New Post" there) — pre-select it once
  // the business list has loaded.
  React.useEffect(() => {
    if (!params.businessId || !businessData?.allBusinesses) return;
    const match = businessData.allBusinesses.find((b) => String(b.id) === String(params.businessId));
    if (match) setSelectedBusiness(match);
  }, [params.businessId, businessData]);

  const [createPost, { loading: creatingPost }] = useMutation(CREATE_POST);

  // Business creation state
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [type, setType] = React.useState<string[]>([]);
  const [customType, setCustomType] = React.useState("");
  const [selectedCauseTagIds, setSelectedCauseTagIds] = React.useState<string[]>([]);
  const { data: causeTagsData } = useQuery<{ causeTags: { id: string; name: string; icon?: string; group: CauseTagGroup }[] }>(CAUSE_TAGS);
  const causeTagOptions = causeTagsData?.causeTags ?? [];
  // All 5 fixed groups, even ones with no tags yet, so an empty category
  // (e.g. Community) still shows up with just an "Add" button.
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
      const name = sanitizeTagInput(newTagName.trim());
      if (!name) return;
      try {
        const { data } = await createCauseTag({ variables: { name, group } });
        const created = data?.createCauseTag;
        if (created?.id) {
          setSelectedCauseTagIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
        }
      } catch (e) {
        console.warn("Failed to create cause tag", e);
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
  const [latitude, setLatitude] = React.useState<string>("0");
  const [longitude, setLongitude] = React.useState<string>("0");
  const [createBusiness, { loading: creatingBusiness }] =
    useMutation(CREATE_BUSINESS);

  const composedAddress = React.useMemo(
    () =>
      [addressLine, city, region, postalCode, country]
        .map((p) => p.trim())
        .filter(Boolean)
        .join(", "),
    [addressLine, city, region, postalCode, country]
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
      console.warn("Image upload failed", e);
      const message = e instanceof Error ? e.message : String(e);
      alert(`Image upload failed: ${message}`);
    } finally {
      setPickingImage(false);
    }
  }, []);

  const submitCheckin = React.useCallback(async () => {
    if (!selectedCheckinBusiness) return;
    try {
      await createCheckin({
        variables: { businessId: parseInt(String(selectedCheckinBusiness.id), 10) },
      });
      setSelectedCheckinBusiness(null);
      setCheckinQuery("");
      alert("Checked in! 📍");
    } catch (e: any) {
      alert(e?.message || "Failed to check in");
    }
  }, [selectedCheckinBusiness, createCheckin]);

  const resetPost = () => {
    setPostType(null);
    setPostTitle("");
    setPostContent("");
    setPostTags([]);
    setBusinessQuery("");
    setSelectedBusiness(null);
    setMediaItems([]);
  };

  const submitPost = React.useCallback(async () => {
    if (!postType || !selectedBusiness || !postTitle.trim()) return;
    try {
      const uploaded: string[] = [];
      for (const item of mediaItems) {
        if (/^https?:\/\//.test(item.uri)) {
          uploaded.push(item.uri);
        } else {
          const up = await uploadPostMedia(item.uri);
          uploaded.push(up.publicUrl);
        }
      }
      const mediaValue =
        uploaded.length === 0
          ? null
          : uploaded.length === 1
          ? uploaded[0]
          : JSON.stringify(uploaded);
      const input: any = { title: postTitle.trim(), type: postType, published: true };
      if (mediaValue) input.media = mediaValue;
      if (postContent.trim()) input.content = postContent.trim();
      if (postTags.length > 0) input.tags = postTags;
      await createPost({
        variables: {
          businessId: parseInt(String(selectedBusiness.id), 10),
          data: input,
        },
      });
      resetPost();
      alert("Post created");
    } catch (e: any) {
      alert(e?.message || "Failed to create post");
    }
  }, [
    postType,
    selectedBusiness,
    postTitle,
    postContent,
    postTags,
    mediaItems,
    createPost,
  ]);

  const detectMediaType = React.useCallback((uri: string) => {
    const ext = uri.split('.').pop()?.toLowerCase() || '';
    if (['mp4','mov','m4v','webm','mkv','avi'].includes(ext)) return 'video';
    if (['mp3','wav','m4a','aac','ogg'].includes(ext)) return 'audio';
    if (['jpg','jpeg','png','gif','webp','heic','heif'].includes(ext)) return 'image';
    return 'file';
  }, []);

  const submitBusiness = React.useCallback(async () => {
    if (!name.trim()) {
      alert("Name required");
      return;
    }
    if (!composedAddress.trim()) {
      alert("Address required");
      return;
    }

    const data: Record<string, any> = {
      name: name.trim(),
      description: description.trim() || undefined,
      type: type.length ? type : undefined,
      site: site.trim() || undefined,
      email: email.trim() || undefined,
      number: number.trim() || undefined,
      location: {
        address: composedAddress,
        latitude: isNaN(parseFloat(latitude)) ? 0 : parseFloat(latitude),
        longitude: isNaN(parseFloat(longitude)) ? 0 : parseFloat(longitude),
      },
      causeTagIds: selectedCauseTagIds.length ? selectedCauseTagIds.map((id) => parseInt(id, 10)) : undefined,
    };
    if (imageUrl) data.avatar = imageUrl;
    Object.keys(data).forEach((k) => data[k] === undefined && delete data[k]);
    try {
      await createBusiness({ variables: { data } });
      setName("");
      setDescription("");
      setType([]);
      setCustomType("");
      setSelectedCauseTagIds([]);
      setSite("");
      setEmail("");
      setNumber("");
      setImageUrl(null);
      setAddressLine("");
      setCity("");
      setRegion("");
      setPostalCode("");
      setCountry("");
      setLatitude("0");
      setLongitude("0");
      alert("Business created");
    } catch (e: any) {
      alert(e?.message || "Failed to create business");
    }
  }, [
    name,
    description,
    type,
    site,
    email,
    number,
    imageUrl,
    composedAddress,
    latitude,
    longitude,
    selectedCauseTagIds,
    createBusiness,
  ]);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar barStyle={C.statusBar} />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={{ flex: 1 }}>
        <TouchableWithoutFeedback onPress={() => Keyboard.dismiss()}>
          <ScrollView
            style={{ flex: 1 }}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 140 }}
            keyboardShouldPersistTaps="handled"
          >
            <Text style={[styles.screenTitle, { color: C.txt }]}>Create</Text>

            {/* Mode toggle — segmented control */}
            <View style={styles.section}>
              <View style={[styles.segment, { backgroundColor: C.card, borderColor: C.border }]}>
                {MODES.map((m) => {
                  const active = mode === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      onPress={() => setMode(m.key)}
                      activeOpacity={0.82}
                      style={[styles.segmentItem, { backgroundColor: active ? C.accent : "transparent" }]}
                    >
                      <Text
                        style={{
                          color: active ? C.accentInv : C.txt3,
                          fontSize: 11,
                          fontFamily: active ? "Roobert-SemiBold" : "Roobert-Medium",
                        }}
                      >
                        {m.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {mode === "POST" && (
              <View style={styles.section}>
                {/* Media picker */}
                <TouchableOpacity
                  onPress={async () => {
                    try {
                      const uri = await pickPostMedia();
                      if (!uri) return;
                      const type = detectMediaType(uri);
                      // Add a placeholder item marked uploading so UI can show spinner
                      const placeholder = { uri, type, uploading: true };
                      // only allow a single media item for posts — replace any existing
                      setMediaItems([placeholder]);
                      try {
                        const up = await uploadPostMedia(uri);
                        // replace last item (the placeholder) with uploaded public url
                        setMediaItems((arr) => {
                          const copy = [...arr];
                          const i = copy.findIndex((m) => m.uri === uri && m.uploading);
                          if (i >= 0) {
                            copy[i] = { uri: up.publicUrl, type, uploading: false };
                          }
                          return copy;
                        });
                      } catch (uploadErr: any) {
                        // mark as not uploading but keep local uri so user can retry
                        setMediaItems((arr) => arr.map((m) => (m.uri === uri ? { ...m, uploading: false } : m)));
                        alert(uploadErr?.message || "Upload failed");
                      }
                    } catch (e: any) {
                      alert(e?.message || "Unable to pick media");
                    }
                  }}
                  activeOpacity={0.85}
                  style={[styles.mediaBox, { backgroundColor: C.card2, borderColor: C.border }]}
                >
                  {mediaItems.length === 0 ? (
                    <View style={styles.mediaEmpty}>
                      <ImagePlus size={26} color={C.txt3} strokeWidth={1.6} />
                      <Text style={[styles.mediaEmptyText, { color: C.txt3 }]}>Tap to add media</Text>
                    </View>
                  ) : (
                    <>
                      {(() => {
                        const itm = mediaItems[0];
                        const isVideo = itm.type === "video";
                        if (isVideo) {
                          return (
                            <View style={{ width: "100%", height: "100%", backgroundColor: "#000" }}>
                              <VideoPlayer
                                source={{ uri: itm.uri }}
                                style={StyleSheet.absoluteFill}
                                contentFit="cover"
                                shouldPlay={false}
                                nativeControls={false}
                              />
                              <View style={styles.mediaOverlayCenter}>
                                <Play size={40} color="#fff" fill="#fff" />
                              </View>
                              {itm.uploading && (
                                <View style={styles.mediaOverlayCenter}>
                                  <ActivityIndicator color="#fff" />
                                </View>
                              )}
                            </View>
                          );
                        }
                        return (
                          <View style={{ width: "100%", height: "100%" }}>
                            <Image source={{ uri: itm.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                            {itm.uploading && (
                              <View style={styles.mediaOverlayCenter}>
                                <ActivityIndicator color="#fff" />
                              </View>
                            )}
                          </View>
                        );
                      })()}
                      <View style={[styles.mediaOverlayCenter, { backgroundColor: "rgba(0,0,0,0.4)" }]}>
                        <ImagePlus size={22} color="#fff" strokeWidth={1.8} />
                        <Text style={styles.mediaOverlayText}>Tap to change</Text>
                      </View>
                    </>
                  )}
                </TouchableOpacity>

                <View style={styles.pillRow}>
                  {(["REVIEW", "PSA", "CHECK_IN"] as const).map((t) => {
                    const active = postType === t;
                    return (
                      <TouchableOpacity
                        key={t}
                        onPress={() => setPostType(t)}
                        activeOpacity={0.82}
                        style={[styles.pill, { backgroundColor: active ? C.accent : "transparent", borderColor: active ? C.accent : C.border }]}
                      >
                        <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: active ? C.accentInv : C.txt }}>
                          {t.replace("_", " ")}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <LabeledInput label="Title" value={postTitle} onChangeText={setPostTitle} placeholder="What's happening?" />
                <LabeledInput label="Content" value={postContent} onChangeText={setPostContent} placeholder="Add more details…" multiline style={{ height: 70, textAlignVertical: "top", paddingTop: 12 }} />

                <View style={{ marginBottom: layout.gap.md }}>
                  <Text style={styles.fieldLabel}>Tags</Text>
                  <View style={styles.pillRow}>
                    {POST_TAGS.map((tag) => {
                      const active = postTags.includes(tag);
                      return (
                        <TouchableOpacity
                          key={tag}
                          onPress={() => togglePostTag(tag)}
                          activeOpacity={0.82}
                          style={[styles.pill, { backgroundColor: active ? C.accent : "transparent", borderColor: active ? C.accent : C.border }]}
                        >
                          <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: active ? C.accentInv : C.txt }}>
                            {tag}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>

                <LabeledInput
                  label="Business search"
                  value={businessQuery}
                  onChangeText={setBusinessQuery}
                  placeholder="Search businesses by name"
                />

                {businessesLoading ? (
                  <View style={styles.centerPad}>
                    <ActivityIndicator color={C.txt} />
                  </View>
                ) : (
                  <FlatList
                    horizontal
                    data={filteredBusinesses}
                    keyExtractor={(item) => String(item.id)}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingBottom: 4 }}
                    style={{ marginBottom: layout.gap.md }}
                    keyboardShouldPersistTaps="handled"
                    renderItem={({ item }) => {
                      const active = selectedBusiness?.id === item.id;
                      return (
                        <TouchableOpacity
                          onPress={() => setSelectedBusiness(item)}
                          activeOpacity={0.82}
                          style={[styles.pill, styles.pillRow, { backgroundColor: active ? C.accent : "transparent", borderColor: active ? C.accent : C.border, gap: 7 }]}
                        >
                          <Image source={{ uri: item.avatar }} style={styles.pillAvatar} />
                          <Text style={{ fontFamily: "Roobert-SemiBold", fontSize: 12, color: active ? C.accentInv : C.txt }}>
                            {item.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    }}
                    ListEmptyComponent={
                      <Text style={[styles.emptyText, { color: C.txt3 }]}>
                        {businessQuery.trim() ? "No businesses match your search" : "You don't follow any businesses yet — search to find them"}
                      </Text>
                    }
                  />
                )}

                <TouchableOpacity
                  disabled={!postType || !selectedBusiness || !postTitle.trim() || creatingPost}
                  onPress={submitPost}
                  activeOpacity={0.82}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: C.accent, opacity: !postType || !selectedBusiness || !postTitle.trim() || creatingPost ? 0.4 : 1 },
                  ]}
                >
                  {creatingPost ? (
                    <ActivityIndicator color={C.accentInv} />
                  ) : (
                    <Text style={[styles.primaryBtnText, { color: C.accentInv }]}>Create post</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {mode === "CHECKIN" && (
              <View style={styles.section}>
                <LabeledInput
                  label="Search businesses"
                  value={checkinQuery}
                  onChangeText={(t) => {
                    setCheckinQuery(t);
                    setSelectedCheckinBusiness(null);
                  }}
                  placeholder="Start typing a place name…"
                />

                {checkinQuery.trim().length > 0 && (
                  <View style={[styles.listCard, { borderColor: C.border }]}>
                    {filteredBusinesses
                      .filter((h) => h.name.toLowerCase().includes(checkinQuery.toLowerCase()))
                      .slice(0, 8)
                      .map((h, i, arr) => {
                        const isSelected = selectedCheckinBusiness?.id === h.id;
                        return (
                          <TouchableOpacity
                            key={h.id}
                            onPress={() => {
                              setSelectedCheckinBusiness(h);
                              setCheckinQuery(h.name);
                            }}
                            activeOpacity={0.82}
                            style={[
                              styles.checkinRow,
                              {
                                borderBottomWidth: i < arr.length - 1 ? layout.borderWidth : 0,
                                borderBottomColor: C.border,
                                backgroundColor: isSelected ? C.card2 : "transparent",
                              },
                            ]}
                          >
                            <View style={[styles.checkinIconBox, { backgroundColor: C.card2 }]}>
                              <MapPin size={14} color={C.txt3} />
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.checkinName, { color: C.txt }]} numberOfLines={1}>
                                {h.name}
                              </Text>
                              {h.location?.address ? (
                                <Text style={[styles.checkinAddress, { color: C.txt3 }]} numberOfLines={1}>
                                  {h.location.address}
                                </Text>
                              ) : null}
                            </View>
                            {isSelected && <CheckCircle size={18} color={C.accent} />}
                          </TouchableOpacity>
                        );
                      })}
                  </View>
                )}

                {selectedCheckinBusiness && (
                  <View style={[styles.confirmCard, { backgroundColor: C.card, borderColor: C.border }]}>
                    <Text style={[styles.confirmLabel, { color: C.txt3 }]}>Checking in at</Text>
                    <Text style={[styles.confirmName, { color: C.txt }]}>{selectedCheckinBusiness.name}</Text>
                    {selectedCheckinBusiness.location?.address ? (
                      <Text style={[styles.confirmAddress, { color: C.txt3 }]}>
                        {selectedCheckinBusiness.location.address}
                      </Text>
                    ) : null}
                  </View>
                )}

                <TouchableOpacity
                  onPress={submitCheckin}
                  disabled={!selectedCheckinBusiness || creatingCheckin}
                  activeOpacity={0.82}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: selectedCheckinBusiness && !creatingCheckin ? C.accent : C.card2 },
                  ]}
                >
                  {creatingCheckin ? (
                    <ActivityIndicator color={C.accentInv} />
                  ) : (
                    <Text style={[styles.primaryBtnText, { color: selectedCheckinBusiness ? C.accentInv : C.txt3 }]}>
                      Check in
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {mode === "BUSINESS" && (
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
                                {tag.icon ? `${tag.icon} ` : ""}{formatTagLabel(tag.name)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}

                        {addingTagToGroup === group ? (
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
                    <Text style={[styles.primaryBtnText, { color: C.accentInv }]}>Create business</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </TouchableWithoutFeedback>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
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
    borderRadius: 20,
    borderWidth: layout.borderWidth,
  },
  dashedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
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
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12,
    fontFamily: "Roobert-Medium",
  },
  inlineAddBtn: {
    paddingHorizontal: 16,
    borderRadius: 20,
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
