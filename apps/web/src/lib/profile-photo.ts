export const PROFILE_PHOTO_TYPES = 'image/jpeg,image/png,image/webp';
const allowedTypes = new Set(PROFILE_PHOTO_TYPES.split(','));

export function validProfilePhoto(file: File) {
  return file.size > 0 && file.size <= 1024 * 1024 && allowedTypes.has(file.type);
}

export function readProfilePhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(new Error('Could not read the photo.'));
    reader.readAsDataURL(file);
  });
}
