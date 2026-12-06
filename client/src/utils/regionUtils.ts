import { CutMaskItem, ImagePatchItem } from '../types';
import { loadImage } from './canvasMerge';

export interface RegionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Extracts a lossless native-resolution PNG data URL for the given image region,
 * including any existing cut masks and image patches within that region.
 */
export async function extractImageRegionDataUrl(
  imageSrc: string,
  region: RegionRect,
  cutMasks: CutMaskItem[] = [],
  patches: ImagePatchItem[] = []
): Promise<string> {
  const rx = Math.max(0, Math.round(region.x));
  const ry = Math.max(0, Math.round(region.y));
  const rw = Math.max(1, Math.round(region.width));
  const rh = Math.max(1, Math.round(region.height));

  const img = await loadImage(imageSrc);
  const canvas = document.createElement('canvas');
  canvas.width = rw;
  canvas.height = rh;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to get 2D canvas context');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Draw the cropped portion of the base image at 1:1 native pixels
  ctx.drawImage(img, rx, ry, rw, rh, 0, 0, rw, rh);

  // Apply any cut masks in this region
  for (const mask of cutMasks) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(mask.x - rx, mask.y - ry, mask.width, mask.height);
  }

  // Draw any existing patches in this region
  const sortedPatches = [...patches].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  for (const patch of sortedPatches) {
    if (patch.visible === false) continue;
    const patchImg = await loadImage(patch.imageDataUrl);
    ctx.save();
    const cx = patch.x - rx + patch.width / 2;
    const cy = patch.y - ry + patch.height / 2;
    ctx.translate(cx, cy);
    if (patch.rotation) {
      ctx.rotate((patch.rotation * Math.PI) / 180);
    }
    ctx.scale(patch.flipH ? -1 : 1, patch.flipV ? -1 : 1);
    ctx.drawImage(patchImg, -patch.width / 2, -patch.height / 2, patch.width, patch.height);
    ctx.restore();
  }

  return canvas.toDataURL('image/png');
}
