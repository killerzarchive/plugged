import type { LucideIcon } from "lucide-react-native";
import {
  Briefcase,
  Building2,
  Dumbbell,
  Flower2,
  GraduationCap,
  Hammer,
  Heart,
  Laptop,
  Martini,
  Music,
  Palette,
  Pizza,
  Scissors,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
} from "lucide-react-native";

// Business.type is free-form text entered at creation time, not a fixed
// enum — this is a best-effort keyword match to a representative icon for
// display, not a data classification. Order matters: first match wins.
const ICON_KEYWORDS: [RegExp, LucideIcon][] = [
  [/rest(a|au)?rant|food|kitchen|eat|diner|cafe|coffee/i, Utensils],
  [/pizza/i, Pizza],
  [/bar\b|pub|brewery|wine/i, Martini],
  [/salon|barber|hair|nail|spa|beauty/i, Scissors],
  [/gym|fitness|yoga|studio|training/i, Dumbbell],
  [/flow(er|ist)|garden|plant/i, Flower2],
  [/art|gallery|craft|design/i, Palette],
  [/music|record|studio/i, Music],
  [/school|tutor|academy|education/i, GraduationCap],
  [/tech|software|digital|it\b/i, Laptop],
  [/build|construction|repair|contractor/i, Hammer],
  [/health|wellness|care|clinic/i, Heart],
  [/shop|retail|store|boutique|market/i, ShoppingBag],
  [/office|consult|law|account|finance/i, Briefcase],
];

// Seed options offered when creating a business — a general local-directory
// taxonomy (not the old nightlife-only list). Businesses aren't limited to
// these; the create form also allows a free-text custom category.
export const CANONICAL_CATEGORIES = [
  "Restaurant",
  "Café",
  "Bar",
  "Bakery",
  "Salon & Spa",
  "Retail & Shop",
  "Grocery & Market",
  "Fitness & Gym",
  "Health & Wellness",
  "Arts & Entertainment",
  "Professional Services",
  "Home & Repair",
  "Automotive",
  "Education",
  "Nonprofit",
];

export function getCategoryIcon(category: string): LucideIcon {
  for (const [pattern, Icon] of ICON_KEYWORDS) {
    if (pattern.test(category)) return Icon;
  }
  return Store;
}

export function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

export interface CategoryCount {
  value: string;
  count: number;
}

/**
 * Flattens every business's `type` array, groups case-insensitively (so
 * "Restaurant" and "restaurant" count together), and returns the most
 * common values sorted by frequency — the label kept is whichever casing
 * appeared first.
 */
export function deriveTopCategories(
  businesses: { type?: (string | null)[] | null }[],
  limit = 8,
): CategoryCount[] {
  const counts = new Map<string, CategoryCount>();
  for (const b of businesses) {
    for (const raw of b.type ?? []) {
      if (!raw || !raw.trim()) continue;
      const key = raw.trim().toLowerCase();
      const existing = counts.get(key);
      if (existing) existing.count += 1;
      else counts.set(key, { value: raw.trim(), count: 1 });
    }
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

export function businessMatchesCategory(
  business: { type?: (string | null)[] | null },
  category: string,
): boolean {
  const target = category.trim().toLowerCase();
  return (business.type ?? []).some((t) => (t ?? "").trim().toLowerCase() === target);
}
