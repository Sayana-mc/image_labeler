import { ShapeItem } from '../types';

export interface Point {
  x: number;
  y: number;
}

/**
 * Snaps end point (x2, y2) horizontally or vertically relative to (x1, y1) when Shift is held.
 */
export function snapLineEndpoint(start: Point, end: Point): Point {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x: end.x, y: start.y };
  }
  return { x: start.x, y: end.y };
}

/**
 * Returns the center point of a shape in image coordinates.
 */
export function getShapeCenter(shape: ShapeItem): Point {
  if (
    (shape.type === 'line' || shape.type === 'arrow') &&
    shape.x1 !== undefined &&
    shape.y1 !== undefined &&
    shape.x2 !== undefined &&
    shape.y2 !== undefined
  ) {
    return {
      x: (shape.x1 + shape.x2) / 2,
      y: (shape.y1 + shape.y2) / 2,
    };
  }
  return {
    x: shape.x + shape.width / 2,
    y: shape.y + shape.height / 2,
  };
}

/**
 * Rotates a point around a center by `angleDeg` degrees.
 */
export function rotatePointAround(pt: Point, center: Point, angleDeg: number): Point {
  if (!angleDeg) return pt;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = pt.x - center.x;
  const dy = pt.y - center.y;
  return {
    x: center.x + dx * cos - dy * sin,
    y: center.y + dx * sin + dy * cos,
  };
}

/**
 * Computes normalized bounding box { x, y, width, height } from two endpoints.
 */
export function boundsFromEndpoints(p1: Point, p2: Point) {
  const x = Math.min(p1.x, p2.x);
  const y = Math.min(p1.y, p2.y);
  const width = Math.abs(p2.x - p1.x);
  const height = Math.abs(p2.y - p1.y);
  return { x, y, width, height };
}
