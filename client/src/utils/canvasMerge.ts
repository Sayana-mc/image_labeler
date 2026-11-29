import { LabelItem, DrawingStroke, getLabelPointerLines } from '../types';
import { getResolvedLinePoints, calculateArrowhead } from './lineUtils';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function isZeroLengthStroke(points: { x: number; y: number }[]): boolean {
  if (points.length <= 1) return true;
  const first = points[0];
  return points.every((p) => p.x === first.x && p.y === first.y);
}

/**
 * Loads an image into an HTMLImageElement
 */
export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(new Error(`Failed to load image: ${err}`));
    img.src = src;
  });
}

/**
 * Merges labels and drawing strokes onto the original image at full native resolution
 */
export async function mergeAndExportClientCanvas(
  imageSrc: string,
  labels: LabelItem[],
  strokes: DrawingStroke[] = [],
  format: 'png' | 'jpeg' | 'webp' = 'png',
  quality: number = 0.95
): Promise<string> {
  const img = await loadImage(imageSrc);

  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth || img.width;
  canvas.height = img.naturalHeight || img.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to get 2D canvas context');
  }

  // 1. Draw base image (flatten onto white for JPEG which has no alpha channel)
  if (format === 'jpeg') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // 2. Draw brush & eraser strokes (on top of image, below labels)
  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length === 0) continue;
    ctx.save();
    ctx.globalAlpha = stroke.opacity ?? 1;

    if (isZeroLengthStroke(stroke.points)) {
      // Single-point click or zero-distance drag: SVG strokeLinecap="round" renders a circle
      ctx.fillStyle = stroke.color;
      ctx.beginPath();
      ctx.arc(stroke.points[0].x, stroke.points[0].y, (stroke.size || 2) / 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 3. Sort labels by zIndex and render each label's pointer lines + box/text in stacking order
  const sortedLabels = [...labels].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));

  for (const label of sortedLabels) {
    if (label.visible === false) continue;

    // 3a. Pointer lines & multiline lines (at label.zIndex - 1)
    const pointerLines = getLabelPointerLines(label);
    for (const line of pointerLines) {
      const points = getResolvedLinePoints(label, line);
      if (points.length < 2) continue;

      ctx.save();
      const strokeColor = line.color || label.textColor || '#38bdf8';
      const strokeWidth = line.width || 2;
      ctx.strokeStyle = strokeColor;
      ctx.fillStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (line.style === 'dashed') {
        ctx.setLineDash([5, 3]);
      } else if (line.style === 'dotted') {
        ctx.setLineDash([2, 3]);
      } else {
        ctx.setLineDash([]);
      }

      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      const lastPoint = points[points.length - 1];
      const prevPoint = points[points.length - 2] || points[0];

      if (line.arrowType === 'arrow') {
        const arrow = calculateArrowhead(prevPoint, lastPoint, 10 + strokeWidth * 1.5);
        ctx.beginPath();
        ctx.moveTo(arrow[0].x, arrow[0].y);
        ctx.lineTo(arrow[1].x, arrow[1].y);
        ctx.lineTo(arrow[2].x, arrow[2].y);
        ctx.closePath();
        ctx.fill();
      } else if (line.arrowType === 'dot') {
        ctx.beginPath();
        ctx.arc(lastPoint.x, lastPoint.y, Math.max(4, strokeWidth * 2), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    // 3b. Label box & text (matching DOM border-box layout)
    ctx.save();
    const fontSize = label.fontSize ?? 16;
    const padding = label.padding ?? 8;
    const fontFamily = label.fontFamily || 'Inter, -apple-system, sans-serif';

    ctx.font = `600 ${fontSize}px ${fontFamily}`;

    const lines = label.text.split(/\r?\n/);
    const lineHeightMultiplier = label.lineHeight ?? 1.35;
    const lineHeight = fontSize * lineHeightMultiplier;

    let maxLineWidth = 0;
    for (const line of lines) {
      const metrics = ctx.measureText(line);
      if (metrics.width > maxLineWidth) {
        maxLineWidth = metrics.width;
      }
    }

    const isTransparent = !label.backgroundColor || label.backgroundColor === 'transparent';
    const hasBorder =
      !isTransparent &&
      (label.borderWidth ?? 0) > 0 &&
      Boolean(label.borderColor) &&
      label.borderColor !== 'transparent';
    const effectiveBorderWidth = hasBorder ? label.borderWidth : 0;

    const boxWidth = maxLineWidth + padding * 2 + effectiveBorderWidth * 2;
    const boxHeight = lines.length * lineHeight + padding * 2 + effectiveBorderWidth * 2;

    const boxX = label.x;
    const boxY = label.y;
    const centerX = boxX + boxWidth / 2;
    const centerY = boxY + boxHeight / 2;
    const rotation = label.rotation || 0;

    ctx.translate(centerX, centerY);
    if (rotation !== 0) {
      ctx.rotate((rotation * Math.PI) / 180);
    }

    const halfW = boxWidth / 2;
    const halfH = boxHeight / 2;
    const borderRadius = label.borderRadius ?? 6;

    // Background pill/box
    if (!isTransparent) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;

      ctx.fillStyle = label.backgroundColor || 'rgba(15, 23, 42, 0.9)';
      roundRect(ctx, -halfW, -halfH, boxWidth, boxHeight, borderRadius);
      ctx.fill();
    }

    // Border (inset by half stroke width to match CSS border-box)
    if (hasBorder) {
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = effectiveBorderWidth;
      ctx.strokeStyle = label.borderColor;
      const inset = effectiveBorderWidth / 2;
      roundRect(
        ctx,
        -halfW + inset,
        -halfH + inset,
        boxWidth - effectiveBorderWidth,
        boxHeight - effectiveBorderWidth,
        Math.max(0, borderRadius - inset)
      );
      ctx.stroke();
    }

    // Text - render each line vertically centered in its lineHeight box
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = label.textColor || (isTransparent ? '#0f172a' : '#ffffff');
    ctx.textBaseline = 'middle';
    lines.forEach((line, index) => {
      ctx.fillText(
        line,
        -halfW + padding + effectiveBorderWidth,
        -halfH + padding + effectiveBorderWidth + index * lineHeight + lineHeight / 2
      );
    });

    ctx.restore();
  }

  const mimeType = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  return canvas.toDataURL(mimeType, quality);
}

/**
 * Triggers browser download of a dataURL
 */
export function downloadDataUrl(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
