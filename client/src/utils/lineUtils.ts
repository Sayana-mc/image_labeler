import { LabelItem, PointerLine, getLabelPointerLines } from '../types';

export interface Point {
  x: number;
  y: number;
}

export interface LabelBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

export function estimateLabelBounds(label: LabelItem): LabelBounds {
  const fontSize = label.fontSize || 16;
  const padding = label.padding || 8;
  const lineHeightMultiplier = label.lineHeight || 1.35;
  const lineHeight = fontSize * lineHeightMultiplier;

  const lines = label.text.split(/\r?\n/);
  const maxLineLen = Math.max(...lines.map((l) => l.length), 1);
  const estimatedWidth = Math.max(maxLineLen * fontSize * 0.65, 30) + padding * 2;
  const estimatedHeight = lines.length * lineHeight + padding * 2;

  const x = label.x;
  const y = label.y;
  const width = estimatedWidth;
  const height = estimatedHeight;

  return {
    x,
    y,
    width,
    height,
    cx: x + width / 2,
    cy: y + height / 2,
  };
}

/**
 * Finds the cleanest anchor point on the label boundary closest to the next target point
 */
export function getBestAnchorPoint(bounds: LabelBounds, nextPoint: Point): Point {
  const dx = nextPoint.x - bounds.cx;
  const dy = nextPoint.y - bounds.cy;

  // Determine which side of the rectangle is closest to the direction
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);

  // If mostly horizontal
  if (absDx * (bounds.height / bounds.width) >= absDy) {
    if (dx > 0) {
      // Right edge
      return { x: bounds.x + bounds.width, y: bounds.cy };
    } else {
      // Left edge
      return { x: bounds.x, y: bounds.cy };
    }
  } else {
    if (dy > 0) {
      // Bottom edge
      return { x: bounds.cx, y: bounds.y + bounds.height };
    } else {
      // Top edge
      return { x: bounds.cx, y: bounds.y };
    }
  }
}

/**
 * Computes all ordered points along the pointer line from label anchor to target
 */
export function getResolvedLinePoints(label: LabelItem, line: PointerLine): Point[] {
  const bounds = estimateLabelBounds(label);
  const firstDest = line.waypoints && line.waypoints.length > 0 ? line.waypoints[0] : line.target;
  const start = getBestAnchorPoint(bounds, firstDest);

  if (line.waypoints && line.waypoints.length > 0) {
    return [start, ...line.waypoints, line.target];
  }

  // Automatic orthogonal elbow if requested and no manual waypoints
  if (line.lineType === 'elbow') {
    // Knee bend
    const midX = start.x + (line.target.x - start.x) * 0.6;
    return [
      start,
      { x: midX, y: start.y },
      { x: midX, y: line.target.y },
      line.target,
    ];
  }

  // Default straight line
  return [start, line.target];
}

/**
 * Calculates vertices of an arrowhead triangle at the target point
 */
export function calculateArrowhead(from: Point, to: Point, size: number = 10): [Point, Point, Point] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const angle1 = angle + Math.PI * 0.85;
  const angle2 = angle - Math.PI * 0.85;

  return [
    to,
    {
      x: to.x + size * Math.cos(angle1),
      y: to.y + size * Math.sin(angle1),
    },
    {
      x: to.x + size * Math.cos(angle2),
      y: to.y + size * Math.sin(angle2),
    },
  ];
}
