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
      // Back from a business page returns to the tab you came from, not Home.
      backBehavior="history"
      tabBar={(props) => <CustomTabBar {...props} avatarUri={pfp} avatarName={name} />}
    >
      <Tabs.Screen name="feed" />
      <Tabs.Screen name="explore" />
      <Tabs.Screen name="leaderboard" />
      <Tabs.Screen name="profile" />
      {/* Not a tab: lives here so the tab bar stays on screen. Same URL, /business/:id. */}
      <Tabs.Screen name="business/[id]" options={{ href: null }} />
      <Tabs.Screen name="user/[id]" options={{ href: null }} />
    </Tabs>
  );
}
