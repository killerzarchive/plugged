import { ME_QUERY } from "@/app/apollo/queries/general";
import {
  computeEarnedMedals,
  computeStreak,
  MEDALS,
  type MedalDef,
} from "@/constants/medals";
import { useQuery } from "@apollo/client/react";
import { useMemo } from "react";

interface CheckIn {
  id: string;
  createdAt?: string;
  business?: { id: string };
}

interface MeData {
  me: {
    id: string;
    visits?: number;
    points?: number;
    followersCount?: number;
    reviews?: { id: string }[];
    posts?: { id: string }[];
    businesses?: { id: string }[];
    checkins?: CheckIn[];
  };
}

export interface MedalWithStatus extends MedalDef {
  earned: boolean;
}

export function useMedals() {
  const { data: meData } = useQuery<MeData>(ME_QUERY);
  const me = meData?.me;

  const medals = useMemo((): MedalWithStatus[] => {
    const checkins = me?.checkins ?? [];
    const checkinDates = checkins.map((c) => c.createdAt ?? "").filter(Boolean);
    const uniqueVenues = new Set(checkins.map((c) => c.business?.id).filter(Boolean)).size;

    const stats = {
      totalCheckins: me?.visits ?? 0,
      longestStreak: computeStreak(checkinDates),
      businessesCreated: me?.businesses?.length ?? 0,
      uniqueVenues,
      followers: me?.followersCount ?? 0,
      reviewsWritten: me?.reviews?.length ?? 0,
      postsCreated: me?.posts?.length ?? 0,
      totalPoints: me?.points ?? 0,
      specialIds: [],
    };

    const earnedSet = computeEarnedMedals(stats);

    return MEDALS.map((m) => ({ ...m, earned: earnedSet.has(m.id) }));
  }, [me]);

  const earned = medals.filter((m) => m.earned);
  const locked = medals.filter((m) => !m.earned);
  const totalPoints = earned.reduce((sum, m) => sum + m.points, 0);

  return { medals, earned, locked, totalPoints };
}
