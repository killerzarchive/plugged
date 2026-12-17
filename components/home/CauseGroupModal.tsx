import { CAUSE_TAGS } from "@/app/apollo/queries/general";
import { layout } from "@/constants/layout";
import { useColors } from "@/contexts/theme";
import { formatTagLabel } from "@/lib/tagName";
import { useQuery } from "@apollo/client/react";
import { ChevronRight, Tag, X } from "lucide-react-native";
import React, { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export interface CauseGroupModalTag {
  id: string;
  name: string;
  icon?: string;
  group: string;
}

export interface CauseGroupModalBusiness {
  id: string;
  name: string;
  avatar?: string;
  tags?: { causeTagId: string; tag: { id: string; name: string } }[];
}

export interface CauseGroupModalProps {
  visible: boolean;
  group: string | null;
  groupLabel: string;
  businesses: CauseGroupModalBusiness[];
  onPressBusiness: (id: string) => void;
  onClose: () => void;
}

export function CauseGroupModal({
  visible,
  group,
  groupLabel,
  businesses,
  onPressBusiness,
  onClose,
}: CauseGroupModalProps) {
  const C = useColors();
  const { data } = useQuery<{ causeTags: CauseGroupModalTag[] }>(CAUSE_TAGS);
  const [activeSubTagIds, setActiveSubTagIds] = useState<string[]>([]);

  useEffect(() => {
    setActiveSubTagIds([]);
  }, [group]);

  const subTags = useMemo(
    () => (data?.causeTags ?? []).filter((t) => t.group === group),
    [data, group],
  );

  const matchIds = activeSubTagIds.length ? activeSubTagIds : subTags.map((t) => String(t.id));

  const filteredBusinesses = useMemo(
    () =>
      businesses.filter((b) =>
        (b.tags ?? []).some((bt) => matchIds.includes(String(bt.causeTagId))),
      ),
    [businesses, matchIds],
  );

  function toggleSubTag(id: string) {
    setActiveSubTagIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id],
    );
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={onClose}
        />
        <View style={[styles.sheet, { backgroundColor: C.bg, borderColor: C.border }]}>
          <View style={[styles.handle, { backgroundColor: C.border2 }]} />

          <View style={styles.header}>
            <Text style={[styles.title, { color: C.txt }]}>{groupLabel}</Text>
            <TouchableOpacity
              onPress={onClose}
              activeOpacity={0.82}
              style={[styles.closeBtn, { borderColor: C.border }]}
            >
              <X size={16} color={C.txt} strokeWidth={2} />
            </TouchableOpacity>
          </View>

          {subTags.length > 0 && (
            <FlatList
              horizontal
              data={subTags}
              keyExtractor={(t) => String(t.id)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.subTagRow}
              renderItem={({ item: tag }) => {
                const active = activeSubTagIds.includes(String(tag.id));
                return (
                  <TouchableOpacity
                    onPress={() => toggleSubTag(String(tag.id))}
                    activeOpacity={0.82}
                    style={[
                      styles.subTagPill,
                      {
                        backgroundColor: active ? C.accent : "transparent",
                        borderColor: active ? C.accent : C.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 13 }}>{tag.icon ?? "🏷️"}</Text>
                    <Text
                      style={[
                        styles.subTagLabel,
                        { color: active ? C.accentInv : C.txt },
                      ]}
                    >
                      {formatTagLabel(tag.name)}
                    </Text>
                  </TouchableOpacity>
                );
              }}
            />
          )}

          {filteredBusinesses.length === 0 ? (
            <View style={styles.empty}>
              <Tag size={22} color={C.txt4} strokeWidth={1.5} />
              <Text style={[styles.emptyText, { color: C.txt3 }]}>
                No businesses tagged here yet
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredBusinesses}
              keyExtractor={(b) => b.id}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.list}
              renderItem={({ item: b }) => {
                const matchedTags = (b.tags ?? []).filter((bt) =>
                  matchIds.includes(String(bt.causeTagId)),
                );
                return (
                  <TouchableOpacity
                    onPress={() => onPressBusiness(b.id)}
                    activeOpacity={0.82}
                    style={[styles.row, { borderColor: C.border }]}
                  >
                    <View style={[styles.avatar, { backgroundColor: C.card2 }]}>
                      {b.avatar && (
                        <Image
                          source={{ uri: b.avatar }}
                          style={StyleSheet.absoluteFill}
                          resizeMode="cover"
                        />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.rowName, { color: C.txt }]} numberOfLines={1}>
                        {b.name}
                      </Text>
                      {matchedTags.length > 0 && (
                        <Text style={[styles.rowSub, { color: C.txt3 }]} numberOfLines={1}>
                          {matchedTags.map((t) => formatTagLabel(t.tag.name)).join(" · ")}
                        </Text>
                      )}
                    </View>
                    <ChevronRight size={16} color={C.txt4} strokeWidth={2} />
                  </TouchableOpacity>
                );
              }}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  sheet: {
    height: "85%",
    width: "100%",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderWidth: layout.borderWidth,
    overflow: "hidden",
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginTop: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: layout.screenPadding,
    paddingTop: 14,
    paddingBottom: 10,
  },
  title: {
    fontFamily: "Roobert-Bold",
    fontSize: 20,
    letterSpacing: -0.6,
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: layout.borderWidth,
  },
  subTagRow: {
    paddingHorizontal: layout.screenPadding,
    gap: 8,
    paddingBottom: 14,
  },
  subTagPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 300,
    borderWidth: 1.5,
  },
  subTagLabel: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 12,
  },
  list: {
    paddingHorizontal: layout.screenPadding,
    paddingBottom: 40,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: layout.borderWidth,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    overflow: "hidden",
  },
  rowName: {
    fontFamily: "Roobert-SemiBold",
    fontSize: 13,
    letterSpacing: -0.2,
  },
  rowSub: {
    fontFamily: "Roobert-Regular",
    fontSize: 11,
    marginTop: 2,
  },
  empty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingBottom: 60,
  },
  emptyText: {
    fontFamily: "Roobert-Medium",
    fontSize: 12,
  },
});
