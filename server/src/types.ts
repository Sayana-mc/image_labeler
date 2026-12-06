export interface LabelItem {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily?: string;
  textColor: string;
  backgroundColor: string;
  borderColor: string;
  borderWidth: number;
  borderRadius: number;
  padding: number;
  hasPointer?: boolean;
  pointerTarget?: { x: number; y: number };
  pointerLines?: PointerLine[];
  visible?: boolean;
  zIndex?: number;
  rotation?: number;
  lineHeight?: number;
}

export interface PointerLine {
  id: string;
  target: { x: number; y: number };
  waypoints?: { x: number; y: number }[];
  lineType?: 'straight' | 'elbow' | 'polyline';
  arrowType?: 'arrow' | 'dot' | 'none';
  color?: string;
  width?: number;
  style?: 'solid' | 'dashed' | 'dotted';
}

export interface DrawingStroke {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  size: number;
  opacity: number;
  mode: 'brush' | 'highlighter' | 'eraser';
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
  zIndex?: number;
  visible?: boolean;
}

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
  rotation?: number;
  flipH?: boolean;
  flipV?: boolean;
  zIndex?: number;
  visible?: boolean;
}

export interface MergeRequest {
  imageSrc: string; // base64 or server-relative URL
  imageWidth: number;
  imageHeight: number;
  labels: LabelItem[];
  strokes?: DrawingStroke[];
  shapes?: ShapeItem[];
  patches?: ImagePatchItem[];
  cutMasks?: CutMaskItem[];
  format?: 'png' | 'jpeg' | 'webp';
  quality?: number;
}
