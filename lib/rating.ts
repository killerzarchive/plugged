// Star ratings. Keep in sync with the server's src/services/ratingService.ts.

/** How much a review from someone who never checked in counts towards a business's rating. */
export const UNVERIFIED_WEIGHT = 0.5;

/** Weighted average of 1-5 ratings: verified reviews count in full, the rest half. 0 when there are none. */
export function weightedRating(reviews: { rating: number; verified?: boolean | null }[]): number {
  let sum = 0;
  let weight = 0;
  for (const r of reviews) {
    const w = r.verified ? 1 : UNVERIFIED_WEIGHT;
    sum += r.rating * w;
    weight += w;
  }
  return weight ? sum / weight : 0;
}
