import * as ImagePicker from 'expo-image-picker';
import { getPublicUrl, supabase, SUPABASE_ANON_KEY, SUPABASE_URL } from './supabase';

export interface UploadResult {
  path: string;
  publicUrl: string;
}

const BUCKET = 'posts'; // Ensure this bucket exists in Supabase Storage

export async function pickPostMedia(): Promise<string | null> {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (status !== 'granted') {
    throw new Error('Permission to access media library is required');
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    // allow both images and videos
    mediaTypes: ImagePicker.MediaTypeOptions.All,
    quality: 0.9,
    allowsEditing: false,
  });

  if (result.canceled) return null;
  const asset = result.assets?.[0];
  return asset?.uri ?? null;
}

export async function uploadPostMedia(uri: string): Promise<UploadResult> {
  const ext = uri.split('.').pop()?.toLowerCase() || 'jpg';
  const videoExts = ['mp4', 'mov', 'm4v', 'webm', 'mkv', 'avi'];
  const rand = Math.random().toString(36).slice(2);
  const filePath = `${Date.now()}_${rand}.${ext}`;

  const response = await fetch(uri);
  const arrayBuffer = await response.arrayBuffer();

  // choose content type based on extension
  let contentType = `image/${ext}`;
  if (videoExts.includes(ext)) {
    // map common extension to mime type
    if (ext === 'mov') contentType = 'video/quicktime';
    else contentType = `video/${ext}`;
  }

  const { data, error } = await supabase.storage.from(BUCKET).upload(
    filePath,
    arrayBuffer,
    {
      contentType,
      upsert: true,
    }
  );

  if (error) throw error;
  const publicUrl = await getPublicUrl(BUCKET, data?.path || filePath);
  return { path: data?.path || filePath, publicUrl };
}

/**
 * Uploads a file straight from disk with upload progress (0 to 1), for proof
 * videos, which are big enough that people should see it moving.
 */
export function uploadPostMediaWithProgress(
  uri: string,
  onProgress: (fraction: number) => void,
): Promise<UploadResult> {
  const ext = uri.split('.').pop()?.toLowerCase() || 'mp4';
  const contentType = ext === 'mov' ? 'video/quicktime' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : `video/${ext}`;
  const filePath = `${Date.now()}_${Math.random().toString(36).slice(2)}.${ext}`;

  return new Promise((resolve, reject) => {
    const form = new FormData();
    // React Native sends a { uri, name, type } part by streaming the file.
    form.append('file', { uri, name: filePath, type: contentType } as unknown as Blob);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${SUPABASE_URL}/storage/v1/object/${BUCKET}/${filePath}`);
    xhr.setRequestHeader('Authorization', `Bearer ${SUPABASE_ANON_KEY}`);
    xhr.setRequestHeader('apikey', SUPABASE_ANON_KEY);
    xhr.setRequestHeader('x-upsert', 'true');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
    };
    xhr.onload = async () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve({ path: filePath, publicUrl: await getPublicUrl(BUCKET, filePath) });
      } else {
        reject(new Error(`Upload failed (${xhr.status}): ${xhr.responseText.slice(0, 200)}`));
      }
    };
    xhr.onerror = () => reject(new Error('Upload failed. Check your connection and try again.'));
    xhr.send(form);
  });
}
