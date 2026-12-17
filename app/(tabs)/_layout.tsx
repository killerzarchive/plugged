import { ME_QUERY } from "@/app/apollo/queries/general";
import { CustomTabBar } from "@/components/ui/CustomTabBar";
import { useQuery } from "@apollo/client/react";
import { Tabs } from "expo-router";
import React from "react";

// Tabs no longer takes initialRouteName as a prop in expo-router 58.
export const unstable_settings = { initialRouteName: "feed" };

export default function TabLayout() {
  const { data: meData } = useQuery<{ me: { pfp?: string; name?: string } }>(ME_QUERY);
  const pfp = meData?.me?.pfp;
  const name = meData?.me?.name;

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <CustomTabBar {...props} avatarUri={pfp} avatarName={name} />}
    >
      <Tabs.Screen name="feed" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="checkin" />
      <Tabs.Screen name="leaderboard" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
