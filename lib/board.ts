/** One row of the weekly board, as the leaderboard query returns it. */
export interface BoardEntryLike {
  periodPoints: number;
  business: { id: string | number; location?: { address?: string | null } | null };
}

/**
 * The weekly board as people see it: businesses with points this week, in
 * `city` when one is given (the Board's default view), else everywhere.
 * The Board and the "placed #N" label on proof posts both use this, so they agree.
 */
export function boardEntries<T extends BoardEntryLike>(all: T[], city: string | null): T[] {
  const needle = city?.toLowerCase();
  const scoped = needle
    ? all.filter((e) => (e.business.location?.address ?? "").toLowerCase().includes(needle))
    : all;
  return scoped.filter((e) => e.periodPoints > 0);
}

/** Business id → place on the board (1 = first). */
export function boardRanks(entries: BoardEntryLike[]): Map<string, number> {
  return new Map(entries.map((e, i) => [String(e.business.id), i + 1]));
}
