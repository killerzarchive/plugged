import { isLiveStory } from "@/lib/proof";
import type { Supporter } from "@/lib/supporters";

export interface CheckinSlide {
  id: string;
  createdAt: string;
  author?: Supporter | null;
  /** The proof photo, only while it's within its 24 hours. */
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
  author?: { id: string; name: string } | null;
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

/** Live proof photos as slides, oldest first. */
export function photoSlides(posts: ProofPost[], now: number): CheckinSlide[] {
  return posts
    .filter((p) => isLiveStory(p, now))
    .map((p) => ({
      id: `post-${p.id}`,
      createdAt: p.createdAt!,
      author: p.author,
      media: p.media!,
      mediaType: p.mediaType ?? null,
      poster: p.poster ?? null,
      via: p.via ?? null,
    }))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Every check-in as a slide, newest first. A check-in shows its photo while
 * that's live; older ones, and ones without a photo, have `media: null`.
 */
export function allCheckinSlides(
  checkins: Checkin[],
  posts: ProofPost[],
  now: number,
  limit: number,
): CheckinSlide[] {
  const photos = photoSlides(posts, now);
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
