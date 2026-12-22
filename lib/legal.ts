import * as WebBrowser from "expo-web-browser";
import { SHARE_BASE_URL } from "@/lib/shareProof";

/** The public Terms of Service and Privacy Policy pages, served by the Plugged server. */
export const TERMS_URL = `${SHARE_BASE_URL}/terms`;
export const PRIVACY_URL = `${SHARE_BASE_URL}/privacy`;

/** Opens a legal page in the in-app browser sheet. */
export async function openLegal(kind: "terms" | "privacy"): Promise<void> {
  try {
    await WebBrowser.openBrowserAsync(kind === "terms" ? TERMS_URL : PRIVACY_URL);
  } catch {
    // Nothing to recover: the page simply didn't open.
  }
}
