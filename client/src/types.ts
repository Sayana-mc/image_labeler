export interface LabelItem {
  id: string;
  text: string;
  x: number; // pixel position relative to natural image dimensions
  y: number;
  fontSize: number;
  fontFamily: string;
  textColor: string;
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  padding: number;
  hasPointer?: boolean;
  pointerTarget?: { x: number; y: number };
  pointerLines?: PointerLine[]; // multiple pointer lines & multiline/polyline segments
  visible: boolean;
  zIndex: number;
  rotation?: number; // rotation in degrees (e.g. 0, 90, 180, 270)
  lineHeight?: number; // line-height multiplier (e.g. 1.0, 1.35, 1.6)
}

export interface PointerLine {
  id: string;
  target: { x: number; y: number }; // component target location
  waypoints?: { x: number; y: number }[]; // intermediate bend points for multiline lines
  lineType?: 'straight' | 'elbow' | 'polyline'; // straight or 90° elbow bend or polyline
  arrowType?: 'arrow' | 'dot' | 'none'; // head shape
  color?: string; // line stroke color
  width?: number; // line width in px
  style?: 'solid' | 'dashed' | 'dotted'; // stroke pattern
}

export function getLabelPointerLines(label: LabelItem): PointerLine[] {
  if (label.pointerLines && label.pointerLines.length > 0) {
    return label.pointerLines;
  }
  if (label.hasPointer && label.pointerTarget) {
    return [
      {
        id: `pl-${label.id}-default`,
        target: label.pointerTarget,
        lineType: 'straight',
        arrowType: 'dot',
        style: 'dashed',
        width: 2,
      },
    ];
  }
  return [];
}

export interface SelectionBox {
  active: boolean;
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

export interface SampleImageInfo {
  id: string;
  name: string;
  description: string;
  width: number;
  height: number;
  svgDataUrl: string;
  defaultLabels: string[];
}

export interface ZoomState {
  scale: number;
  panX: number;
  panY: number;
}

export type BatchAlignType = 'left' | 'center-x' | 'right' | 'top' | 'center-y' | 'bottom' | 'distribute-x' | 'distribute-y';

export type ActiveTool = 'select' | 'brush' | 'eraser' | 'shape' | 'region';

export interface CutMaskItem {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ImagePatchItem {
  id: string;
  imageDataUrl: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number; // 0, 90, 180, 270 (or any angle)
  flipH?: boolean;
  flipV?: boolean;
  zIndex: number;
  visible?: boolean;
}

export type ShapeType = 'line' | 'arrow' | 'rectangle' | 'square' | 'circle' | 'ellipse';

export interface ShapeItem {
  id: string;
  type: ShapeType;
  x: number;
  y: number;
  width: number;
  height: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  color: string;
  strokeWidth: number;
  fillColor?: string;
  rotation?: number;
  zIndex: number;
  visible?: boolean;
}

export interface DrawingStroke {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  size: number;
  opacity: number;
  mode: 'brush' | 'highlighter' | 'eraser';
}
