import { UPDATE_PUSH_TOKEN } from '@/app/apollo/mutations/app';
import { ME_QUERY } from '@/app/apollo/queries/general';
import { registerForPushNotificationsAsync } from '@/lib/pushNotifications';
import { useMutation, useQuery } from '@apollo/client/react';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

type AuthContextType = {
  token: string | null;
  signIn: (token: string) => Promise<void>;
  signOut: () => Promise<void>;
  isLoading: boolean;
};

const AuthContext = createContext<AuthContextType>({
  token: null,
  signIn: async () => {},
  signOut: async () => {},
  isLoading: true,
});

// Lets non-React code (e.g. the Apollo error link) force a sign-out when the
// server rejects the stored token, without needing access to React context.
let signOutRef: (() => Promise<void>) | null = null;

export function forceSignOut() {
  return signOutRef?.() ?? Promise.resolve();
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Load token from SecureStore on mount
    (async () => {
      try {
        const storedToken = await SecureStore.getItemAsync("token");
        if (storedToken && storedToken !== "null" && storedToken !== "undefined") {
          setToken(storedToken);
        }
      } catch (e) {
        console.error('Failed to load token', e);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const [updatePushToken] = useMutation(UPDATE_PUSH_TOKEN);

  const signIn = useCallback(async (newToken: string) => {
    await SecureStore.setItemAsync("token", newToken);
    setToken(newToken);
  }, []);

  const signOut = useCallback(async () => {
    // Best-effort, using the still-valid token — clear this device's push
    // token so a signed-out user stops receiving pushes on it.
    try {
      await updatePushToken({ variables: { pushToken: null } });
    } catch {}
    await SecureStore.deleteItemAsync("token");
    setToken(null);
  }, [updatePushToken]);

  useEffect(() => {
    signOutRef = signOut;
    return () => {
      signOutRef = null;
    };
  }, [signOut]);

  // A stored token can be stale (expired/revoked) without the server ever
  // raising a GraphQL/network error for it — some backends just resolve
  // `me` to null for an unrecognized token. Catch that case here too, since
  // routing only checks that a token string exists, not that it still works.
  const { data: meCheck, loading: meCheckLoading, error: meCheckError } = useQuery<{
    me: { id: string } | null;
  }>(ME_QUERY, { skip: !token, fetchPolicy: "network-only" });

  useEffect(() => {
    if (!token || meCheckLoading || meCheckError) return;
    if (meCheck && meCheck.me == null) {
      // The server no longer knows this token: sign out once the current
      // render has finished (signing out clears state).
      const t = setTimeout(() => {
        signOut();
      }, 0);
      return () => clearTimeout(t);
    }
  }, [token, meCheck, meCheckLoading, meCheckError, signOut]);

  // Register this device for push once we have a confirmed, valid session.
  // Best-effort: failures here should never affect sign-in.
  useEffect(() => {
    if (!token || !meCheck?.me) return;
    (async () => {
      const pushToken = await registerForPushNotificationsAsync();
      if (pushToken) {
        updatePushToken({ variables: { pushToken } }).catch(() => {});
      }
    })();
  }, [token, meCheck?.me, updatePushToken]);

  const value = useMemo(() => ({
    token,
    signIn,
    signOut,
    isLoading
  }), [token, signIn, signOut, isLoading]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};