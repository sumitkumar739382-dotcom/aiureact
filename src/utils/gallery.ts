import { resolveGalleryImage } from '../data/staticContent';
import type { DriveImageItem } from '../services/api';
import type { GalleryItem } from '../types';

export function mapDriveImagesToGallery(images: DriveImageItem[]): GalleryItem[] {
  return images.map((im, idx) => ({
    id: `gdrive_${im.fileId}`,
    title: im.caption || im.name || 'Festival Photo',
    caption: im.caption || im.name || '',
    day: Number(im.day || 1),
    imageKey: im.imageUrl,
    eventId: null,
    order: 1000 + idx,
  }));
}

export function combineApprovedGalleryItems(
  gallery: GalleryItem[],
  driveItems: GalleryItem[],
): GalleryItem[] {
  const approved = gallery.filter((g) => g.status !== 'pending');
  const seenIndex = new Map<string, number>();
  const combined: GalleryItem[] = [];

  for (const item of [...approved, ...driveItems]) {
    const resolved = (resolveGalleryImage(item.imageKey) || item.imageKey || '').trim();
    if (!resolved) continue;
    const existingIdx = seenIndex.get(resolved);
    if (existingIdx !== undefined) {
      const existing = combined[existingIdx];
      if (!existing.featured && item.featured) {
        combined[existingIdx] = { ...existing, featured: true };
      }
      continue;
    }
    seenIndex.set(resolved, combined.length);
    combined.push(item);
  }

  return combined;
}

export function selectFestivalSpiritPhotos(
  gallery: GalleryItem[],
  driveItems: GalleryItem[],
  maxPhotos = 18,
): GalleryItem[] {
  const combined = combineApprovedGalleryItems(gallery, driveItems);
  const sorted = [...combined].sort((a, b) => {
    const featDiff = Number(Boolean(b.featured)) - Number(Boolean(a.featured));
    if (featDiff !== 0) return featDiff;
    const dayDiff = (b.day || 0) - (a.day || 0);
    if (dayDiff !== 0) return dayDiff;
    return (a.order || 0) - (b.order || 0);
  });

  const featured = sorted.filter((item) => Boolean(item.featured));
  const others = sorted.filter((item) => !item.featured);
  const remainingSlots = Math.max(0, maxPhotos - featured.length);
  return [...featured, ...others.slice(0, remainingSlots)];
}
