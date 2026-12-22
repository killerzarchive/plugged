import { DELETE_ACCOUNT, UPDATE_PUSH_TOKEN } from "@/app/apollo/mutations/app";
import { useAuth } from "@/contexts/auth";
import { useColors } from "@/contexts/theme";
import { openLegal } from "@/lib/legal";
import { registerForPushNotificationsAsync } from "@/lib/pushNotifications";
import { useMutation } from "@apollo/client/react";
import * as Location from "expo-location";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { ArrowLeft, Bell, ChevronRight, FileText, Heart, LogOut, type LucideIcon, MapPin, Shield, Trash2, User } from "lucide-react-native";
import React from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface SectionTitleProps {
  title: string;
}

function SectionTitle({ title }: SectionTitleProps) {
  const C = useColors();
  return (
    <View style={styles.sectionRow}>
      <View style={[styles.sectionDot, { backgroundColor: C.checkin }]} />
      <Text style={[styles.sectionTitle, { color: C.txt }]}>{title}</Text>
    </View>
  );
}

interface RowProps {
  icon: LucideIcon;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: React.ReactNode;
  danger?: boolean;
}

/** An outlined rounded row: round icon, title and subtitle, then a chevron or a control. */
function Row({ icon: Icon, title, subtitle, onPress, right, danger = false }: RowProps) {
  const C = useColors();
  const tint = danger ? C.danger : C.txt;
  const body = (
    <>
      <View style={[styles.rowIcon, { borderColor: danger ? C.danger : C.border }]}>
        <Icon size={18} color={tint} strokeWidth={2} />
      </View>
      <View style={styles.rowBody}>
        <Text style={[styles.rowTitle, { color: tint }]}>{title}</Text>
        {subtitle ? <Text style={[styles.rowSubtitle, { color: C.txt2 }]}>{subtitle}</Text> : null}
      </View>
      {right ?? (onPress && !danger ? <ChevronRight size={18} color={C.txt3} strokeWidth={2.2} /> : null)}
    </>
  );
  const look = [styles.row, { borderColor: danger ? C.danger : C.border }];
  return onPress ? (
    <TouchableOpacity activeOpacity={0.82} onPress={onPress} accessibilityRole="button" style={look}>
      {body}
    </TouchableOpacity>
  ) : (
    <View style={look}>{body}</View>
  );
}

const NOTIF_PREF_KEY = "notif_pref";

