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
  const seen = new Set<string>();
  const combined: GalleryItem[] = [];

  for (const item of [...approved, ...driveItems]) {
    const resolved = (resolveGalleryImage(item.imageKey) || item.imageKey || '').trim();
    if (!resolved || seen.has(resolved)) continue;
    seen.add(resolved);
    combined.push(item);
  }

  return combined;
}
