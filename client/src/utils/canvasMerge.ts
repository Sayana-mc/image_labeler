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
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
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
  format: 'png' | 'jpeg' = 'png',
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

  // 1. Draw base image
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  // 2. Draw brush strokes (on top of image, below labels)
  for (const stroke of strokes) {
    if (!stroke.points || stroke.points.length === 0) continue;
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.size;
    ctx.globalAlpha = stroke.opacity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
    for (let i = 1; i < stroke.points.length; i++) {
      ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 3. Sort labels by zIndex
  const sortedLabels = [...labels].sort((a, b) => a.zIndex - b.zIndex);

  // 4. Draw pointer lines & multiline lines
  for (const label of sortedLabels) {
    if (label.visible === false) continue;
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

      // Draw multi-segment line through all waypoints
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Draw end cap (arrowhead or dot)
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
  }

  // 5. Draw label boxes & text
  for (const label of sortedLabels) {
    if (label.visible === false) continue;

    ctx.save();
    const fontSize = label.fontSize || 16;
    const padding = label.padding || 8;
    const fontFamily = label.fontFamily || 'Inter, -apple-system, sans-serif';

    ctx.font = `600 ${fontSize}px ${fontFamily}`;

    const lines = label.text.split(/\r?\n/);
    const lineHeightMultiplier = label.lineHeight || 1.35;
    const lineHeight = fontSize * lineHeightMultiplier;

    // Measure maximum line width
    let maxLineWidth = 20;
    for (const line of lines) {
      const metrics = ctx.measureText(line);
      if (metrics.width > maxLineWidth) {
        maxLineWidth = metrics.width;
      }
    }

    const boxWidth = maxLineWidth + padding * 2;
    const boxHeight = lines.length * lineHeight + padding * 2;

    const boxX = label.x;
    const boxY = label.y;
    const centerX = boxX + boxWidth / 2;
    const centerY = boxY + boxHeight / 2;
    const rotation = label.rotation || 0;

    // Apply rotation transform around center
    ctx.translate(centerX, centerY);
    if (rotation !== 0) {
      ctx.rotate((rotation * Math.PI) / 180);
    }

    const halfW = boxWidth / 2;
    const halfH = boxHeight / 2;

    const isTransparent = !label.backgroundColor || label.backgroundColor === 'transparent';

    // Background pill/box
    if (!isTransparent) {
      // Shadow
      ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 3;

      ctx.fillStyle = label.backgroundColor || 'rgba(15, 23, 42, 0.9)';
      roundRect(ctx, -halfW, -halfH, boxWidth, boxHeight, label.borderRadius ?? 6);
      ctx.fill();
    }

    // Border
    if (!isTransparent && label.borderWidth > 0 && label.borderColor && label.borderColor !== 'transparent') {
      ctx.shadowColor = 'transparent'; // reset shadow for stroke
      ctx.lineWidth = label.borderWidth;
      ctx.strokeStyle = label.borderColor;
      roundRect(ctx, -halfW, -halfH, boxWidth, boxHeight, label.borderRadius ?? 6);
      ctx.stroke();
    }

    // Text - render each line
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = label.textColor || (isTransparent ? '#0f172a' : '#ffffff');
    ctx.textBaseline = 'top';
    lines.forEach((line, index) => {
      ctx.fillText(
        line,
        -halfW + padding,
        -halfH + padding + index * lineHeight + (lineHeight - fontSize) / 2
      );
    });

    ctx.restore();
  }

  const mimeType = format === 'jpeg' ? 'image/jpeg' : 'image/png';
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
