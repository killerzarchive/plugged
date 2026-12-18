export interface Supporter {
  id: string;
  name: string;
  pfp?: string | null;
}

/** Everyone who has checked in, once each, most recent first. */
export function uniqueSupporters(
  checkins: { createdAt: string; user?: Supporter | null }[] | null | undefined,
): Supporter[] {
  const seen = new Map<string, Supporter>();
  const newestFirst = [...(checkins ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const { user } of newestFirst) if (user && !seen.has(String(user.id))) seen.set(String(user.id), user);
  return [...seen.values()];
}
