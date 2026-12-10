export const ADMIN_IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp,image/avif';
export const ADMIN_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

const allowedImageTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);

export function validateAdminImage(file: File): string | null {
  if (!allowedImageTypes.has(file.type)) {
    return `${file.name}: use a JPG, PNG, WebP or AVIF image.`;
  }
  if (file.size > ADMIN_IMAGE_MAX_BYTES) {
    return `${file.name}: the image is larger than 5 MB.`;
  }
  return null;
}

export function droppedImage(event: DragEvent): File | null {
  return event.dataTransfer?.files?.[0] ?? null;
}
