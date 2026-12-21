import {
  Accessibility,
  Baby,
  BookOpen,
  Carrot,
  Church,
  Earth,
  GraduationCap,
  HandCoins,
  Heart,
  Handshake,
  HeartHandshake,
  House,
  Languages,
  Leaf,
  LucideIcon,
  MapPin,
  Medal,
  PackageOpen,
  Palette,
  PawPrint,
  Puzzle,
  Rainbow,
  Recycle,
  ShoppingCart,
  Sprout,
  UserRound,
  Users,
  Venus,
  Zap,
} from "lucide-react-native";

import { CauseTagGroup } from "@/constants/causeTagGroups";

/** One icon per cause group: Ownership, Offerings, Practices, Causes, Community. Each reads when filled (active chip). */
export const CAUSE_GROUP_ICONS: Record<CauseTagGroup, LucideIcon> = {
  OWNERSHIP: UserRound,
  PRODUCTS_AND_SERVICES: ShoppingCart,
  PRACTICES: Leaf,
  SUPPORTS: Heart,
  COMMUNITY: Users,
};

/** The icon for a cause group, or a bolt for an unknown one. */
export function causeGroupIcon(group?: string | null): LucideIcon {
  return group && group in CAUSE_GROUP_ICONS ? CAUSE_GROUP_ICONS[group as CauseTagGroup] : Zap;
}

// Checked in order, so more specific words come first ("lgbtq" before "friendly").
const TAG_KEYWORDS: [RegExp, LucideIcon][] = [
  [/lgbt|queer|pride|\btrans(gender)?\b/i, Rainbow],
  [/wom[ae]n|female|femme|girl/i, Venus],
  [/veteran|military/i, Medal],
  [/family|parent|\bmoms?\b|\bdads?\b/i, House],
  [/\bkids?\b|child|baby/i, Baby],
  [/immigrant|refugee|multicultural/i, Earth],
  [/vegan|plant/i, Sprout],
  [/vegetarian|veggie/i, Carrot],
  [/zero.?waste|refill|package/i, PackageOpen],
  [/\beco|recycl|sustain|green|climate/i, Recycle],
  [/organic|natural/i, Leaf],
  [/local|neighbo/i, MapPin],
  [/wheelchair|accessib|disab/i, Accessibility],
  [/autis|sensory|neuro/i, Puzzle],
  [/language|bilingual|multilingual|spanish/i, Languages],
  [/\bpets?\b|animal|\bdogs?\b|\bcats?\b/i, PawPrint],
  [/faith|church|christian|muslim|jewish/i, Church],
  [/\barts?\b|artist|creative/i, Palette],
  [/\bbooks?|literacy|\bread/i, BookOpen],
  [/student|school|educat|youth/i, GraduationCap],
  [/fair.?trade|donat|charit|nonprofit|give/i, HandCoins],
  [/friendly|welcom|safe|inclusive/i, HeartHandshake],
  [/communit|cooperative|co-op/i, Handshake],
];

/**
 * The icon for one cause tag, matched by name (e.g. "Vegan" → sprout).
 * Ownership tags not matched above (e.g. "Black-owned") and anything
 * unrecognized fall back to their group's icon.
 */
export function causeTagIcon(name: string, group?: string | null): LucideIcon {
  for (const [pattern, Icon] of TAG_KEYWORDS) {
    if (pattern.test(name)) return Icon;
  }
  return causeGroupIcon(group);
}
