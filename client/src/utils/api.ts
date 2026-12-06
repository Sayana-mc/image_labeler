import { LabelItem, SampleImageInfo } from '../types';

export interface UploadResponse {
  url: string;
  originalName: string;
  size: number;
  width: number;
  height: number;
  format: string;
}

export interface MergeResponse {
  success: boolean;
  dataUrl: string;
  format: string;
  byteLength: number;
}

export async function uploadImageToServer(file: File): Promise<UploadResponse> {
  const formData = new FormData();
  formData.append('image', file);

  const res = await fetch('/api/upload', {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Upload failed: ${errorText}`);
  }

  return await res.json();
}

export async function mergeOnServer(
  imageSrc: string,
  imageWidth: number,
  imageHeight: number,
  labels: LabelItem[],
  strokes: import('../types').DrawingStroke[] = [],
  format: 'png' | 'jpeg' = 'png',
  shapes: import('../types').ShapeItem[] = [],
  patches: import('../types').ImagePatchItem[] = [],
  cutMasks: import('../types').CutMaskItem[] = []
): Promise<MergeResponse> {
  const res = await fetch('/api/merge', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      imageSrc,
      imageWidth,
      imageHeight,
      labels,
      strokes,
      shapes,
      patches,
      cutMasks,
      format,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Server merge failed: ${errorText}`);
  }

  return await res.json();
}

export async function fetchServerSamples(): Promise<SampleImageInfo[]> {
  try {
    const res = await fetch('/api/samples');
    if (!res.ok) throw new Error('Failed to fetch samples');
    return await res.json();
  } catch (err) {
    console.warn('Could not load samples from backend:', err);
    return [];
  }
}
