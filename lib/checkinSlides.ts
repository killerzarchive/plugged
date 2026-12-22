import { isLiveStory, isVideo, PROOF_POST_TYPE } from "@/lib/proof";
import type { Supporter } from "@/lib/supporters";

export interface CheckinSlide {
  id: string;
  /** The proof post behind this slide (for "plug in" credit); null for a check-in without one. */
  postId: string | null;
  createdAt: string;
  author?: Supporter | null;
  /** The proof photo: live ones, or (business page) every one the server still keeps. */
  media: string | null;
  /** "VIDEO" when `media` is a proof video, with `poster` as its still frame. */
  mediaType?: string | null;
  poster?: string | null;
  /** The post that brought this person here ("came from Ana's post"). */
  via?: ProofPostVia | null;
}

export interface ProofPostVia {
  id: string;
  media?: string | null;
  mediaType?: string | null;
  poster?: string | null;
  author?: { id: string; name: string; pfp?: string | null } | null;
}

interface Checkin {
  id: string;
  createdAt: string;
  user?: Supporter | null;
}

interface ProofPost {
  id: string;
  type?: string | null;
  media?: string | null;
  createdAt?: string | null;
  author?: Supporter | null;
  mediaType?: string | null;
  poster?: string | null;
  via?: ProofPostVia | null;
}

/** The server accepts a proof photo up to this long after its check-in. */
const PROOF_WINDOW_MS = 30 * 60 * 1000;

/** A proof post that still has something to show (an expired video keeps only its still frame). */
function hasPicture(p: ProofPost): boolean {
  return p.type === PROOF_POST_TYPE && !!p.createdAt && !!(p.media || (isVideo(p) && p.poster));
}

/**
 * Proof photos as slides, oldest first. Live ones only, unless `keepOld`:
 * then every proof post passed in (the business page keeps proof for good).
 */
export function photoSlides(posts: ProofPost[], now: number, keepOld = false): CheckinSlide[] {
  return posts
    .filter((p) => (keepOld ? hasPicture(p) : isLiveStory(p, now)))
    .map((p) => {
      // Once its clip is deleted, an old video shows as its still frame.
      const stillOnly = !p.media && !!p.poster;
      return {
        id: `post-${p.id}`,
        postId: String(p.id),
        createdAt: p.createdAt!,
        author: p.author,
        media: stillOnly ? p.poster! : p.media!,
        mediaType: stillOnly ? null : p.mediaType ?? null,
        poster: p.poster ?? null,
        via: p.via ?? null,
      };
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Every check-in as a slide, newest first. A check-in shows its photo while
 * that's live (or for good with `keepOld`); others, and ones without a photo, have `media: null`.
 */
export function allCheckinSlides(
  checkins: Checkin[],
  posts: ProofPost[],
  now: number,
  limit: number,
  keepOld = false,
): CheckinSlide[] {
  const photos = photoSlides(posts, now, keepOld);
  const slides: CheckinSlide[] = [...checkins]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((c) => {
      const at = new Date(c.createdAt).getTime();
      const match = photos.findIndex((p) => {
        const gap = new Date(p.createdAt).getTime() - at;
        return String(p.author?.id) === String(c.user?.id) && gap >= 0 && gap <= PROOF_WINDOW_MS;
      });
      const photo = match >= 0 ? photos.splice(match, 1)[0] : null;
      return {
        id: `checkin-${c.id}`,
        postId: photo?.postId ?? null,
        createdAt: c.createdAt,
        author: c.user,
        media: photo?.media ?? null,
        mediaType: photo?.mediaType ?? null,
        poster: photo?.poster ?? null,
        via: photo?.via ?? null,
      };
    });
  // Anything left has no matching check-in, but is still a live photo.
  return [...slides, ...photos].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
}
