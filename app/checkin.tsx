import { CREATE_CHECKIN, CREATE_POST, CREATE_REVIEW } from "@/app/apollo/mutations/app";
import { ALL_BUSINESSES, LEADERBOARD_BUSINESSES_BY_POINTS } from "@/app/apollo/queries/general";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { ProofVideo } from "@/components/feed/ProofVideo";
import { ViaPill } from "@/components/feed/ViaPill";
import { Avatar } from "@/components/ui/Avatar";
import { LoadError } from "@/components/ui/LoadError";
import { useBusinessesWithCoords } from "@/hooks/useBusinessesWithCoords";
import { useMyLocation } from "@/hooks/useMyLocation";
import { boardEntries } from "@/lib/board";
import { getAvatarColor } from "@/lib/avatarColor";
import { haversineKm } from "@/lib/geo";
import {
  CHECKIN_RADIUS_M,
  formatDistance,
  PROOF_POST_TYPE,
  takeProofPhoto,
  takeProofVideo,
  MAX_VIDEO_S,
} from "@/lib/proof";
import { uploadPostMedia, uploadPostMediaWithProgress } from "@/lib/uploadPostMedia";
import { useMutation, useQuery } from "@apollo/client/react";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import * as VideoThumbnails from "expo-video-thumbnails";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  Star,
  Video,
  X,
} from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  type ViewStyle,
  Linking,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface Business {
  id: string;
  name: string;
  avatar?: string | null;
  type?: (string | null)[] | null;
  location?: { latitude?: number | null; longitude?: number | null; address?: string | null } | null;
}

type Step = "pick" | "proof" | "rate" | "done";
type Coords = { lat: number; lng: number };

export interface SheetProps {
  children: React.ReactNode;
  style?: ViewStyle;
}

/**
 * The check-in sheet: rises from the bottom and stays attached to it, with a
 * curved top and a grabber. Tapping the dimmed strip above it closes it.
 * Usage: <Sheet><Text>…</Text></Sheet>
 */
function Sheet({ children, style }: SheetProps) {
  const C = useColors();
  const insets = useSafeAreaInsets();
  // Shorter sheet on tall phones; on small ones (SE, mini) it starts higher so
  // the whole check-in, buttons included, fits without scrolling.
  const { height: screenH } = useWindowDimensions();
  const topGap = insets.top + (screenH >= 780 ? 64 : 10);
  return (
    <View style={[styles.overlay, { backgroundColor: C.shadow }]}>
      <StatusBar barStyle="light-content" />
      <TouchableOpacity
        onPress={() => router.back()}
        activeOpacity={0.82}
        accessibilityRole="button"
        accessibilityLabel="Close check-in"
        style={{ height: topGap }}
      />
      <View style={[styles.sheet, { backgroundColor: C.bg }, style]}>
        <View style={[styles.grabber, { backgroundColor: C.txt4 }]} />
        {children}
      </View>
    </View>
  );
}

interface TopEntry {
  periodPoints: number;
  business: { id: string; name: string; avatar?: string | null; location?: { address?: string | null } | null };
}

export interface TopClusterProps {
  /** This week's top businesses, first place first (up to three are shown). */
  top: TopEntry[];
  onPick: (id: string) => void;
  style?: ViewStyle;
}

/**
 * This week's three most supported spots as overlapping rounded photos:
 * first in the middle and in front, second on the left, third on the right.
 * Tapping one starts a check-in there.
 * Usage: <TopCluster top={entries} onPick={(id) => …} />
 */
