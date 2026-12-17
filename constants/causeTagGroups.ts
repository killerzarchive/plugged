export type CauseTagGroup =
  | "OWNERSHIP"
  | "PRODUCTS_AND_SERVICES"
  | "PRACTICES"
  | "SUPPORTS"
  | "COMMUNITY";

export const CAUSE_TAG_GROUP_LABELS: Record<CauseTagGroup, string> = {
  OWNERSHIP: "Ownership",
  PRODUCTS_AND_SERVICES: "Offerings",
  PRACTICES: "Practices",
  SUPPORTS: "Causes",
  COMMUNITY: "Community",
};

const CAUSE_TAG_GROUP_ORDER: CauseTagGroup[] = [
  "OWNERSHIP",
  "PRODUCTS_AND_SERVICES",
  "PRACTICES",
  "SUPPORTS",
  "COMMUNITY",
];

export interface GroupedCauseTags<T> {
  group: CauseTagGroup;
  label: string;
  tags: T[];
}

/** Buckets cause tags by their `group`, in a fixed display order, dropping empty buckets. */
export function groupCauseTags<T extends { group: CauseTagGroup }>(tags: T[]): GroupedCauseTags<T>[] {
  return CAUSE_TAG_GROUP_ORDER.map((group) => ({
    group,
    label: CAUSE_TAG_GROUP_LABELS[group],
    tags: tags.filter((t) => t.group === group),
  })).filter((g) => g.tags.length > 0);
}

/** All 5 groups in display order, even ones with no tags yet — for a "pick a category" UI. */
export function allCauseTagGroups(): { group: CauseTagGroup; label: string }[] {
  return CAUSE_TAG_GROUP_ORDER.map((group) => ({ group, label: CAUSE_TAG_GROUP_LABELS[group] }));
}
