/**
 * When a business gets the verified badge. Either:
 * - its owner claimed it (an approved claim), or
 * - the community vouches for it: at least VERIFY_MIN_SUPPORTERS different
 *   people have checked in there and at least one cause tag is CONFIRMED by votes.
 *
 * Shown next to business names (cards, Recommended, proof posts). Never shown
 * on its own say-so: every route needs real owners or real visits.
 */
export const VERIFY_MIN_SUPPORTERS = 3;

export interface VerifiableBusiness {
  claimed?: boolean | null;
  checkins?: { user?: { id: string | number } | null }[] | null;
  tags?: { status?: string | null }[] | null;
}

export function isVerified(business: VerifiableBusiness | null | undefined): boolean {
  if (!business) return false;
  if (business.claimed) return true;
  const supporters = new Set(
    (business.checkins ?? []).map((c) => c.user?.id).filter((id) => id != null).map(String),
  );
  const confirmedTag = (business.tags ?? []).some((t) => t.status === "CONFIRMED");
  return supporters.size >= VERIFY_MIN_SUPPORTERS && confirmedTag;
}

/** How the badge explains itself to screen readers. */
export function verifiedLabel(business: VerifiableBusiness): string {
  return business.claimed ? "Verified: claimed by its owner" : "Verified by the community";
}
