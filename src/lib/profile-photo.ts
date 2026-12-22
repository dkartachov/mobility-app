import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Maximum width/height in pixels for saved profile photos, keeping cloud backups small. */
export const MAX_PROFILE_PHOTO_SIZE = 512;

/**
 * Picked photos are copied into the app's document directory because picker URIs point at
 * a cache the OS may clear. Only the file name is stored in the DB: the absolute container
 * path on iOS can change between app updates.
 */
const photoDir = new Directory(Paths.document, 'profile');

/** A photo's file, creating the directory if needed so the file can be written to. */
export function profilePhotoFile(fileName: string) {
  photoDir.create({ intermediates: true, idempotent: true });
  return new File(photoDir, fileName);
}

export function profilePhotoUri(fileName: string | null) {
  if (!fileName) return null;
  const file = new File(photoDir, fileName);
  return file.exists ? file.uri : null;
}

/** Opens the photo library, resizes the image to at most 512px JPEG, and returns the new file name. */
export async function pickProfilePhoto(): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: 'images',
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });
  if (result.canceled) return null;

  const asset = result.assets[0];
  const context = ImageManipulator.manipulate(asset.uri, {
    maxWidth: MAX_PROFILE_PHOTO_SIZE,
    maxHeight: MAX_PROFILE_PHOTO_SIZE,
  });
  if (asset.width > MAX_PROFILE_PHOTO_SIZE || asset.height > MAX_PROFILE_PHOTO_SIZE) {
    context.resize(
      asset.width >= asset.height ? { width: MAX_PROFILE_PHOTO_SIZE } : { height: MAX_PROFILE_PHOTO_SIZE }
    );
  }
  const rendered = await context.renderAsync();
  const resized = await rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });

  const source = new File(resized.uri);
  // A unique name per pick, so expo-image doesn't show a cached copy of the old photo.
  const fileName = `avatar-${Date.now()}.jpg`;

  photoDir.create({ intermediates: true, idempotent: true });
  await source.copy(new File(photoDir, fileName));
  return fileName;
}

export function deleteProfilePhoto(fileName: string | null) {
  if (!fileName) return;
  const file = new File(photoDir, fileName);
  if (file.exists) file.delete();
}
