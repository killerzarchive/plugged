import { useColors } from "@/contexts/theme";
import { isVerified, VerifiableBusiness, verifiedLabel } from "@/lib/verified";
import { BadgeCheck } from "lucide-react-native";
import React from "react";
import { View, ViewStyle } from "react-native";

export interface VerifiedBadgeProps {
  business: VerifiableBusiness | null | undefined;
  size?: number;
  style?: ViewStyle;
}

/**
 * White check badge after a business name, only when the business meets the
 * rules in lib/verified.ts (owner claimed, or vouched for by the community).
 *
 * @example <VerifiedBadge business={business} size={18} />
 */
export function VerifiedBadge({ business, size = 18, style }: VerifiedBadgeProps) {
  const C = useColors();
  if (!business || !isVerified(business)) return null;
  return (
    <View style={style} accessible accessibilityLabel={verifiedLabel(business)}>
      <BadgeCheck size={size} color={C.accentInv} fill={C.accent} strokeWidth={2} />
    </View>
  );
}