// ─── Screen ───────────────────────────────────────────────────────────────────
export default function SettingsScreen() {
  const C = useColors();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();

  const [notifications, setNotifications] = React.useState(true);
  const [notifBusy, setNotifBusy] = React.useState(false);
  const [locationGranted, setLocationGranted] = React.useState<boolean | null>(null);
  const [updatePushToken] = useMutation(UPDATE_PUSH_TOKEN);
  const [deleteAccount] = useMutation<{ deleteAccount: boolean }>(DELETE_ACCOUNT);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    SecureStore.getItemAsync(NOTIF_PREF_KEY)
      .then((v) => setNotifications(v !== "off"))
      .catch(() => {});
    Location.getForegroundPermissionsAsync()
      .then((p: { granted: boolean }) => setLocationGranted(p.granted))
      .catch(() => setLocationGranted(null));
  }, []);

  // Turning push off clears this device's token on the server so nothing
  // is sent; turning it back on re-registers.
  const handleNotificationsChange = async (next: boolean) => {
    setNotifications(next);
    setNotifBusy(true);
    try {
      const token = next ? await registerForPushNotificationsAsync() : null;
      if (next && !token) {
        setNotifications(false);
        Alert.alert(
          "Notifications are off",
          "Allow notifications for Plugged in your device settings.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open settings", onPress: () => Linking.openSettings() },
          ],
        );
        return;
      }
      await updatePushToken({ variables: { pushToken: token } });
      await SecureStore.setItemAsync(NOTIF_PREF_KEY, next ? "on" : "off");
    } catch {
      setNotifications(!next);
      Alert.alert("Couldn't update notifications", "Please try again.");
    } finally {
      setNotifBusy(false);
    }
  };


  const handleSignOut = () => {
    Alert.alert(
      "Sign out",
      "Are you sure you want to sign out?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: async () => {
            await signOut();
            router.replace("/landing");
          },
        },
      ]
    );
  };


  const runDelete = async () => {
    setDeleting(true);
    try {
      await deleteAccount();
      await signOut();
      router.replace("/landing");
    } catch {
      setDeleting(false);
      Alert.alert("Couldn't delete your account", "Check your connection and try again.");
    }
  };

  // Two steps, so it can't happen by accident.
  const handleDeleteAccount = () => {
    Alert.alert(
      "Delete your account?",
      "This deletes your profile, photo, proof posts, check-ins, reviews, points and follows. Businesses and cause tags you added stay, without your name. This can't be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Continue",
          style: "destructive",
          onPress: () =>
            Alert.alert("Are you sure?", "Your account will be deleted for good.", [
              { text: "Keep my account", style: "cancel" },
              { text: "Delete account", style: "destructive", onPress: runDelete },
            ]),
        },
      ],
    );
  };

  return (
    <View style={[styles.root, { backgroundColor: C.bg }]}>
      <StatusBar barStyle={C.statusBar} />

      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.82}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.circleBtn, { borderColor: C.border }]}
        >
          <ArrowLeft size={18} color={C.txt} strokeWidth={2.2} />
        </TouchableOpacity>
        <View style={styles.titleWrap}>
          <Text style={[styles.title, { color: C.txt }]}>settings</Text>
          <View style={[styles.titleDot, { backgroundColor: C.checkin }]} />
        </View>
        <View style={styles.circleSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}
      >
        <SectionTitle title="Account" />
        <View style={styles.group}>
          <Row icon={User} title="Edit profile" subtitle="Name, photo, bio, city" onPress={() => router.push("/edit-profile")} />
          <Row icon={Heart} title="Causes you follow" subtitle="Get alerts for the causes you care about" onPress={() => router.push("/causes")} />
        </View>

        <SectionTitle title="Preferences" />
        <View style={styles.group}>
          <Row
            icon={Bell}
            title="Notifications"
            subtitle={notifications ? "On for check-ins and alerts" : "Off"}
            right={
              <Switch
                value={notifications}
                disabled={notifBusy}
                onValueChange={handleNotificationsChange}
                trackColor={{ false: C.border2, true: C.checkin }}
                thumbColor={C.onCheckin}
                ios_backgroundColor={C.border2}
              />
            }
          />
          <Row
            icon={MapPin}
            title="Location access"
            subtitle={
              locationGranted == null
                ? "Used to find places near you"
                : locationGranted
                  ? "Allowed. Change it in your phone's settings"
                  : "Off. Tap to allow it in your phone's settings"
            }
            onPress={() => Linking.openSettings()}
            right={
              locationGranted == null ? undefined : (
                <View style={[styles.statusPill, locationGranted ? { backgroundColor: C.checkin } : { borderColor: C.border, borderWidth: StyleSheet.hairlineWidth * 2 }]}>
                  <Text style={[styles.statusText, { color: locationGranted ? C.onCheckin : C.txt }]}>{locationGranted ? "On" : "Off"}</Text>
                </View>
              )
            }
          />
        </View>

        <SectionTitle title="Legal" />
        <View style={styles.group}>
          <Row icon={FileText} title="Terms of Service" onPress={() => openLegal("terms")} />
          <Row icon={Shield} title="Privacy Policy" subtitle="What we collect and how to delete it" onPress={() => openLegal("privacy")} />
        </View>

        <TouchableOpacity
          onPress={handleSignOut}
          activeOpacity={0.82}
          accessibilityRole="button"
          style={[styles.signOut, { borderColor: C.danger }]}
        >
          <LogOut size={17} color={C.danger} strokeWidth={2.2} />
          <Text style={[styles.signOutText, { color: C.danger }]}>Sign out</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleDeleteAccount}
          disabled={deleting}
          activeOpacity={0.82}
          accessibilityRole="button"
          style={styles.deleteBtn}
        >
          {deleting ? (
            <ActivityIndicator color={C.danger} />
          ) : (
            <>
              <Trash2 size={15} color={C.danger} strokeWidth={2.2} />
              <Text style={[styles.deleteText, { color: C.danger }]}>Delete account</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  circleSpacer: { width: 40 },
  titleWrap: { flexDirection: "row", alignItems: "flex-end", gap: 3, flexShrink: 1 },
  title: { fontFamily: "Roobert-Heavy", fontSize: 25, letterSpacing: -1.4 },
  titleDot: { width: 8, height: 8, borderRadius: 4, marginBottom: 6 },
  scroll: { paddingHorizontal: 10 },
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 8, marginTop: 22, marginBottom: 12 },
  sectionDot: { width: 8, height: 8, borderRadius: 4, marginTop: 3 },
  sectionTitle: { fontFamily: "Roobert-Bold", fontSize: 20, letterSpacing: -0.6 },
  group: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: "Roobert-SemiBold", fontSize: 16, letterSpacing: -0.3 },
  rowSubtitle: { fontFamily: "Roobert-Medium", fontSize: 13, lineHeight: 17 },
  statusPill: { height: 28, paddingHorizontal: 12, borderRadius: 14, justifyContent: "center" },
  statusText: { fontFamily: "Roobert-Bold", fontSize: 13 },
  signOut: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth * 2,
    marginTop: 32,
  },
  deleteBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, height: 44, marginTop: 10 },
  deleteText: { fontFamily: "Roobert-SemiBold", fontSize: 14 },
  signOutText: { fontFamily: "Roobert-Bold", fontSize: 16, letterSpacing: -0.3 },
});