function TopCluster({ top, onPick, style }: TopClusterProps) {
  const C = useColors();
  // Draw order left to right: 2nd, 1st, 3rd.
  const order = [top[1], top[0], top[2]].map((e, i) => ({ e, place: [2, 1, 3][i] })).filter((x) => x.e);
  return (
    <View style={[styles.cluster, style]}>
      {order.map(({ e, place }) => {
        const first = place === 1;
        return (
          <TouchableOpacity
            key={e.business.id}
            onPress={() => onPick(String(e.business.id))}
            activeOpacity={0.82}
            accessibilityRole="button"
            accessibilityLabel={`Number ${place} this week: ${e.business.name}. Check in here.`}
            style={[
              styles.pebble,
              first ? styles.pebbleFirst : place === 2 ? styles.pebbleLeft : styles.pebbleRight,
              { borderColor: C.bg, backgroundColor: getAvatarColor(String(e.business.id)) },
            ]}
          >
            {e.business.avatar ? (
              <Image source={{ uri: e.business.avatar }} style={StyleSheet.absoluteFill} resizeMode="cover" />
            ) : (
              <Text style={[styles.pebbleInitial, { color: C.accentInv }]}>
                {e.business.name.trim().charAt(0).toUpperCase()}
              </Text>
            )}
            <View style={[styles.pebbleRank, { backgroundColor: C.checkin, borderColor: C.bg }]}>
              <Text style={[styles.pebbleRankText, { color: C.onCheckin }]}>{place}</Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/** The blue-dot lowercase title used across the tabs. */
function SheetTitle({ title }: { title: string }) {
  const C = useColors();
  return (
    <View style={styles.titleWrap}>
      <Text style={[styles.title, { color: C.txt }]} numberOfLines={1}>{title}</Text>
      <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />
    </View>
  );
}

export default function CheckInScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  // Two tiles per row: 10 pt margins either side and an 8 pt gap between.
  const { width: screenW } = useWindowDimensions();
  const tileW = Math.floor((screenW - 20 - 8) / 2);
  // viaPostId: opened from someone's proof post, which gets credit for bringing you here.
  const params = useLocalSearchParams<{
    businessId?: string;
    viaPostId?: string;
    viaName?: string;
    viaMedia?: string;
  }>();

  const [step, setStep] = useState<Step>("pick");
  const [query, setQuery] = useState("");
  const [me, setMe] = useState<Coords | null>(null);
  const [locState, setLocState] = useState<"loading" | "ok" | "denied" | "error">("loading");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Checking in at the business of the post you came from.
  const fromPost = !!params.viaPostId && !!params.businessId && params.businessId === selectedId;
  const viaFirst = params.viaName?.trim().split(/\s+/)[0] || "someone";
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  // Proof is a photo or a short video; photoUri holds whichever was taken.
  const [proofKind, setProofKind] = useState<"photo" | "video">("photo");
  // Video upload progress, 0 to 1 (null when not uploading a video).
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [postedStory, setPostedStory] = useState(false);
  const [stars, setStars] = useState(0);
  const [review, setReview] = useState("");
  const [savingReview, setSavingReview] = useState(false);

  const { data, error, refetch } = useQuery<{ allBusinesses: Business[] }>(ALL_BUSINESSES);
  const businesses = useMemo(() => data?.allBusinesses ?? [], [data]);
  const withCoords = useBusinessesWithCoords(businesses);

  // This week's top three, ranked the same way as the Board (your city, else everywhere).
  const { city: hereCity } = useMyLocation();
  const { data: boardData } = useQuery<{ leaderboardBusinessesByPoints: TopEntry[] }>(LEADERBOARD_BUSINESSES_BY_POINTS, {
    variables: { period: "7d", take: 100 },
    errorPolicy: "ignore",
  });
  const top = useMemo(() => {
    const all = boardData?.leaderboardBusinessesByPoints ?? [];
    const local = boardEntries(all, hereCity);
    return (local.length ? local : boardEntries(all, null)).slice(0, 3);
  }, [boardData, hereCity]);

  const [createCheckIn] = useMutation(CREATE_CHECKIN);
  const [createPost] = useMutation(CREATE_POST);
  const [createReview] = useMutation(CREATE_REVIEW);

  // Finds you. The first run starts already "loading" (the initial state);
  // the retry button calls `retryLocate`, which shows loading first.
  const locate = useCallback(async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setLocState("denied");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      setMe({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      setLocState("ok");
    } catch {
      setLocState("error");
    }
  }, []);

  const retryLocate = useCallback(() => {
    setLocState("loading");
    locate();
  }, [locate]);

  // Find you as soon as the sheet opens (after its first render).
  useEffect(() => {
    const t = setTimeout(locate, 0);
    return () => clearTimeout(t);
  }, [locate]);

  // Opened from a business page or right after adding a business: jump to
  // the proof step (React's "adjust state while rendering" pattern).
  const paramBusinessId = typeof params.businessId === "string" && params.businessId ? params.businessId : null;
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if (paramBusinessId && openedFor !== paramBusinessId) {
    setOpenedFor(paramBusinessId);
    setSelectedId(paramBusinessId);
    setPhotoUri(null);
    setStep("proof");
  }

  const distanceTo = useCallback(
    (id: string): number | null => {
      if (!me) return null;
      const hit = withCoords.find((b) => String(b.business.id) === String(id));
      if (!hit) return null;
      return haversineKm(me.lat, me.lng, hit.lat, hit.lng) * 1000;
    },
    [me, withCoords],
  );

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rows = withCoords
      .filter((b) => !q || b.business.name.toLowerCase().includes(q))
      .map((b) => ({
        business: b.business,
        meters: me ? haversineKm(me.lat, me.lng, b.lat, b.lng) * 1000 : null,
      }));
    rows.sort((a, b) => (a.meters ?? Infinity) - (b.meters ?? Infinity));
    return rows.slice(0, 40);
  }, [withCoords, query, me]);

  const selected = businesses.find((b) => String(b.id) === String(selectedId)) ?? null;
  const selectedMeters = selectedId ? distanceTo(selectedId) : null;
  const inRange = selectedMeters != null && selectedMeters <= CHECKIN_RADIUS_M;

  function reset() {
    setStep("pick");
    setSelectedId(null);
    setPhotoUri(null);
    setPostedStory(false);
    setStars(0);
    setReview("");
    setQuery("");
    router.setParams({ businessId: undefined, viaPostId: undefined, viaName: undefined, viaMedia: undefined });
  }

  async function handleTakePhoto() {
    Haptics.selectionAsync();
    try {
      const res = proofKind === "video" ? await takeProofVideo() : await takeProofPhoto();
      if (res.status === "ok") setPhotoUri(res.uri);
      else if (res.status === "denied") {
        Alert.alert(
          "Camera access needed",
          "Proof is taken with your camera. Allow camera access for Plugged in Settings.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => Linking.openSettings() },
          ],
        );
      }
    } catch {
      Alert.alert("Camera unavailable", "Couldn't open the camera on this device.");
    }
  }

  async function submit(withProof: boolean) {
    if (!selected || !inRange) return;
    setSubmitting(true);
    try {
      const businessId = parseInt(String(selected.id), 10);
      // Only counts for the business that post was about.
      const viaPostId =
        params.viaPostId && params.businessId === String(selected.id) ? parseInt(params.viaPostId, 10) : null;
      // The server re-checks the 200 m rule with these coordinates.
      await createCheckIn({ variables: { businessId, latitude: me?.lat, longitude: me?.lng } });
      if (withProof && photoUri) {
        let media: string;
        let poster: string | null = null;
        if (proofKind === "video") {
          // A still frame first (small), then the clip with progress.
          setUploadProgress(0);
          const frame = await VideoThumbnails.getThumbnailAsync(photoUri, { time: 300, quality: 0.6 });
          poster = (await uploadPostMedia(frame.uri)).publicUrl;
          media = (await uploadPostMediaWithProgress(photoUri, setUploadProgress)).publicUrl;
        } else {
          media = (await uploadPostMedia(photoUri)).publicUrl;
        }
        await createPost({
          variables: {
            businessId,
            data: {
              title: `Supported ${selected.name}`,
              type: PROOF_POST_TYPE,
              media,
              published: true,
              ...(proofKind === "video" ? { mediaType: "VIDEO", poster } : {}),
              ...(viaPostId ? { viaPostId } : {}),
            },
          },
          refetchQueries: [{ query: ALL_BUSINESSES }],
        });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPostedStory(withProof && !!photoUri);
      setStep("rate");
    } catch (e) {
      Alert.alert("Check-in failed", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  }

  // A rating right after a check-in counts as a verified visit; it replaces
  // any earlier rating this person gave the business.
  async function saveReview() {
    if (!selected || stars < 1) return;
    setSavingReview(true);
    try {
      await createReview({
        variables: {
          businessId: parseInt(String(selected.id), 10),
          rating: stars,
          comment: review.trim() || null,
        },
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setStep("done");
    } catch (e) {
      Alert.alert("Couldn't save your rating", e instanceof Error ? e.message : "Please try again.");
    } finally {
      setSavingReview(false);
    }
  }

  // ── Step 3: rate (optional) ─────────────────────────────────────────────
  if (step === "rate" && selected) {
    return (
      <Sheet>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.root, styles.center, { paddingBottom: insets.bottom + 16 }]}
      >
        <Avatar uri={selected.avatar} name={selected.name} size={64} radius={32} color={getAvatarColor(String(selected.id))} />
        <Text style={[styles.doneTitle, { color: C.txt }]}>How was {selected.name}?</Text>
        <Text style={[styles.doneSub, { color: C.txt3 }]}>
          You checked in, so your rating counts as a verified visit.
        </Text>
        <View style={styles.stars} accessibilityRole="adjustable" accessibilityLabel={`${stars} of 5 stars`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity
              key={n}
              onPress={() => {
                Haptics.selectionAsync();
                setStars(n);
              }}
              activeOpacity={0.82}
              accessibilityRole="button"
              accessibilityLabel={`${n} ${n === 1 ? "star" : "stars"}`}
              hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            >
              <Star
                size={40}
                color={n <= stars ? C.gold : C.txt3}
                fill={n <= stars ? C.gold : "transparent"}
                strokeWidth={n <= stars ? 0 : 1.6}
              />
            </TouchableOpacity>
          ))}
        </View>
        <TextInput
          value={review}
          onChangeText={setReview}
          placeholder="Add a few words (optional)"
          placeholderTextColor={C.txt3}
          multiline
          maxLength={500}
          style={[styles.reviewInput, { backgroundColor: C.card, color: C.txt }]}
        />
        <View style={styles.doneActions}>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={saveReview}
            disabled={stars < 1 || savingReview}
            style={[styles.primaryBtn, { backgroundColor: C.accent, opacity: stars < 1 ? 0.4 : 1 }]}
          >
            {savingReview ? (
              <ActivityIndicator color={C.accentInv} />
            ) : (
              <Text style={[styles.primaryBtnText, { color: C.accentInv }]}>Post rating</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => setStep("done")}
            disabled={savingReview}
            style={[styles.secondaryBtn, { borderColor: C.border }]}
          >
            <Text style={[styles.secondaryBtnText, { color: C.txt }]}>Skip</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
      </Sheet>
    );
  }

  // ── Step 4: done ────────────────────────────────────────────────────────
  if (step === "done" && selected) {
    return (
      <Sheet>
      <View style={[styles.root, styles.center, { paddingBottom: insets.bottom + 16 }]}>
        <View style={[styles.doneBadge, { backgroundColor: C.checkin }]}>
          <CheckCircle2 size={34} color={C.onCheckin} strokeWidth={2} />
        </View>
        <Text style={[styles.doneTitle, { color: C.txt }]}>You supported {selected.name}</Text>
        <Text style={[styles.doneSub, { color: C.txt3 }]}>
          {postedStory
            ? "Your proof is on Home for 24 hours and stays on the business page."
            : "Checked in. Add a proof photo next time to post a story."}
        </Text>
        <View style={styles.doneActions}>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => {
              router.dismissTo(`/business/${selected.id}`);
            }}
            style={[styles.primaryBtn, { backgroundColor: C.accent }]}
          >
            <Text style={[styles.primaryBtnText, { color: C.accentInv }]}>View business</Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => router.back()}
            style={[styles.secondaryBtn, { borderColor: C.border }]}
          >
            <Text style={[styles.secondaryBtnText, { color: C.txt }]}>Done</Text>
          </TouchableOpacity>
        </View>
      </View>
      </Sheet>
    );
  }

  // ── Step 2: proof ───────────────────────────────────────────────────────
  if (step === "proof" && selectedId) {
    return (
      <Sheet>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={reset}
            activeOpacity={0.82}
            accessibilityLabel="Back to the list"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[styles.iconBtn, { borderColor: C.border }]}
          >
            <ArrowLeft size={18} color={C.txt} strokeWidth={2} />
          </TouchableOpacity>
          <SheetTitle title="check in" />
          <TouchableOpacity
            onPress={() => router.back()}
            activeOpacity={0.82}
            accessibilityLabel="Close"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[styles.iconBtn, { borderColor: C.border }]}
          >
            <X size={18} color={C.txt} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
          {!selected ? (
            <ActivityIndicator color={C.txt} />
          ) : (
            <>
              {/* Everything above the buttons scrolls, only if it doesn't fit, so
                  the check-in buttons always stay on screen. */}
              <ScrollView
                style={styles.flex}
                contentContainerStyle={styles.proofScroll}
                showsVerticalScrollIndicator={false}
                alwaysBounceVertical={false}
              >
              <View style={[styles.bizCard, { borderColor: C.border }]}>
                <Avatar uri={selected.avatar} name={selected.name} size={44} radius={22} color={getAvatarColor(String(selected.id))} />
                <View style={styles.flex}>
                  <Text style={[styles.bizName, { color: C.txt }]} numberOfLines={1}>{selected.name}</Text>
                  {selected.location?.address ? (
                    <Text style={[styles.bizAddr, { color: C.txt3 }]} numberOfLines={1}>
                      {selected.location.address}
                    </Text>
                  ) : null}
                </View>
              </View>

              {fromPost ? (
                <View style={[styles.viaCard, { backgroundColor: C.card }]}>
                  {params.viaMedia ? (
                    <Image source={{ uri: params.viaMedia }} style={styles.viaThumb} resizeMode="cover" />
                  ) : null}
                  <View style={styles.flex}>
                    <Text style={[styles.viaTitle, { color: C.txt }]} numberOfLines={1}>
                      {viaFirst} plugged you in
                    </Text>
                    <Text style={[styles.viaSub, { color: C.txt3 }]} numberOfLines={2}>
                      Post a proof photo or video so {viaFirst} gets the credit
                    </Text>
                  </View>
                </View>
              ) : null}

              <View style={[styles.rangePill, { borderColor: C.border }]}>
                {inRange ? (
                  <View style={[styles.rangeDot, { backgroundColor: C.checkin }]} />
                ) : (
                  <MapPin size={13} color={C.txt2} strokeWidth={2} />
                )}
                <Text style={[styles.rangeText, { color: inRange ? C.txt : C.txt2 }]}>
                  {locState === "loading"
                    ? "Finding your location…"
                    : selectedMeters == null
                      ? "Can't confirm your location"
                      : inRange
                        ? "You're here"
                        : `${formatDistance(selectedMeters)} away — you need to be within ${CHECKIN_RADIUS_M} m`}
                </Text>
                {!inRange && locState !== "loading" && (
                  <TouchableOpacity onPress={retryLocate} activeOpacity={0.82} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <LocateFixed size={14} color={C.txt} strokeWidth={2} />
                  </TouchableOpacity>
                )}
              </View>

              <View style={[styles.kindRow, { borderColor: C.border }]}>
                {(["photo", "video"] as const).map((k) => {
                  const on = proofKind === k;
                  return (
                    <TouchableOpacity
                      key={k}
                      onPress={() => {
                        if (on) return;
                        Haptics.selectionAsync();
                        setProofKind(k);
                        setPhotoUri(null);
                      }}
                      activeOpacity={0.82}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      style={[styles.kind, on && { backgroundColor: C.accent }]}
                    >
                      {k === "photo" ? (
                        <Camera size={14} color={on ? C.accentInv : C.txt2} strokeWidth={2.2} />
                      ) : (
                        <Video size={14} color={on ? C.accentInv : C.txt2} strokeWidth={2.2} />
                      )}
                      <Text style={[styles.kindText, { color: on ? C.accentInv : C.txt2 }]}>
                        {k === "photo" ? "Photo" : `Video · ${MAX_VIDEO_S}s`}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                onPress={handleTakePhoto}
                disabled={!inRange || submitting}
                activeOpacity={0.85}
                style={[
                  styles.photoBox,
                  { backgroundColor: C.card, opacity: inRange ? 1 : 0.4 },
                ]}
              >
                {photoUri ? (
                  <>
                    {proofKind === "video" ? (
                      <ProofVideo uri={photoUri} active />
                    ) : (
                      <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                    )}
                    {fromPost ? (
                      <ViaPill name={params.viaName} media={params.viaMedia} style={styles.photoVia} />
                    ) : null}
                    <View style={[styles.retake, { backgroundColor: C.shadow }]}>
                      <RotateCcw size={13} color={C.txt} strokeWidth={2} />
                      <Text style={[styles.retakeText, { color: C.txt }]}>Retake</Text>
                    </View>
                  </>
                ) : (
                  <View style={styles.photoEmpty}>
                    {proofKind === "video" ? (
                      <Video size={30} color={C.txt} strokeWidth={1.5} />
                    ) : (
                      <Camera size={30} color={C.txt} strokeWidth={1.5} />
                    )}
                    <Text style={[styles.photoTitle, { color: C.txt }]}>
                      {proofKind === "video" ? "Record a proof video" : "Take a proof photo"}
                    </Text>
                    <Text style={[styles.photoSub, { color: C.txt3 }]}>
                      {proofKind === "video"
                        ? `Up to ${MAX_VIDEO_S} seconds of the food, the shop or what you bought`
                        : "Your bag, receipt or what you bought"}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
              <Text style={[styles.tip, { color: C.txt3 }]}>
                Camera only. Cover card numbers on receipts. Your {proofKind} shows on Home for 24 hours and stays on the business page.
              </Text>

              {uploadProgress != null ? (
                <View style={styles.progressWrap} accessibilityLabel={`Uploading ${Math.round(uploadProgress * 100)}%`}>
                  <View style={[styles.progressTrack, { backgroundColor: C.card2 }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { backgroundColor: C.checkin, width: `${Math.round(uploadProgress * 100)}%` },
                      ]}
                    />
                  </View>
                  <Text style={[styles.progressText, { color: C.txt3 }]}>
                    Uploading video… {Math.round(uploadProgress * 100)}%
                  </Text>
                </View>
              ) : null}
              </ScrollView>

              <TouchableOpacity
                onPress={() => submit(true)}
                disabled={!inRange || !photoUri || submitting}
                activeOpacity={0.82}
                style={[
                  styles.primaryBtn,
                  styles.checkinBtn,
                  { backgroundColor: C.checkin, opacity: !inRange || !photoUri ? 0.35 : 1 },
                ]}
              >
                {submitting ? (
                  <ActivityIndicator color={C.onCheckin} />
                ) : (
                  <>
                    <Camera size={17} color={C.onCheckin} strokeWidth={2.2} />
                    <Text style={[styles.primaryBtnText, { color: C.onCheckin }]}>Check in with proof</Text>
                  </>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => submit(false)}
                disabled={!inRange || submitting}
                activeOpacity={0.82}
                style={[styles.linkBtn, { opacity: inRange ? 1 : 0.35, marginBottom: insets.bottom + 8 }]}
              >
                <Text style={[styles.linkBtnText, { color: C.txt3 }]}>Check in without a photo</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </Sheet>
    );
  }

  // ── Step 1: pick a business ─────────────────────────────────────────────
  return (
    <Sheet>
      <View style={styles.pickHeader}>
        <View style={styles.titleRow}>
          <SheetTitle title="check in" />
          <TouchableOpacity
            onPress={() => router.back()}
            activeOpacity={0.82}
            accessibilityLabel="Close"
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={[styles.iconBtn, { borderColor: C.border }]}
          >
            <X size={18} color={C.txt} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>
        <Text style={[styles.subtitle, { color: C.txt3 }]}>Where are you supporting today?</Text>
        <View style={[styles.search, { backgroundColor: C.card }]}>
          <Search size={15} color={C.txt3} strokeWidth={1.8} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search businesses"
            placeholderTextColor={C.txt3}
            autoCorrect={false}
            style={[styles.searchInput, { color: C.txt }]}
          />
        </View>
        {locState === "denied" && (
          <TouchableOpacity onPress={() => Linking.openSettings()} activeOpacity={0.82}>
            <Text style={[styles.warn, { color: C.txt2 }]}>
              Location is off — check-ins need it. Tap to allow in Settings.
            </Text>
          </TouchableOpacity>
        )}
      </View>

      <FlatList
        data={list}
        keyExtractor={(r) => String(r.business.id)}
        keyboardShouldPersistTaps="handled"
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        ListHeaderComponent={
          top.length && !query.trim() ? (
            <View style={styles.topWrap}>
              <TopCluster
                top={top}
                onPick={(bid) => {
                  Haptics.selectionAsync();
                  setSelectedId(bid);
                  setPhotoUri(null);
                  setStep("proof");
                }}
              />
              <Text style={[styles.topTitle, { color: C.txt }]}>Top this week</Text>
              <Text style={[styles.topSub, { color: C.txt3 }]}>
                The most supported spots{hereCity ? ` in ${hereCity}` : ""}. Check in with proof to push yours up.
              </Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const near = item.meters != null && item.meters <= CHECKIN_RADIUS_M;
          return (
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedId(String(item.business.id));
                setPhotoUri(null);
                setStep("proof");
              }}
              style={[styles.tile, { width: tileW, borderColor: C.border }]}
              accessibilityLabel={`Check in at ${item.business.name}`}
            >
              <View style={styles.tileTop}>
                <Avatar
                  uri={item.business.avatar}
                  name={item.business.name}
                  size={44}
                  radius={22}
                  color={getAvatarColor(String(item.business.id))}
                />
                {item.meters != null && (
                  <View style={styles.distRow}>
                    {near ? <View style={[styles.rangeDot, { backgroundColor: C.checkin }]} /> : null}
                    <Text style={[styles.rowDist, { color: near ? C.txt : C.txt3 }]}>
                      {near ? "here" : formatDistance(item.meters)}
                    </Text>
                  </View>
                )}
              </View>
              <View>
                <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={2}>{item.business.name}</Text>
                <Text style={[styles.rowMeta, { color: C.txt3 }]} numberOfLines={1}>
                  {item.business.location?.address ?? ""}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
        ListEmptyComponent={error && !data ? <LoadError onRetry={() => { refetch(); }} /> :
          <View style={styles.empty}>
            <Text style={[styles.emptyText, { color: C.txt3 }]}>
              {query.trim() ? `No businesses match "${query.trim()}"` : "No businesses yet"}
            </Text>
          </View>
        }
        ListFooterComponent={
          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() =>
              router.push({
                pathname: "/add-business",
                params: { returnTo: "checkin", name: query.trim() },
              })
            }
            style={[styles.addRow, { borderColor: C.border }]}
          >
            <Plus size={16} color={C.txt} strokeWidth={2} />
            <Text style={[styles.addText, { color: C.txt }]}>Can&apos;t find it? Add it</Text>
          </TouchableOpacity>
        }
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  overlay: { flex: 1 },
  sheet: {
    flex: 1,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: "hidden",
  },
  topWrap: { alignItems: "center", paddingHorizontal: layout.screenPadding, paddingTop: 6, paddingBottom: 22 },
  cluster: { flexDirection: "row", alignItems: "center", justifyContent: "center", height: 168 },
  pebble: {
    width: 92,
    height: 128,
    borderRadius: 46,
    borderWidth: 3,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  pebbleFirst: { width: 108, height: 152, borderRadius: 54, zIndex: 2 },
  pebbleLeft: { marginRight: -22, transform: [{ rotate: "-9deg" }], zIndex: 1 },
  pebbleRight: { marginLeft: -22, transform: [{ rotate: "9deg" }], zIndex: 1 },
  pebbleInitial: { fontFamily: "Roobert-Bold", fontSize: 30 },
  pebbleRank: {
    position: "absolute",
    bottom: 10,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pebbleRankText: { fontFamily: "Roobert-Bold", fontSize: 12 },
  topTitle: { fontFamily: "Roobert-Bold", fontSize: 24, letterSpacing: -0.7, marginTop: 14 },
  topSub: { fontFamily: "Roobert-Medium", fontSize: 14, lineHeight: 20, textAlign: "center", marginTop: 6 },
  grabber: { alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginTop: 8, marginBottom: 6 },
  titleWrap: { flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 },
  titleDot: { width: 9, height: 9, borderRadius: 5, marginTop: 6 },
  center: { alignItems: "center", justifyContent: "center", paddingHorizontal: layout.screenPadding },
  pickHeader: { paddingHorizontal: layout.screenPadding, paddingTop: 8, paddingBottom: 12, gap: 12 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontFamily: "Roobert-Heavy", fontSize: 30, letterSpacing: -1.4 },
  subtitle: { fontFamily: "Roobert-Medium", fontSize: 14, marginTop: -6 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: layout.inputHeight,
    borderRadius: layout.inputHeight / 2,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, height: "100%", fontFamily: "Roobert-Regular", fontSize: 14 },
  warn: { fontFamily: "Roobert-Medium", fontSize: 12 },
  gridRow: { gap: 8, paddingHorizontal: 10, marginBottom: 8 },
  tile: {
    minHeight: 138,
    justifyContent: "space-between",
    gap: 12,
    padding: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  tileTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 6 },
  rowName: { fontFamily: "Roobert-SemiBold", fontSize: 15, letterSpacing: -0.3 },
  rowMeta: { fontFamily: "Roobert-SemiBold", fontSize: 12, marginTop: 4 },
  rowDist: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  distRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  empty: { paddingVertical: 32, alignItems: "center" },
  emptyText: { fontFamily: "Roobert-Medium", fontSize: 13 },
  addRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    marginHorizontal: 10,
    marginTop: 8,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  addText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: layout.screenPadding,
    paddingTop: 8,
    paddingBottom: 4,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { flex: 1, paddingHorizontal: layout.screenPadding, paddingTop: 12, gap: 12 },
  proofScroll: { flexGrow: 1, gap: 12, paddingBottom: 4 },
  bizCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  bizName: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
  bizAddr: { fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 2 },
  rangePill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth * 2,
    maxWidth: "100%",
  },
  rangeDot: { width: 7, height: 7, borderRadius: 4 },
  rangeText: { fontFamily: "Roobert-SemiBold", fontSize: 12, flexShrink: 1 },
  viaCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: layout.cardRadius,
  },
  viaThumb: { width: 44, height: 44, borderRadius: 12 },
  viaTitle: { fontFamily: "Roobert-SemiBold", fontSize: 14, letterSpacing: -0.2 },
  viaSub: { fontFamily: "Roobert-Regular", fontSize: 12, marginTop: 2 },
  photoVia: { position: "absolute", left: 12, bottom: 12, maxWidth: "70%" },
  kindRow: { flexDirection: "row", padding: 3, borderRadius: 22, gap: 3, borderWidth: StyleSheet.hairlineWidth * 2 },
  kind: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 36,
    borderRadius: 18,
  },
  kindText: { fontFamily: "Roobert-SemiBold", fontSize: 13 },
  progressWrap: { gap: 6 },
  progressTrack: { height: 4, borderRadius: 2, overflow: "hidden" },
  progressFill: { height: 4, borderRadius: 2 },
  progressText: { fontFamily: "Roobert-Medium", fontSize: 12 },
  // Fills the room left above the buttons; if there isn't enough, the area above
  // the buttons scrolls instead of pushing them off screen.
  photoBox: {
    flexGrow: 1,
    minHeight: 200,
    maxHeight: 380,
    borderRadius: layout.cardRadiusLg,
    overflow: "hidden",
  },
  photoEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 24 },
  photoTitle: { fontFamily: "Roobert-SemiBold", fontSize: 15, marginTop: 6 },
  photoSub: { fontFamily: "Roobert-Regular", fontSize: 12, lineHeight: 17, textAlign: "center", maxWidth: 240 },
  retake: {
    position: "absolute",
    right: 12,
    bottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
  },
  retakeText: { fontFamily: "Roobert-SemiBold", fontSize: 12 },
  tip: { fontFamily: "Roobert-Regular", fontSize: 11, lineHeight: 15 },
  primaryBtn: {
    height: layout.btnHeight,
    borderRadius: layout.btnHeight / 2,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
  },
  checkinBtn: { flexDirection: "row", gap: 8 },
  primaryBtnText: { fontFamily: "Roobert-Bold", fontSize: 15, letterSpacing: -0.3 },
  secondaryBtn: {
    height: layout.btnHeight,
    borderRadius: layout.btnHeight / 2,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "stretch",
  },
  secondaryBtnText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  linkBtn: { alignItems: "center", paddingVertical: 12 },
  linkBtnText: { fontFamily: "Roobert-Medium", fontSize: 13 },
  doneTitle: {
    fontFamily: "Roobert-Bold",
    fontSize: 22,
    letterSpacing: -0.6,
    textAlign: "center",
    marginTop: 16,
  },
  doneSub: { fontFamily: "Roobert-Regular", fontSize: 14, textAlign: "center", marginTop: 6, lineHeight: 20 },
  doneActions: { alignSelf: "stretch", gap: 10, marginTop: 28 },
  doneBadge: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  stars: { flexDirection: "row", gap: 10, marginTop: 28 },
  reviewInput: {
    alignSelf: "stretch",
    minHeight: 88,
    marginTop: 24,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: "Roobert-Regular",
    fontSize: 15,
    textAlignVertical: "top",
  },
});
