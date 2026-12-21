// Proof check-ins: the rules in one place.
//
// A proof check-in is a regular check-in plus a CHECK_IN post whose media is
// a photo taken with the camera at that moment (a bag, receipt or product).
// That post is shown as a story for 24 hours.
//
// The server (pluggedBackend src/services/proofService.ts) enforces the same
// rules: 200 m distance, one check-in per business per 12 h, proof must follow
// a check-in within 30 min, stories hidden after 24 h, bonus proof points.
// Keep the constants here in sync with it.
import * as ImagePicker from "expo-image-picker";

/** How close (meters) you must be to a business to check in. */
export const CHECKIN_RADIUS_M = 200;

/** How long a proof story stays visible. */
export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

/** Post type used for proof stories. */
export const PROOF_POST_TYPE = "CHECK_IN";

/**
 * "Came from someone's post": checking in from a proof post (its camera button)
 * credits that post if it's someone else's proof at the same business from the
 * last 72 h. The server checks this (`VIA_WINDOW_MS` in proofService.ts) and
 * quietly drops a link that doesn't qualify.
 */
export const VIA_WINDOW_MS = 72 * 60 * 60 * 1000;

/** Longest proof video, in seconds. */
export const MAX_VIDEO_S = 10;

export interface StoryLike {
  type?: string | null;
  media?: string | null;
  createdAt?: string | null;
  /** "VIDEO" for a proof video; anything else is a photo. */
  mediaType?: string | null;
  /** A video's still frame. */
  poster?: string | null;
}

/** True when this proof is a video. */
export function isVideo(post: { mediaType?: string | null } | null | undefined): boolean {
  return post?.mediaType === "VIDEO";
}

/** The picture to show for small thumbnails: a photo itself, or a video's still frame. */
export function thumbnailOf(post: StoryLike | null | undefined): string | null {
  if (!post) return null;
  return (isVideo(post) ? post.poster : post.media) ?? null;
}

/** True for a proof photo posted within the last 24 hours. */
export function isLiveStory(post: StoryLike, now: number = Date.now()): boolean {
  if (post.type !== PROOF_POST_TYPE || !post.media || !post.createdAt) return false;
  const t = new Date(post.createdAt).getTime();
  return Number.isFinite(t) && now - t < STORY_TTL_MS;
}

/** Hours left before a story expires, rounded up (for "expires in 5h"). */
export function storyHoursLeft(createdAt: string, now: number = Date.now()): number {
  const left = STORY_TTL_MS - (now - new Date(createdAt).getTime());
  return Math.max(0, Math.ceil(left / 3_600_000));
}

export type ProofPhotoResult =
  | { status: "ok"; uri: string }
  | { status: "cancelled" }
  | { status: "denied" };

/**
 * Records a proof video of up to MAX_VIDEO_S seconds with the camera — never
 * the library — at medium quality to keep uploads small.
 */
export async function takeProofVideo(): Promise<ProofPhotoResult> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return { status: "denied" };
  // Sound is part of the clip; the camera asks for the microphone itself on first use.
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ["videos"],
    videoMaxDuration: MAX_VIDEO_S,
    videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium,
    allowsEditing: false,
  });
  if (result.canceled || !result.assets?.[0]?.uri) return { status: "cancelled" };
  return { status: "ok", uri: result.assets[0].uri };
}

/**
 * Opens the camera — never the photo library — so proof is taken on the
 * spot rather than picked from old pictures.
 */
export async function takeProofPhoto(): Promise<ProofPhotoResult> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return { status: "denied" };
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ["images"],
    quality: 0.7,
    allowsEditing: false,
    exif: false,
  });
  if (result.canceled || !result.assets?.[0]?.uri) return { status: "cancelled" };
  return { status: "ok", uri: result.assets[0].uri };
}

/** "120 m" / "1.4 km" */
export function formatDistance(meters: number): string {
  return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}
