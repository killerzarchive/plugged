import { Alert, Platform, Share } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

/** The server's public pages live here: /b/:businessId?p=:postId. */
export const SHARE_BASE_URL = "https://plugged-289i.onrender.com";

/** A link anyone can open, with or without the app: the business, showing this proof photo. */
export function proofShareLink(businessId: string | number, postId?: string | number | null): string {
  return `${SHARE_BASE_URL}/b/${businessId}${postId ? `?p=${postId}` : ""}`;
}

export interface ShareProofInput {
  businessId: string | number;
  postId?: string | number | null;
  businessName: string;
  /** "Austin, TX" */
  place?: string | null;
  /** Who posted the proof (first name used in the caption). */
  authorName?: string | null;
  /** The photo, or a video's still frame. */
  imageUrl?: string | null;
}

/** Download the proof photo into the cache so the share sheet gets a real image file. */
async function downloadImage(url: string, postId: string | number | null | undefined): Promise<string> {
  const target = new File(Paths.cache, `plugged-proof-${postId ?? Date.now()}.jpg`);
  if (target.exists) target.delete();
  const file = await File.downloadFileAsync(url, target);
  return file.uri;
}

/**
 * Share a proof post to other apps (Instagram, TikTok, Messages…) as the photo
 * plus a caption and a link back to the business on Plugged.
 * iOS sends the photo, caption and link together. Android's share sheet takes
 * either a photo or text, so it asks which to send.
 */
export async function shareProof(input: ShareProofInput): Promise<void> {
  const first = input.authorName?.trim().split(/\s+/)[0];
  const link = proofShareLink(input.businessId, input.postId);
  const caption = `${first ? `${first} supported` : "Supporting"} ${input.businessName}${
    input.place ? ` in ${input.place}` : ""
  } on Plugged.`;
  const message = `${caption}\n${link}`;

  const shareText = () => Share.share({ message, title: input.businessName });

  if (!input.imageUrl) {
    await shareText();
    return;
  }

  if (Platform.OS === "ios") {
    const uri = await downloadImage(input.imageUrl, input.postId);
    await Share.share({ url: uri, message });
    return;
  }

  // Android: one or the other.
  await new Promise<void>((resolve, reject) => {
    Alert.alert("Share proof", "Send the photo (for stories and posts) or the link (for messages)?", [
      { text: "Cancel", style: "cancel", onPress: () => resolve() },
      {
        text: "Link",
        onPress: () => {
          shareText().then(() => resolve(), reject);
        },
      },
      {
        text: "Photo",
        onPress: () => {
          (async () => {
            if (!(await Sharing.isAvailableAsync())) {
              await shareText();
              return;
            }
            const uri = await downloadImage(input.imageUrl!, input.postId);
            await Sharing.shareAsync(uri, { mimeType: "image/jpeg", dialogTitle: caption });
          })().then(() => resolve(), reject);
        },
      },
    ]);
  });
}
