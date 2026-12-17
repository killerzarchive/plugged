import { ApolloClient, ApolloLink, from, HttpLink, InMemoryCache, Observable } from "@apollo/client";
import { CombinedGraphQLErrors, ServerError } from "@apollo/client/errors";
import { ErrorLink } from "@apollo/client/link/error";
import { forceSignOut } from "@/contexts/auth";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";

const httpLink = new HttpLink({
  uri: "https://plugged-289i.onrender.com",
});

const authMiddleware = new ApolloLink((operation, forward) =>
  new Observable((observer) => {
    SecureStore.getItemAsync("token")
      .then((token) => {
        operation.setContext(({ headers = {} }: { headers: Record<string, string> }) => ({
          headers: {
            ...headers,
            authorization: token ? `Bearer ${token}` : "",
          },
        }));
        forward(operation).subscribe(observer);
      })
      .catch(observer.error.bind(observer));
  })
);

// A stored token can go stale (revoked, expired) without the app ever
// noticing — routing only checks that a token string exists. If the server
// rejects a request as unauthenticated, clear it here so the user is bounced
// back to the landing/login flow instead of sitting in the app with no data.
const errorLink = new ErrorLink(({ error }) => {
  const isUnauthenticated =
    (CombinedGraphQLErrors.is(error) &&
      error.errors.some((e) => e.extensions?.code === "UNAUTHENTICATED")) ||
    (error instanceof ServerError && error.statusCode === 401);

  if (isUnauthenticated) {
    forceSignOut().then(() => router.replace("/landing"));
  }
});

export const client = new ApolloClient({
  link: from([errorLink, authMiddleware, httpLink]),
  cache: new InMemoryCache(),
  defaultOptions: {
    watchQuery: {
      fetchPolicy: "cache-and-network",
    },
  },
});
