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

export interface MergeRequest {
  imageSrc: string; // base64 or server-relative URL
  imageWidth: number;
  imageHeight: number;
  labels: LabelItem[];
  strokes?: DrawingStroke[];
  format?: 'png' | 'jpeg' | 'webp';
  quality?: number;
}
