import React, { useRef, useState, useEffect, useCallback } from 'react';
import {
  LabelItem,
  SelectionBox,
  ZoomState,
  ActiveTool,
  DrawingStroke,
  PointerLine,
  ShapeItem,
  ShapeType,
  ImagePatchItem,
  CutMaskItem,
  getLabelPointerLines
} from '../types';
import { LabelItemView } from './LabelItemView';
import { calculateArrowhead } from '../utils/lineUtils';
import { snapLineEndpoint, getShapeCenter, rotatePointAround, boundsFromEndpoints } from '../utils/shapeUtils';
import { RegionRect } from '../utils/regionUtils';
import { Upload, Hand, Move, MousePointer, Paintbrush, Eraser, RotateCw, Shapes, BoxSelect } from 'lucide-react';

interface CanvasAreaProps {
  imageUrl: string;
  imageWidth: number;
  imageHeight: number;
  labels: LabelItem[];
  selectedIds: string[];
  zoom: ZoomState;
  onZoomChange: (newZoom: ZoomState) => void;
  onLabelsChange: (newLabels: LabelItem[]) => void;
  onSelectLabels: (ids: string[]) => void;
  onToggleSelectLabel: (id: string, isMulti: boolean) => void;
  onImageDrop: (file: File) => void;
  onImageLoad: (width: number, height: number) => void;

  // Painting Brush & Tool props
  activeTool?: ActiveTool;
  brushSize?: number;
  brushColor?: string;
  brushOpacity?: number;
  strokes?: DrawingStroke[];
  onStrokesChange?: (newStrokes: DrawingStroke[]) => void;

  // Shapes props
  shapeType?: ShapeType;
  shapeColor?: string;
  shapeStrokeWidth?: number;
  shapes?: ShapeItem[];
  selectedShapeIds?: string[];
  onShapesChange?: (newShapes: ShapeItem[]) => void;
  onSelectShapes?: (ids: string[]) => void;

  // Region Selection & Image Patch Transform props
  patches?: ImagePatchItem[];
  cutMasks?: CutMaskItem[];
  selectedPatchIds?: string[];
  regionSelection?: RegionRect | null;
  onPatchesChange?: (newPatches: ImagePatchItem[]) => void;
  onSelectPatches?: (ids: string[]) => void;
  onRegionSelectionChange?: (rect: RegionRect | null) => void;
  onLiftRegion?: (rect: RegionRect) => Promise<ImagePatchItem | null>;
}

function strokeToSvgPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    return `M ${points[0].x} ${points[0].y} L ${points[0].x + 0.1} ${points[0].y + 0.1}`;
  }
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    path += ` L ${points[i].x} ${points[i].y}`;
  }
  return path;
}

function distToSegmentSq(
  p: { x: number; y: number },
  v: { x: number; y: number },
  w: { x: number; y: number }
): number {
  const l2 = (v.x - w.x) ** 2 + (v.y - w.y) ** 2;
  if (l2 === 0) return (p.x - v.x) ** 2 + (p.y - v.y) ** 2;
  let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  const projX = v.x + t * (w.x - v.x);
  const projY = v.y + t * (w.y - v.y);
  return (p.x - projX) ** 2 + (p.y - projY) ** 2;
}

export const CanvasArea: React.FC<CanvasAreaProps> = ({
  imageUrl,
  imageWidth,
  imageHeight,
  labels,
  selectedIds,
  zoom,
  onZoomChange,
  onLabelsChange,
  onSelectLabels,
  onToggleSelectLabel,
  onImageDrop,
  onImageLoad,
  activeTool = 'select',
  brushSize = 10,
  brushColor = '#ef4444',
  brushOpacity = 1,
  strokes = [],
  onStrokesChange,
  shapeType = 'line',
  shapeColor = '#ef4444',
  shapeStrokeWidth = 2,
  shapes = [],
  selectedShapeIds = [],
  onShapesChange,
  onSelectShapes,
  patches = [],
  cutMasks = [],
  selectedPatchIds = [],
  regionSelection = null,
  onPatchesChange,
  onSelectPatches,
  onRegionSelectionChange,
  onLiftRegion,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);

  // Interaction modes
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });

  // Marquee selection box in image coordinates
  const [marquee, setMarquee] = useState<SelectionBox>({
    active: false,
    startX: 0,
    startY: 0,
    currentX: 0,
    currentY: 0,
  });

  // Dragging label items state
  const isDraggingLabelsRef = useRef(false);
  const dragStartMouseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const initialPositionsRef = useRef<Record<string, { x: number; y: number }>>({});

  // Pointer Pin & Waypoint dragging state
  const draggingPinRef = useRef<{ labelId: string; lineId: string } | null>(null);
  const draggingWaypointRef = useRef<{
    labelId: string;
    lineId: string;
    index: number;
  } | null>(null);

  // Rotation dragging state
  const rotatingLabelIdRef = useRef<string | null>(null);
  const rotatingCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Resize dragging state
  const resizingRef = useRef<{
    labelId: string;
    corner: 'se' | 'sw' | 'ne' | 'nw';
    startMouseClientX: number;
    startMouseClientY: number;
    startFontSize: number;
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    rotation: number;
  } | null>(null);

  // Live painting brush stroke state
  const [currentStroke, setCurrentStroke] = useState<DrawingStroke | null>(null);
  const isDrawingRef = useRef(false);
  const eraserActionRef = useRef<'strokes' | 'whiteout' | null>(null);
  const currentStrokeRef = useRef<DrawingStroke | null>(null);
  const strokesRef = useRef<DrawingStroke[]>(strokes);
  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  // Shape drawing & editing state
  const [activeShape, setActiveShape] = useState<ShapeItem | null>(null);
  const activeShapeRef = useRef<ShapeItem | null>(null);
  const isDrawingShapeRef = useRef(false);
  const shapeStartPointRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const shapesRef = useRef<ShapeItem[]>(shapes);
  useEffect(() => {
    shapesRef.current = shapes;
  }, [shapes]);

  const isDraggingShapesRef = useRef(false);
  const initialShapePositionsRef = useRef<
    Record<string, { x: number; y: number; x1?: number; y1?: number; x2?: number; y2?: number }>
  >({});

  const resizingShapeRef = useRef<{
    shapeId: string;
    corner: 'se' | 'sw' | 'ne' | 'nw';
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    rotation: number;
    isSquareOrCircle: boolean;
    startCenter: { x: number; y: number };
    startMouseLocal: { x: number; y: number };
  } | null>(null);

  const resizingLineEndpointRef = useRef<{
    shapeId: string;
    endpoint: 'start' | 'end';
    fixedPoint: { x: number; y: number };
  } | null>(null);

  const rotatingShapeIdRef = useRef<string | null>(null);
  const rotatingShapeCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Region selection & ImagePatch transform state
  const isSelectingRegionRef = useRef(false);
  const regionStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const regionSelectionRef = useRef<RegionRect | null>(regionSelection);
  useEffect(() => {
    regionSelectionRef.current = regionSelection;
  }, [regionSelection]);
  const patchesRef = useRef<ImagePatchItem[]>(patches);
  useEffect(() => {
    patchesRef.current = patches;
  }, [patches]);

  const isDraggingPatchRef = useRef(false);
  const initialPatchPositionsRef = useRef<Record<string, { x: number; y: number }>>({});

  const resizingPatchRef = useRef<{
    patchId: string;
    corner: 'se' | 'sw' | 'ne' | 'nw';
    startX: number;
    startY: number;
    startWidth: number;
    startHeight: number;
    rotation: number;
    startCenter: { x: number; y: number };
    startMouseLocal: { x: number; y: number };
  } | null>(null);

  const rotatingPatchIdRef = useRef<string | null>(null);
  const rotatingPatchCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Mouse client coordinates for visual brush cursor ring
  const [mouseClientPos, setMouseClientPos] = useState<{ x: number; y: number } | null>(null);

  // Drag and drop image files onto canvas
  const [isDragOver, setIsDragOver] = useState(false);

  // Listen for spacebar to toggle pan mode
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !e.repeat &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        setIsSpacePressed(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setIsSpacePressed(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Convert viewport client coords (clientX, clientY) to natural image coords
  const clientToImageCoords = useCallback(
    (clientX: number, clientY: number) => {
      // 1. Primary accurate method: Use image element's actual rendered bounding box
      if (imageRef.current && imageWidth > 0 && imageHeight > 0) {
        const rect = imageRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const imageX = (clientX - rect.left) * (imageWidth / rect.width);
          const imageY = (clientY - rect.top) * (imageHeight / rect.height);
          return { x: imageX, y: imageY };
        }
      }
      // 2. Fallback: using container and zoom state
      if (!containerRef.current) return { x: 0, y: 0 };
      const containerRect = containerRef.current.getBoundingClientRect();
      const xInContainer = clientX - containerRect.left;
      const yInContainer = clientY - containerRect.top;

      // Reverse pan and scale
      const imageX = (xInContainer - zoom.panX) / zoom.scale;
      const imageY = (yInContainer - zoom.panY) / zoom.scale;
      return { x: imageX, y: imageY };
    },
    [imageWidth, imageHeight, zoom]
  );

  // Wheel zoom handler centered around mouse pointer
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (!containerRef.current) return;

    const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
    const newScale = Math.min(Math.max(zoom.scale * zoomFactor, 0.15), 6);

    const containerRect = containerRef.current.getBoundingClientRect();
    const mouseX = e.clientX - containerRect.left;
    const mouseY = e.clientY - containerRect.top;

    const newPanX = mouseX - (mouseX - zoom.panX) * (newScale / zoom.scale);
    const newPanY = mouseY - (mouseY - zoom.panY) * (newScale / zoom.scale);

    onZoomChange({
      scale: newScale,
      panX: newPanX,
      panY: newPanY,
    });
  };

  // Start panning (with spacebar or middle mouse)
  const startPan = (e: React.MouseEvent) => {
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: zoom.panX,
      panY: zoom.panY,
    };
  };

  // Erase painted strokes that intersect (x, y) with radius; returns true if any stroke was erased
  const eraseStrokesAt = (coords: { x: number; y: number }, radius: number): boolean => {
    const currentStrokes = strokesRef.current;
    if (!onStrokesChange || currentStrokes.length === 0) return false;

    const filtered = currentStrokes.filter((stroke) => {
      // Keep white-out eraser strokes intact while erasing painted brush strokes
      if (stroke.mode === 'eraser') return true;
      const pts = stroke.points;
      if (!pts || pts.length === 0) return true;

      const hitRadiusSq = (radius + stroke.size / 2) ** 2;
      if (pts.length === 1) {
        const dx = pts[0].x - coords.x;
        const dy = pts[0].y - coords.y;
        return dx * dx + dy * dy > hitRadiusSq;
      }

      for (let i = 0; i < pts.length - 1; i++) {
        if (distToSegmentSq(coords, pts[i], pts[i + 1]) <= hitRadiusSq) {
          return false;
        }
      }
      return true;
    });

    if (filtered.length !== currentStrokes.length) {
      strokesRef.current = filtered;
      onStrokesChange(filtered);
      return true;
    }
    return false;
  };

  // Background mousedown: Pan, Brush Paint, Eraser, or Marquee Select
  const handleBackgroundMouseDown = (e: React.MouseEvent) => {
    // Middle click or space pressed: always Pan
    if (e.button === 1 || isSpacePressed) {
      startPan(e);
      return;
    }

    if (e.button !== 0) return;

    const coords = clientToImageCoords(e.clientX, e.clientY);

    // Brush Tool: Start a paint stroke
    if (activeTool === 'brush') {
      isDrawingRef.current = true;
      const initialPoint = { x: Math.round(coords.x), y: Math.round(coords.y) };
      const newStroke: DrawingStroke = {
        id: `stroke-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        points: [initialPoint],
        color: brushColor,
        size: brushSize,
        opacity: brushOpacity,
        mode: 'brush',
      };
      currentStrokeRef.current = newStroke;
      setCurrentStroke(newStroke);
      return;
    }

    // Eraser Tool: Erase brush strokes under mouse, or white-out diagram area
    if (activeTool === 'eraser') {
      isDrawingRef.current = true;
      const hitBrushStroke = eraseStrokesAt(coords, brushSize / 2);
      if (hitBrushStroke) {
        eraserActionRef.current = 'strokes';
      } else {
        eraserActionRef.current = 'whiteout';
        const initialPoint = { x: Math.round(coords.x), y: Math.round(coords.y) };
        const newStroke: DrawingStroke = {
          id: `stroke-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          points: [initialPoint],
          color: '#ffffff',
          size: brushSize,
          opacity: 1,
          mode: 'eraser',
        };
        currentStrokeRef.current = newStroke;
        setCurrentStroke(newStroke);
      }
      return;
    }

    // Shape Tool: Start drawing a new shape
    if (activeTool === 'shape') {
      isDrawingShapeRef.current = true;
      const startPt = { x: Math.round(coords.x), y: Math.round(coords.y) };
      shapeStartPointRef.current = startPt;
      const newShape: ShapeItem = {
        id: `shape-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        type: shapeType,
        x: startPt.x,
        y: startPt.y,
        width: 0,
        height: 0,
        ...(shapeType === 'line' || shapeType === 'arrow'
          ? { x1: startPt.x, y1: startPt.y, x2: startPt.x, y2: startPt.y }
          : {}),
        color: shapeColor,
        strokeWidth: shapeStrokeWidth,
        fillColor: 'transparent',
        rotation: 0,
        zIndex: (shapesRef.current.length || 0) + 1,
        visible: true,
      };
      activeShapeRef.current = newShape;
      setActiveShape(newShape);
      return;
    }

    // Region Selection Tool: Draw marquee selection box on the image
    if (activeTool === 'region') {
      const clampedX = Math.max(0, Math.min(imageWidth, Math.round(coords.x)));
      const clampedY = Math.max(0, Math.min(imageHeight, Math.round(coords.y)));
      isSelectingRegionRef.current = true;
      regionStartRef.current = { x: clampedX, y: clampedY };
      onSelectLabels([]);
      onSelectShapes?.([]);
      onSelectPatches?.([]);
      onRegionSelectionChange?.({ x: clampedX, y: clampedY, width: 0, height: 0 });
      return;
    }

    // Select Tool: Start Marquee selection box
    setMarquee({
      active: true,
      startX: coords.x,
      startY: coords.y,
      currentX: coords.x,
      currentY: coords.y,
    });

    // Clear selection unless Shift or Ctrl is held
    if (!e.shiftKey && !e.metaKey && !e.ctrlKey) {
      onSelectLabels([]);
      onSelectShapes?.([]);
      onSelectPatches?.([]);
      onRegionSelectionChange?.(null);
    }
  };

  // Click inside active regionSelection: lift it into a movable/transformable ImagePatch and start dragging
  const handleRegionBoxMouseDown = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSpacePressed || e.button !== 0) {
      startPan(e);
      return;
    }
    if (!regionSelection || !onLiftRegion) return;

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const lifted = await onLiftRegion(regionSelection);
    if (!lifted) return;

    isDraggingPatchRef.current = true;
    dragStartMouseRef.current = { x: startClientX, y: startClientY };
    initialPatchPositionsRef.current = {
      [lifted.id]: { x: lifted.x, y: lifted.y },
    };
  };

  // ImagePatch Mousedown: Select and start dragging
  const handlePatchMouseDown = (e: React.MouseEvent, patchId: string) => {
    e.stopPropagation();
    if (isSpacePressed || e.button !== 0) {
      startPan(e);
      return;
    }
    if (activeTool !== 'select' && activeTool !== 'region') {
      handleBackgroundMouseDown(e);
      return;
    }

    onSelectLabels([]);
    onSelectShapes?.([]);
    onRegionSelectionChange?.(null);

    const isMultiKey = e.shiftKey || e.metaKey || e.ctrlKey;
    let nextSelected = [...selectedPatchIds];
    if (!selectedPatchIds.includes(patchId)) {
      nextSelected = isMultiKey ? [...selectedPatchIds, patchId] : [patchId];
      onSelectPatches?.(nextSelected);
    } else if (isMultiKey) {
      nextSelected = selectedPatchIds.filter((id) => id !== patchId);
      onSelectPatches?.(nextSelected);
      return;
    }

    isDraggingPatchRef.current = true;
    dragStartMouseRef.current = { x: e.clientX, y: e.clientY };
    const positions: Record<string, { x: number; y: number }> = {};
    for (const id of nextSelected) {
      const p = patchesRef.current.find((item) => item.id === id);
      if (p) positions[id] = { x: p.x, y: p.y };
    }
    initialPatchPositionsRef.current = positions;
  };

  const handlePatchResizeMouseDown = (
    e: React.MouseEvent,
    patch: ImagePatchItem,
    corner: 'se' | 'sw' | 'ne' | 'nw'
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    const coords = clientToImageCoords(e.clientX, e.clientY);
    const center = { x: patch.x + patch.width / 2, y: patch.y + patch.height / 2 };
    const rot = patch.rotation || 0;
    const localMouse = rot ? rotatePointAround(coords, center, -rot) : coords;

    resizingPatchRef.current = {
      patchId: patch.id,
      corner,
      startX: patch.x,
      startY: patch.y,
      startWidth: patch.width,
      startHeight: patch.height,
      rotation: rot,
      startCenter: center,
      startMouseLocal: localMouse,
    };
  };

  const handlePatchRotateMouseDown = (e: React.MouseEvent, patch: ImagePatchItem) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    rotatingPatchIdRef.current = patch.id;
    rotatingPatchCenterRef.current = {
      x: patch.x + patch.width / 2,
      y: patch.y + patch.height / 2,
    };
  };

  // Shape Mousedown: Select and start dragging shape(s)
  const handleShapeMouseDown = (e: React.MouseEvent, shapeId: string) => {
    e.stopPropagation();

    if (isSpacePressed || e.button !== 0) {
      startPan(e);
      return;
    }

    if (activeTool !== 'select') {
      handleBackgroundMouseDown(e);
      return;
    }

    onSelectLabels([]);

    const isMultiKey = e.shiftKey || e.metaKey || e.ctrlKey;
    let nextSelected = [...selectedShapeIds];

    if (!selectedShapeIds.includes(shapeId)) {
      if (isMultiKey) {
        nextSelected = [...selectedShapeIds, shapeId];
      } else {
        nextSelected = [shapeId];
      }
      onSelectShapes?.(nextSelected);
    } else if (isMultiKey) {
      nextSelected = selectedShapeIds.filter((id) => id !== shapeId);
      onSelectShapes?.(nextSelected);
      return;
    }

    isDraggingShapesRef.current = true;
    dragStartMouseRef.current = { x: e.clientX, y: e.clientY };

    const positions: Record<
      string,
      { x: number; y: number; x1?: number; y1?: number; x2?: number; y2?: number }
    > = {};
    for (const id of nextSelected) {
      const target = shapesRef.current.find((s) => s.id === id);
      if (target) {
        positions[id] = {
          x: target.x,
          y: target.y,
          x1: target.x1,
          y1: target.y1,
          x2: target.x2,
          y2: target.y2,
        };
      }
    }
    initialShapePositionsRef.current = positions;
  };

  // Line / Arrow Endpoint Drag Handle (bakes any prior rotation into endpoints so Shift snapping is true H/V)
  const handleLineEndpointMouseDown = (
    e: React.MouseEvent,
    shape: ShapeItem,
    endpoint: 'start' | 'end'
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    const center = getShapeCenter(shape);
    const rot = shape.rotation || 0;
    const rawP1 = { x: shape.x1 ?? shape.x, y: shape.y1 ?? shape.y };
    const rawP2 = { x: shape.x2 ?? shape.x + shape.width, y: shape.y2 ?? shape.y + shape.height };
    const worldP1 = rot ? rotatePointAround(rawP1, center, rot) : rawP1;
    const worldP2 = rot ? rotatePointAround(rawP2, center, rot) : rawP2;

    if (rot !== 0 && onShapesChange) {
      const updated = shapesRef.current.map((s) =>
        s.id === shape.id
          ? {
              ...s,
              x1: Math.round(worldP1.x),
              y1: Math.round(worldP1.y),
              x2: Math.round(worldP2.x),
              y2: Math.round(worldP2.y),
              rotation: 0,
              ...boundsFromEndpoints(worldP1, worldP2),
            }
          : s
      );
      onShapesChange(updated);
    }

    resizingLineEndpointRef.current = {
      shapeId: shape.id,
      endpoint,
      fixedPoint: endpoint === 'start'
        ? { x: Math.round(worldP2.x), y: Math.round(worldP2.y) }
        : { x: Math.round(worldP1.x), y: Math.round(worldP1.y) },
    };
  };

  // Box Shape Corner Resize Handle
  const handleShapeResizeMouseDown = (
    e: React.MouseEvent,
    shape: ShapeItem,
    corner: 'se' | 'sw' | 'ne' | 'nw'
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;

    const coords = clientToImageCoords(e.clientX, e.clientY);
    const center = getShapeCenter(shape);
    const rot = shape.rotation || 0;
    const localMouse = rot ? rotatePointAround(coords, center, -rot) : coords;

    resizingShapeRef.current = {
      shapeId: shape.id,
      corner,
      startX: shape.x,
      startY: shape.y,
      startWidth: shape.width,
      startHeight: shape.height,
      rotation: rot,
      isSquareOrCircle: shape.type === 'square' || shape.type === 'circle',
      startCenter: center,
      startMouseLocal: localMouse,
    };
  };

  // Shape Rotation Handle
  const handleShapeRotateMouseDown = (e: React.MouseEvent, shape: ShapeItem) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    rotatingShapeIdRef.current = shape.id;
    rotatingShapeCenterRef.current = getShapeCenter(shape);
  };

  // Label Mousedown: Start individual or batch drag
  const handleLabelMouseDown = (e: React.MouseEvent, labelId: string) => {
    e.stopPropagation();

    if (isSpacePressed || e.button !== 0) {
      startPan(e);
      return;
    }

    // If painting with brush or eraser, pass click to drawing
    if (activeTool === 'brush' || activeTool === 'eraser') {
      handleBackgroundMouseDown(e);
      return;
    }

    const isMultiKey = e.shiftKey || e.metaKey || e.ctrlKey;
    let currentSelected = [...selectedIds];

    if (!selectedIds.includes(labelId)) {
      if (isMultiKey) {
        currentSelected = [...selectedIds, labelId];
        onSelectLabels(currentSelected);
      } else {
        currentSelected = [labelId];
        onSelectLabels(currentSelected);
      }
    } else if (isMultiKey) {
      // Toggle off if already selected with shift
      onToggleSelectLabel(labelId, true);
      return;
    }

    // Initialize batch drag
    isDraggingLabelsRef.current = true;
    dragStartMouseRef.current = { x: e.clientX, y: e.clientY };

    const positions: Record<string, { x: number; y: number }> = {};
    for (const id of currentSelected) {
      const targetLabel = labels.find((l) => l.id === id);
      if (targetLabel) {
        positions[id] = { x: targetLabel.x, y: targetLabel.y };
      }
    }
    initialPositionsRef.current = positions;
  };

  // Pointer Pin Drag Handle (Target pin of a specific pointer line)
  const handlePointerPinMouseDown = (e: React.MouseEvent, labelId: string, lineId: string) => {
    e.stopPropagation();
    if (e.button === 0) {
      draggingPinRef.current = { labelId, lineId };
    }
  };

  // Waypoint Bend Drag Handle
  const handleWaypointMouseDown = (
    e: React.MouseEvent,
    labelId: string,
    lineId: string,
    index: number
  ) => {
    e.stopPropagation();
    if (e.button === 0) {
      draggingWaypointRef.current = { labelId, lineId, index };
    }
  };

  // Insert a new bend waypoint into line
  const handleAddWaypoint = (
    labelId: string,
    lineId: string,
    atIndex: number,
    point: { x: number; y: number }
  ) => {
    const updated = labels.map((l) => {
      if (l.id !== labelId) return l;
      const currentLines = getLabelPointerLines(l);
      const updatedLines = currentLines.map((line) => {
        if (line.id !== lineId) return line;
        const currentWps = [...(line.waypoints || [])];
        currentWps.splice(atIndex, 0, point);
        return {
          ...line,
          waypoints: currentWps,
          lineType: 'polyline' as const,
        };
      });
      return {
        ...l,
        hasPointer: true,
        pointerLines: updatedLines,
      };
    });
    onLabelsChange(updated);
  };

  // Remove a bend waypoint from line
  const handleDeleteWaypoint = (labelId: string, lineId: string, index: number) => {
    const updated = labels.map((l) => {
      if (l.id !== labelId) return l;
      const currentLines = getLabelPointerLines(l);
      const updatedLines = currentLines.map((line) => {
        if (line.id !== lineId) return line;
        const currentWps = [...(line.waypoints || [])];
        currentWps.splice(index, 1);
        return {
          ...line,
          waypoints: currentWps,
        };
      });
      return {
        ...l,
        pointerLines: updatedLines,
      };
    });
    onLabelsChange(updated);
  };

  // Rotation Handle
  const handleRotateMouseDown = (e: React.MouseEvent, labelId: string) => {
    e.stopPropagation();
    const target = labels.find((l) => l.id === labelId);
    if (!target) return;

    const lines = target.text.split(/\r?\n/);
    const maxLineLen = Math.max(...lines.map((s) => s.length), 1);
    const width = Math.max(maxLineLen * target.fontSize * 0.65, 30) + target.padding * 2;
    const height =
      lines.length * target.fontSize * (target.lineHeight || 1.35) + target.padding * 2;

    rotatingLabelIdRef.current = labelId;
    rotatingCenterRef.current = {
      x: target.x + width / 2,
      y: target.y + height / 2,
    };
  };

  // Resize Handle
  const handleResizeMouseDown = (
    e: React.MouseEvent,
    labelId: string,
    corner: 'se' | 'sw' | 'ne' | 'nw'
  ) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    const target = labels.find((l) => l.id === labelId);
    if (!target) return;

    const elem = document.getElementById(`label-elem-${labelId}`);
    const lines = target.text.split(/\r?\n/);
    const maxLineLen = Math.max(...lines.map((s) => s.length), 1);
    const estWidth = Math.max(maxLineLen * target.fontSize * 0.65, 30) + target.padding * 2;
    const estHeight =
      lines.length * target.fontSize * (target.lineHeight || 1.35) + target.padding * 2;

    resizingRef.current = {
      labelId,
      corner,
      startMouseClientX: e.clientX,
      startMouseClientY: e.clientY,
      startFontSize: target.fontSize,
      startX: target.x,
      startY: target.y,
      startWidth: elem ? elem.offsetWidth : estWidth,
      startHeight: elem ? elem.offsetHeight : estHeight,
      rotation: target.rotation || 0,
    };
  };

  // Global mousemove / mouseup handlers
  useEffect(() => {
    const handleWindowMouseMove = (e: MouseEvent) => {
      // Track mouse position for the visual brush preview ring
      if (activeTool === 'brush' || activeTool === 'eraser') {
        setMouseClientPos({ x: e.clientX, y: e.clientY });
      }

      // 1. Panning
      if (isPanning) {
        const dx = e.clientX - panStartRef.current.x;
        const dy = e.clientY - panStartRef.current.y;
        onZoomChange({
          ...zoom,
          panX: panStartRef.current.panX + dx,
          panY: panStartRef.current.panY + dy,
        });
        return;
      }

      // 2. Brush painting
      if (isDrawingRef.current && activeTool === 'brush') {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const newPt = { x: Math.round(coords.x), y: Math.round(coords.y) };
        if (currentStrokeRef.current) {
          const pts = currentStrokeRef.current.points;
          const last = pts[pts.length - 1];
          if (!last || last.x !== newPt.x || last.y !== newPt.y) {
            const updated: DrawingStroke = {
              ...currentStrokeRef.current,
              points: [...pts, newPt],
            };
            currentStrokeRef.current = updated;
            setCurrentStroke(updated);
          }
        }
        return;
      }

      // 3. Eraser dragging
      if (isDrawingRef.current && activeTool === 'eraser') {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        if (eraserActionRef.current === 'strokes') {
          eraseStrokesAt(coords, brushSize / 2);
        } else if (currentStrokeRef.current) {
          const newPt = { x: Math.round(coords.x), y: Math.round(coords.y) };
          const pts = currentStrokeRef.current.points;
          const last = pts[pts.length - 1];
          if (!last || last.x !== newPt.x || last.y !== newPt.y) {
            const updated: DrawingStroke = {
              ...currentStrokeRef.current,
              points: [...pts, newPt],
            };
            currentStrokeRef.current = updated;
            setCurrentStroke(updated);
          }
        }
        return;
      }

      // 3b. Shape drawing preview
      if (isDrawingShapeRef.current && activeShapeRef.current) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const start = shapeStartPointRef.current;
        let end = { x: Math.round(coords.x), y: Math.round(coords.y) };
        const sType = activeShapeRef.current.type;

        if (sType === 'line' || sType === 'arrow') {
          if (e.shiftKey) {
            end = snapLineEndpoint(start, end);
          }
          const bounds = boundsFromEndpoints(start, end);
          const updated: ShapeItem = {
            ...activeShapeRef.current,
            x1: start.x,
            y1: start.y,
            x2: end.x,
            y2: end.y,
            ...bounds,
          };
          activeShapeRef.current = updated;
          setActiveShape(updated);
        } else {
          if (sType === 'square' || sType === 'circle' || e.shiftKey) {
            const dx = end.x - start.x;
            const dy = end.y - start.y;
            const side = Math.max(Math.abs(dx), Math.abs(dy));
            end = {
              x: start.x + (dx >= 0 ? side : -side),
              y: start.y + (dy >= 0 ? side : -side),
            };
          }
          const bounds = boundsFromEndpoints(start, end);
          const updated: ShapeItem = {
            ...activeShapeRef.current,
            ...bounds,
          };
          activeShapeRef.current = updated;
          setActiveShape(updated);
        }
        return;
      }

      // 3c. Region selection marquee
      if (isSelectingRegionRef.current && onRegionSelectionChange) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const clampedX = Math.max(0, Math.min(imageWidth, Math.round(coords.x)));
        const clampedY = Math.max(0, Math.min(imageHeight, Math.round(coords.y)));
        const start = regionStartRef.current;
        const nextRect: RegionRect = {
          x: Math.min(start.x, clampedX),
          y: Math.min(start.y, clampedY),
          width: Math.abs(clampedX - start.x),
          height: Math.abs(clampedY - start.y),
        };
        regionSelectionRef.current = nextRect;
        onRegionSelectionChange(nextRect);
        return;
      }

      // 4. Marquee selection
      if (marquee.active) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        setMarquee((prev) => ({
          ...prev,
          currentX: coords.x,
          currentY: coords.y,
        }));

        const minX = Math.min(marquee.startX, coords.x);
        const maxX = Math.max(marquee.startX, coords.x);
        const minY = Math.min(marquee.startY, coords.y);
        const maxY = Math.max(marquee.startY, coords.y);

        const intersectedIds = labels
          .filter((l) => {
            if (!l.visible) return false;
            const lines = l.text.split(/\r?\n/);
            const maxLineLen = Math.max(...lines.map((s) => s.length), 1);
            const width = Math.max(maxLineLen * l.fontSize * 0.65, 30) + l.padding * 2;
            const height = lines.length * l.fontSize * 1.35 + l.padding * 2;
            const lMinX = l.x;
            const lMaxX = l.x + width;
            const lMinY = l.y;
            const lMaxY = l.y + height;

            return !(lMaxX < minX || lMinX > maxX || lMaxY < minY || lMinY > maxY);
          })
          .map((l) => l.id);

        onSelectLabels(intersectedIds);
        return;
      }

      // 5. Batch Dragging of Labels
      if (isDraggingLabelsRef.current) {
        const dx = (e.clientX - dragStartMouseRef.current.x) / zoom.scale;
        const dy = (e.clientY - dragStartMouseRef.current.y) / zoom.scale;

        const updated = labels.map((label) => {
          const init = initialPositionsRef.current[label.id];
          if (init) {
            return {
              ...label,
              x: Math.round(init.x + dx),
              y: Math.round(init.y + dy),
            };
          }
          return label;
        });

        onLabelsChange(updated);
        return;
      }

      // 6. Pointer Pin Dragging
      if (draggingPinRef.current) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const { labelId, lineId } = draggingPinRef.current;
        const targetPoint = { x: Math.round(coords.x), y: Math.round(coords.y) };

        const updated = labels.map((l) => {
          if (l.id !== labelId) return l;
          const currentLines = getLabelPointerLines(l);
          const updatedLines = currentLines.map((line) => {
            if (line.id !== lineId) return line;
            return { ...line, target: targetPoint };
          });
          return {
            ...l,
            pointerTarget: targetPoint, // sync for backwards compatibility
            pointerLines: updatedLines,
          };
        });
        onLabelsChange(updated);
        return;
      }

      // 7. Waypoint Bend Dragging
      if (draggingWaypointRef.current) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const { labelId, lineId, index } = draggingWaypointRef.current;
        const wpPoint = { x: Math.round(coords.x), y: Math.round(coords.y) };

        const updated = labels.map((l) => {
          if (l.id !== labelId) return l;
          const currentLines = getLabelPointerLines(l);
          const updatedLines = currentLines.map((line) => {
            if (line.id !== lineId) return line;
            const wps = [...(line.waypoints || [])];
            wps[index] = wpPoint;
            return { ...line, waypoints: wps };
          });
          return { ...l, pointerLines: updatedLines };
        });
        onLabelsChange(updated);
        return;
      }

      // 8. Rotation Dragging
      if (rotatingLabelIdRef.current) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const center = rotatingCenterRef.current;
        const rad = Math.atan2(coords.y - center.y, coords.x - center.x);
        let deg = Math.round(rad * (180 / Math.PI)) + 90;
        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        }
        const normalized = (deg % 360 + 360) % 360;
        const targetId = rotatingLabelIdRef.current;
        const updated = labels.map((l) => (l.id === targetId ? { ...l, rotation: normalized } : l));
        onLabelsChange(updated);
        return;
      }

      // 9. Corner Resize Dragging (scales fontSize smoothly)
      if (resizingRef.current) {
        const r = resizingRef.current;
        const rawDx = (e.clientX - r.startMouseClientX) / zoom.scale;
        const rawDy = (e.clientY - r.startMouseClientY) / zoom.scale;

        // Rotate mouse delta into label's local unrotated coordinate space
        const rad = (-r.rotation * Math.PI) / 180;
        const localDx = rawDx * Math.cos(rad) - rawDy * Math.sin(rad);
        const localDy = rawDx * Math.sin(rad) + rawDy * Math.cos(rad);

        const signedDx = r.corner === 'se' || r.corner === 'ne' ? localDx : -localDx;
        const signedDy = r.corner === 'se' || r.corner === 'sw' ? localDy : -localDy;

        const scaleX = (r.startWidth + signedDx) / Math.max(r.startWidth, 1);
        const scaleY = (r.startHeight + signedDy) / Math.max(r.startHeight, 1);
        const scaleFactor = Math.abs(scaleX - 1) > Math.abs(scaleY - 1) ? scaleX : scaleY;

        const newFontSize = Math.round(Math.min(Math.max(r.startFontSize * scaleFactor, 8), 120));
        const actualRatio = newFontSize / Math.max(r.startFontSize, 1);
        const dW = r.startWidth * (actualRatio - 1);
        const dH = r.startHeight * (actualRatio - 1);

        let localOffsetX = 0;
        let localOffsetY = 0;
        if (r.corner === 'sw' || r.corner === 'nw') localOffsetX = -dW;
        if (r.corner === 'ne' || r.corner === 'nw') localOffsetY = -dH;

        const rotRad = (r.rotation * Math.PI) / 180;
        const offsetX = localOffsetX * Math.cos(rotRad) - localOffsetY * Math.sin(rotRad);
        const offsetY = localOffsetX * Math.sin(rotRad) + localOffsetY * Math.cos(rotRad);

        const updated = labels.map((l) =>
          l.id === r.labelId
            ? {
              ...l,
              fontSize: newFontSize,
              x: Math.round(r.startX + offsetX),
              y: Math.round(r.startY + offsetY),
            }
            : l
        );
        onLabelsChange(updated);
        return;
      }

      // 10. Dragging Shapes
      if (isDraggingShapesRef.current && onShapesChange) {
        const dx = Math.round((e.clientX - dragStartMouseRef.current.x) / zoom.scale);
        const dy = Math.round((e.clientY - dragStartMouseRef.current.y) / zoom.scale);
        const updated = shapesRef.current.map((shape) => {
          const init = initialShapePositionsRef.current[shape.id];
          if (!init) return shape;
          return {
            ...shape,
            x: init.x + dx,
            y: init.y + dy,
            ...(init.x1 !== undefined && init.y1 !== undefined && init.x2 !== undefined && init.y2 !== undefined
              ? {
                  x1: init.x1 + dx,
                  y1: init.y1 + dy,
                  x2: init.x2 + dx,
                  y2: init.y2 + dy,
                }
              : {}),
          };
        });
        onShapesChange(updated);
        return;
      }

      // 11. Line / Arrow Endpoint Dragging (Shift snaps H/V)
      if (resizingLineEndpointRef.current && onShapesChange) {
        const ref = resizingLineEndpointRef.current;
        const coords = clientToImageCoords(e.clientX, e.clientY);
        let movedPt = { x: Math.round(coords.x), y: Math.round(coords.y) };
        if (e.shiftKey) {
          movedPt = snapLineEndpoint(ref.fixedPoint, movedPt);
        }
        const p1 = ref.endpoint === 'start' ? movedPt : ref.fixedPoint;
        const p2 = ref.endpoint === 'end' ? movedPt : ref.fixedPoint;
        const bounds = boundsFromEndpoints(p1, p2);
        const updated = shapesRef.current.map((s) =>
          s.id === ref.shapeId
            ? { ...s, x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, ...bounds }
            : s
        );
        onShapesChange(updated);
        return;
      }

      // 12. Box Shape Corner Resizing
      if (resizingShapeRef.current && onShapesChange) {
        const r = resizingShapeRef.current;
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const localMouse = r.rotation
          ? rotatePointAround(coords, r.startCenter, -r.rotation)
          : coords;
        const localDx = localMouse.x - r.startMouseLocal.x;
        const localDy = localMouse.y - r.startMouseLocal.y;

        const signedDx = r.corner === 'se' || r.corner === 'ne' ? localDx : -localDx;
        const signedDy = r.corner === 'se' || r.corner === 'sw' ? localDy : -localDy;

        let newW = Math.max(4, Math.round(r.startWidth + signedDx));
        let newH = Math.max(4, Math.round(r.startHeight + signedDy));

        if (r.isSquareOrCircle || e.shiftKey) {
          const side = Math.max(newW, newH);
          newW = side;
          newH = side;
        }

        const dW = newW - r.startWidth;
        const dH = newH - r.startHeight;
        let localOffsetX = 0;
        let localOffsetY = 0;
        if (r.corner === 'sw' || r.corner === 'nw') localOffsetX = -dW;
        if (r.corner === 'ne' || r.corner === 'nw') localOffsetY = -dH;

        const rotRad = (r.rotation * Math.PI) / 180;
        const offsetX = localOffsetX * Math.cos(rotRad) - localOffsetY * Math.sin(rotRad);
        const offsetY = localOffsetX * Math.sin(rotRad) + localOffsetY * Math.cos(rotRad);

        const updated = shapesRef.current.map((s) =>
          s.id === r.shapeId
            ? {
                ...s,
                x: Math.round(r.startX + offsetX),
                y: Math.round(r.startY + offsetY),
                width: newW,
                height: newH,
              }
            : s
        );
        onShapesChange(updated);
        return;
      }

      // 13. Shape Rotation Dragging
      if (rotatingShapeIdRef.current && onShapesChange) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const center = rotatingShapeCenterRef.current;
        const rad = Math.atan2(coords.y - center.y, coords.x - center.x);
        let deg = Math.round(rad * (180 / Math.PI)) + 90;
        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        }
        const normalized = ((deg % 360) + 360) % 360;
        const targetId = rotatingShapeIdRef.current;
        const updated = shapesRef.current.map((s) =>
          s.id === targetId ? { ...s, rotation: normalized } : s
        );
        onShapesChange(updated);
        return;
      }

      // 14. Dragging Image Patches
      if (isDraggingPatchRef.current && onPatchesChange) {
        const dx = Math.round((e.clientX - dragStartMouseRef.current.x) / zoom.scale);
        const dy = Math.round((e.clientY - dragStartMouseRef.current.y) / zoom.scale);
        const updated = patchesRef.current.map((p) => {
          const init = initialPatchPositionsRef.current[p.id];
          if (!init) return p;
          return { ...p, x: init.x + dx, y: init.y + dy };
        });
        onPatchesChange(updated);
        return;
      }

      // 15. Resizing Image Patch
      if (resizingPatchRef.current && onPatchesChange) {
        const r = resizingPatchRef.current;
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const localMouse = r.rotation
          ? rotatePointAround(coords, r.startCenter, -r.rotation)
          : coords;
        const localDx = localMouse.x - r.startMouseLocal.x;
        const localDy = localMouse.y - r.startMouseLocal.y;

        const signedDx = r.corner === 'se' || r.corner === 'ne' ? localDx : -localDx;
        const signedDy = r.corner === 'se' || r.corner === 'sw' ? localDy : -localDy;

        let newW = Math.max(8, Math.round(r.startWidth + signedDx));
        let newH = Math.max(8, Math.round(r.startHeight + signedDy));

        if (e.shiftKey) {
          const ratio = r.startWidth / Math.max(r.startHeight, 1);
          if (Math.abs(newW - r.startWidth) >= Math.abs(newH - r.startHeight)) {
            newH = Math.max(8, Math.round(newW / ratio));
          } else {
            newW = Math.max(8, Math.round(newH * ratio));
          }
        }

        const dW = newW - r.startWidth;
        const dH = newH - r.startHeight;
        let localOffsetX = 0;
        let localOffsetY = 0;
        if (r.corner === 'sw' || r.corner === 'nw') localOffsetX = -dW;
        if (r.corner === 'ne' || r.corner === 'nw') localOffsetY = -dH;

        const rotRad = (r.rotation * Math.PI) / 180;
        const offsetX = localOffsetX * Math.cos(rotRad) - localOffsetY * Math.sin(rotRad);
        const offsetY = localOffsetX * Math.sin(rotRad) + localOffsetY * Math.cos(rotRad);

        const updated = patchesRef.current.map((p) =>
          p.id === r.patchId
            ? {
                ...p,
                x: Math.round(r.startX + offsetX),
                y: Math.round(r.startY + offsetY),
                width: newW,
                height: newH,
              }
            : p
        );
        onPatchesChange(updated);
        return;
      }

      // 16. Rotating Image Patch
      if (rotatingPatchIdRef.current && onPatchesChange) {
        const coords = clientToImageCoords(e.clientX, e.clientY);
        const center = rotatingPatchCenterRef.current;
        const rad = Math.atan2(coords.y - center.y, coords.x - center.x);
        let deg = Math.round(rad * (180 / Math.PI)) + 90;
        if (e.shiftKey) {
          deg = Math.round(deg / 15) * 15;
        }
        const normalized = ((deg % 360) + 360) % 360;
        const targetId = rotatingPatchIdRef.current;
        const updated = patchesRef.current.map((p) =>
          p.id === targetId ? { ...p, rotation: normalized } : p
        );
        onPatchesChange(updated);
      }
    };

    const handleWindowMouseUp = () => {
      if (isSelectingRegionRef.current) {
        isSelectingRegionRef.current = false;
        const latest = regionSelectionRef.current;
        if (!latest || latest.width < 4 || latest.height < 4) {
          regionSelectionRef.current = null;
          onRegionSelectionChange?.(null);
        }
      }
      if (isDraggingPatchRef.current) {
        isDraggingPatchRef.current = false;
        initialPatchPositionsRef.current = {};
      }
      if (resizingPatchRef.current) {
        resizingPatchRef.current = null;
      }
      if (rotatingPatchIdRef.current) {
        rotatingPatchIdRef.current = null;
      }
      if (isDrawingShapeRef.current) {
        isDrawingShapeRef.current = false;
        const finished = activeShapeRef.current;
        activeShapeRef.current = null;
        setActiveShape(null);
        if (finished && (finished.width >= 3 || finished.height >= 3) && onShapesChange) {
          onShapesChange([...shapesRef.current, finished]);
          onSelectShapes?.([finished.id]);
        }
      }
      if (isDraggingShapesRef.current) {
        isDraggingShapesRef.current = false;
        initialShapePositionsRef.current = {};
      }
      if (resizingLineEndpointRef.current) {
        resizingLineEndpointRef.current = null;
      }
      if (resizingShapeRef.current) {
        resizingShapeRef.current = null;
      }
      if (rotatingShapeIdRef.current) {
        rotatingShapeIdRef.current = null;
      }
      if (isPanning) {
        setIsPanning(false);
      }
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        eraserActionRef.current = null;
        const finished = currentStrokeRef.current;
        if (finished && finished.points.length > 0 && onStrokesChange) {
          onStrokesChange([...strokesRef.current, finished]);
        }
        currentStrokeRef.current = null;
        setCurrentStroke(null);
      }
      if (marquee.active) {
        setMarquee((prev) => ({ ...prev, active: false }));
      }
      if (isDraggingLabelsRef.current) {
        isDraggingLabelsRef.current = false;
        initialPositionsRef.current = {};
      }
      if (draggingPinRef.current) {
        draggingPinRef.current = null;
      }
      if (draggingWaypointRef.current) {
        draggingWaypointRef.current = null;
      }
      if (rotatingLabelIdRef.current) {
        rotatingLabelIdRef.current = null;
      }
      if (resizingRef.current) {
        resizingRef.current = null;
      }
    };

    window.addEventListener('mousemove', handleWindowMouseMove);
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleWindowMouseMove);
      window.removeEventListener('mouseup', handleWindowMouseUp);
    };
  }, [
    isPanning,
    marquee,
    labels,
    zoom,
    activeTool,
    brushSize,
    clientToImageCoords,
    onZoomChange,
    onLabelsChange,
    onSelectLabels,
    onStrokesChange,
  ]);

  // Handle Drag-and-drop image file onto canvas
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) {
      onImageDrop(file);
    }
  };

  const handleTextChange = (id: string, newText: string) => {
    const updated = labels.map((l) => (l.id === id ? { ...l, text: newText } : l));
    onLabelsChange(updated);
  };

  // Marquee box display coordinates
  const marqueeMinX = Math.min(marquee.startX, marquee.currentX);
  const marqueeMaxX = Math.max(marquee.startX, marquee.currentX);
  const marqueeMinY = Math.min(marquee.startY, marquee.currentY);
  const marqueeMaxY = Math.max(marquee.startY, marquee.currentY);
  const marqueeWidth = marqueeMaxX - marqueeMinX;
  const marqueeHeight = marqueeMaxY - marqueeMinY;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={handleBackgroundMouseDown}
      onMouseMove={(e) => {
        if (activeTool === 'brush' || activeTool === 'eraser') {
          setMouseClientPos({ x: e.clientX, y: e.clientY });
        }
      }}
      onMouseLeave={() => setMouseClientPos(null)}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`relative w-full h-full overflow-hidden bg-slate-950 ${isSpacePressed
        ? 'cursor-grab active:cursor-grabbing'
        : activeTool === 'brush' || activeTool === 'eraser'
          ? 'cursor-none'
          : activeTool === 'shape' || activeTool === 'region'
            ? 'cursor-crosshair'
            : 'cursor-default'
        }`}
    >
      {/* Background Dot Grid for visual reference */}
      <div
        className="absolute inset-0 pointer-events-none opacity-20"
        style={{
          backgroundImage: 'radial-gradient(#64748b 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />

      {/* Main Transform Container (Pan & Zoom) */}
      <div
        className="absolute top-0 left-0 select-none"
        style={{
          transform: `translate(${zoom.panX}px, ${zoom.panY}px) scale(${zoom.scale})`,
          transformOrigin: '0 0',
          width: imageWidth > 0 ? `${imageWidth}px` : 'auto',
          height: imageHeight > 0 ? `${imageHeight}px` : 'auto',
        }}
      >
        {imageUrl ? (
          <div className="relative shadow-2xl rounded overflow-hidden">
            {/* Background Image */}
            <img
              ref={imageRef}
              src={imageUrl}
              alt="Labelling target"
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                onImageLoad(img.naturalWidth, img.naturalHeight);
              }}
              className="block pointer-events-none select-none max-w-none"
              style={{
                width: imageWidth > 0 ? `${imageWidth}px` : 'auto',
                height: imageHeight > 0 ? `${imageHeight}px` : 'auto',
              }}
            />

            {/* Cut-Out White Masks Layer */}
            {cutMasks.map((mask) => (
              <div
                key={mask.id}
                className="absolute pointer-events-none bg-white"
                style={{
                  left: `${mask.x}px`,
                  top: `${mask.y}px`,
                  width: `${mask.width}px`,
                  height: `${mask.height}px`,
                  zIndex: 2,
                }}
              />
            ))}

            {/* Cut / Copied / Pasted & Transformed Image Patches Layer */}
            {patches
              .slice()
              .sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0))
              .map((patch) => {
                if (patch.visible === false) return null;
                const isSelected = selectedPatchIds.includes(patch.id);
                const rot = patch.rotation || 0;
                const sx = patch.flipH ? -1 : 1;
                const sy = patch.flipV ? -1 : 1;

                return (
                  <div
                    key={patch.id}
                    onMouseDown={(e) => handlePatchMouseDown(e, patch.id)}
                    className={`absolute select-none ${
                      activeTool === 'select' || activeTool === 'region'
                        ? 'cursor-move pointer-events-auto'
                        : 'pointer-events-none'
                    } ${isSelected ? 'ring-2 ring-violet-400 shadow-lg' : ''}`}
                    style={{
                      left: `${patch.x}px`,
                      top: `${patch.y}px`,
                      width: `${patch.width}px`,
                      height: `${patch.height}px`,
                      transform: `rotate(${rot}deg) scale(${sx}, ${sy})`,
                      transformOrigin: 'center center',
                      zIndex: isSelected ? 4 : 3,
                    }}
                  >
                    <img
                      src={patch.imageDataUrl}
                      alt="Cutout patch"
                      draggable={false}
                      className="w-full h-full block pointer-events-none select-none"
                    />
                  </div>
                );
              })}

            {/* Interactive Resize & Rotate Handles for Selected Image Patch */}
            {(activeTool === 'select' || activeTool === 'region') &&
              selectedPatchIds.length === 1 &&
              (() => {
                const sel = patches.find((p) => p.id === selectedPatchIds[0]);
                if (!sel || sel.visible === false) return null;
                const rot = sel.rotation || 0;
                return (
                  <div
                    className="absolute pointer-events-none border border-dashed border-violet-400"
                    style={{
                      left: `${sel.x}px`,
                      top: `${sel.y}px`,
                      width: `${Math.max(sel.width, 1)}px`,
                      height: `${Math.max(sel.height, 1)}px`,
                      transform: `rotate(${rot}deg)`,
                      transformOrigin: 'center center',
                      zIndex: 46,
                    }}
                  >
                    <div
                      onMouseDown={(e) => handlePatchRotateMouseDown(e, sel)}
                      className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing pointer-events-auto group"
                      title={`Rotate (${rot}°)`}
                    >
                      <div className="w-5 h-5 rounded-full bg-violet-500 hover:bg-violet-400 text-white flex items-center justify-center shadow border border-white/80 group-hover:scale-110 transition-transform">
                        <RotateCw className="w-3 h-3" />
                      </div>
                      <div className="w-0.5 h-2 bg-violet-400/80" />
                    </div>

                    {(
                      [
                        { corner: 'nw', pos: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
                        { corner: 'ne', pos: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
                        { corner: 'sw', pos: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
                        { corner: 'se', pos: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
                      ] as const
                    ).map((h) => (
                      <div
                        key={h.corner}
                        onMouseDown={(e) => handlePatchResizeMouseDown(e, sel, h.corner)}
                        className={`absolute ${h.pos} w-3 h-3 bg-white border-2 border-violet-500 rounded-sm shadow pointer-events-auto hover:scale-125 transition-transform`}
                        style={{ cursor: h.cursor }}
                        title="Drag to resize (Hold Shift to keep aspect ratio)"
                      />
                    ))}
                  </div>
                );
              })()}

            {/* Active Region Selection Box (before Cut / Copy / Move / Transform) */}
            {regionSelection && regionSelection.width > 1 && regionSelection.height > 1 && (
              <div
                onMouseDown={handleRegionBoxMouseDown}
                className="absolute border-2 border-dashed border-violet-400 bg-violet-500/15 cursor-move"
                style={{
                  left: `${regionSelection.x}px`,
                  top: `${regionSelection.y}px`,
                  width: `${regionSelection.width}px`,
                  height: `${regionSelection.height}px`,
                  zIndex: 48,
                }}
                title="Drag to lift & move, or use Cut / Copy / Rotate / Flip"
              />
            )}

            {/* Drawing Strokes Layer (between Image and Labels) */}
            <svg
              className="absolute inset-0 pointer-events-none overflow-visible"
              style={{
                width: imageWidth > 0 ? `${imageWidth}px` : '100%',
                height: imageHeight > 0 ? `${imageHeight}px` : '100%',
                zIndex: 5,
              }}
            >
              {/* Committed strokes */}
              {strokes.map((stroke) => (
                <path
                  key={stroke.id}
                  d={strokeToSvgPath(stroke.points)}
                  fill="none"
                  stroke={stroke.color}
                  strokeWidth={stroke.size}
                  strokeOpacity={stroke.opacity}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ))}

              {/* Active drawing stroke in progress */}
              {currentStroke && (
                <path
                  d={strokeToSvgPath(currentStroke.points)}
                  fill="none"
                  stroke={currentStroke.color}
                  strokeWidth={currentStroke.size}
                  strokeOpacity={currentStroke.opacity}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </svg>

            {/* Shapes Layer (above drawing strokes, below labels) */}
            <svg
              className="absolute inset-0 overflow-visible pointer-events-none"
              style={{
                width: imageWidth > 0 ? `${imageWidth}px` : '100%',
                height: imageHeight > 0 ? `${imageHeight}px` : '100%',
                zIndex: 8,
              }}
            >
              {[...shapes, ...(activeShape ? [activeShape] : [])].map((shape) => {
                if (shape.visible === false) return null;
                const isSelected = selectedShapeIds.includes(shape.id);
                const center = getShapeCenter(shape);
                const rot = shape.rotation || 0;
                const transform = rot !== 0 ? `rotate(${rot} ${center.x} ${center.y})` : undefined;
                const strokeWidth = shape.strokeWidth || 2;
                const color = shape.color || '#ef4444';
                const fill = shape.fillColor && shape.fillColor !== 'transparent' ? shape.fillColor : 'none';
                const hitWidth = Math.max(strokeWidth + 10, 12);

                if (shape.type === 'line' || shape.type === 'arrow') {
                  const x1 = shape.x1 ?? shape.x;
                  const y1 = shape.y1 ?? shape.y;
                  const x2 = shape.x2 ?? shape.x + shape.width;
                  const y2 = shape.y2 ?? shape.y + shape.height;
                  const arrowPoly =
                    shape.type === 'arrow'
                      ? calculateArrowhead({ x: x1, y: y1 }, { x: x2, y: y2 }, 10 + strokeWidth * 1.8)
                      : null;

                  return (
                    <g
                      key={shape.id}
                      transform={transform}
                      onMouseDown={(e) => handleShapeMouseDown(e, shape.id)}
                      className={activeTool === 'select' ? 'cursor-move pointer-events-auto' : 'pointer-events-none'}
                    >
                      {/* Invisible wider hit target for easy selection */}
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke="transparent"
                        strokeWidth={hitWidth}
                        strokeLinecap="round"
                      />
                      {isSelected && (
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#38bdf8"
                          strokeWidth={strokeWidth + 4}
                          strokeOpacity={0.35}
                          strokeLinecap="round"
                        />
                      )}
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={color}
                        strokeWidth={strokeWidth}
                        strokeLinecap="round"
                      />
                      {arrowPoly && (
                        <polygon
                          points={arrowPoly.map((p) => `${p.x},${p.y}`).join(' ')}
                          fill={color}
                        />
                      )}
                    </g>
                  );
                }

                if (shape.type === 'rectangle' || shape.type === 'square') {
                  return (
                    <g
                      key={shape.id}
                      transform={transform}
                      onMouseDown={(e) => handleShapeMouseDown(e, shape.id)}
                      className={activeTool === 'select' ? 'cursor-move pointer-events-auto' : 'pointer-events-none'}
                    >
                      <rect
                        x={shape.x}
                        y={shape.y}
                        width={Math.max(shape.width, 1)}
                        height={Math.max(shape.height, 1)}
                        fill="transparent"
                        stroke="transparent"
                        strokeWidth={hitWidth}
                      />
                      {isSelected && (
                        <rect
                          x={shape.x}
                          y={shape.y}
                          width={Math.max(shape.width, 1)}
                          height={Math.max(shape.height, 1)}
                          fill="none"
                          stroke="#38bdf8"
                          strokeWidth={strokeWidth + 4}
                          strokeOpacity={0.35}
                        />
                      )}
                      <rect
                        x={shape.x}
                        y={shape.y}
                        width={Math.max(shape.width, 1)}
                        height={Math.max(shape.height, 1)}
                        fill={fill}
                        stroke={color}
                        strokeWidth={strokeWidth}
                        strokeLinejoin="miter"
                      />
                    </g>
                  );
                }

                const rx = Math.max(shape.width / 2, 0.5);
                const ry = Math.max(shape.height / 2, 0.5);
                return (
                  <g
                    key={shape.id}
                    transform={transform}
                    onMouseDown={(e) => handleShapeMouseDown(e, shape.id)}
                    className={activeTool === 'select' ? 'cursor-move pointer-events-auto' : 'pointer-events-none'}
                  >
                    <ellipse
                      cx={center.x}
                      cy={center.y}
                      rx={rx}
                      ry={ry}
                      fill="transparent"
                      stroke="transparent"
                      strokeWidth={hitWidth}
                    />
                    {isSelected && (
                      <ellipse
                        cx={center.x}
                        cy={center.y}
                        rx={rx}
                        ry={ry}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={strokeWidth + 4}
                        strokeOpacity={0.35}
                      />
                    )}
                    <ellipse
                      cx={center.x}
                      cy={center.y}
                      rx={rx}
                      ry={ry}
                      fill={fill}
                      stroke={color}
                      strokeWidth={strokeWidth}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Interactive Shape Handles (Resize & Rotate) when a single shape is selected in Select mode */}
            {activeTool === 'select' &&
              selectedShapeIds.length === 1 &&
              (() => {
                const sel = shapes.find((s) => s.id === selectedShapeIds[0]);
                if (!sel || sel.visible === false) return null;
                const center = getShapeCenter(sel);
                const rot = sel.rotation || 0;

                if (sel.type === 'line' || sel.type === 'arrow') {
                  const rawP1 = { x: sel.x1 ?? sel.x, y: sel.y1 ?? sel.y };
                  const rawP2 = {
                    x: sel.x2 ?? sel.x + sel.width,
                    y: sel.y2 ?? sel.y + sel.height,
                  };
                  const p1 = rot ? rotatePointAround(rawP1, center, rot) : rawP1;
                  const p2 = rot ? rotatePointAround(rawP2, center, rot) : rawP2;
                  const rotHandle = { x: center.x, y: Math.min(p1.y, p2.y) - 24 };

                  return (
                    <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 45 }}>
                      <div
                        onMouseDown={(e) => handleLineEndpointMouseDown(e, sel, 'start')}
                        className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full bg-white border-2 border-sky-500 cursor-crosshair pointer-events-auto shadow hover:scale-125 transition-transform"
                        style={{ left: `${p1.x}px`, top: `${p1.y}px` }}
                        title="Drag endpoint (Hold Shift to snap H/V)"
                      />
                      <div
                        onMouseDown={(e) => handleLineEndpointMouseDown(e, sel, 'end')}
                        className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full bg-white border-2 border-sky-500 cursor-crosshair pointer-events-auto shadow hover:scale-125 transition-transform"
                        style={{ left: `${p2.x}px`, top: `${p2.y}px` }}
                        title="Drag endpoint (Hold Shift to snap H/V)"
                      />
                      <div
                        onMouseDown={(e) => handleShapeRotateMouseDown(e, sel)}
                        className="absolute -ml-2.5 -mt-2.5 w-5 h-5 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow border border-white/80 cursor-grab active:cursor-grabbing pointer-events-auto"
                        style={{ left: `${rotHandle.x}px`, top: `${rotHandle.y}px` }}
                        title={`Rotate (${rot}°)`}
                      >
                        <RotateCw className="w-3 h-3" />
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    className="absolute pointer-events-none border border-dashed border-sky-400/80"
                    style={{
                      left: `${sel.x}px`,
                      top: `${sel.y}px`,
                      width: `${Math.max(sel.width, 1)}px`,
                      height: `${Math.max(sel.height, 1)}px`,
                      transform: `rotate(${rot}deg)`,
                      transformOrigin: 'center center',
                      zIndex: 45,
                    }}
                  >
                    {/* Rotation Handle */}
                    <div
                      onMouseDown={(e) => handleShapeRotateMouseDown(e, sel)}
                      className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing pointer-events-auto group"
                      title={`Rotate (${rot}°)`}
                    >
                      <div className="w-5 h-5 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow border border-white/80 group-hover:scale-110 transition-transform">
                        <RotateCw className="w-3 h-3" />
                      </div>
                      <div className="w-0.5 h-2 bg-sky-400/80" />
                    </div>

                    {/* 4 Corner Resize Handles */}
                    {(
                      [
                        { corner: 'nw', pos: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
                        { corner: 'ne', pos: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
                        { corner: 'sw', pos: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
                        { corner: 'se', pos: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
                      ] as const
                    ).map((h) => (
                      <div
                        key={h.corner}
                        onMouseDown={(e) => handleShapeResizeMouseDown(e, sel, h.corner)}
                        className={`absolute ${h.pos} w-3 h-3 bg-white border-2 border-sky-500 rounded-sm shadow pointer-events-auto hover:scale-125 transition-transform`}
                        style={{ cursor: h.cursor }}
                        title="Drag to resize"
                      />
                    ))}
                  </div>
                );
              })()}

            {/* Labels Layer (over drawing strokes and shapes) */}
            <div
              className={`absolute inset-0 pointer-events-none ${
                activeTool === 'select'
                  ? '[&>div]:pointer-events-auto [&>button]:pointer-events-auto'
                  : ''
              }`}
              style={{ zIndex: 10 }}
            >
              {labels.map((label) => (
                <LabelItemView
                  key={label.id}
                  label={label}
                  isSelected={selectedIds.includes(label.id)}
                  scale={zoom.scale}
                  onMouseDown={handleLabelMouseDown}
                  onPointerPinMouseDown={handlePointerPinMouseDown}
                  onWaypointMouseDown={handleWaypointMouseDown}
                  onAddWaypoint={handleAddWaypoint}
                  onDeleteWaypoint={handleDeleteWaypoint}
                  onRotateMouseDown={handleRotateMouseDown}
                  onResizeMouseDown={handleResizeMouseDown}
                  onTextChange={handleTextChange}
                />
              ))}
            </div>

            {/* Marquee Selection Rectangle */}
            {marquee.active && marqueeWidth > 2 && (
              <div
                className="absolute border border-sky-400 bg-sky-500/20 pointer-events-none rounded z-50"
                style={{
                  left: `${marqueeMinX}px`,
                  top: `${marqueeMinY}px`,
                  width: `${marqueeWidth}px`,
                  height: `${marqueeHeight}px`,
                  borderStyle: 'dashed',
                  borderWidth: '1.5px',
                }}
              />
            )}
          </div>
        ) : (
          <div className="p-12 text-center text-slate-500 border-2 border-dashed border-slate-800 rounded-xl max-w-md">
            <Upload className="w-10 h-10 mx-auto text-slate-600 mb-3" />
            <h3 className="text-slate-300 font-semibold mb-1">No Image Loaded</h3>
            <p className="text-xs text-slate-400 mb-4">
              Drag & drop an image here, click Upload Image in the top toolbar, or choose from Sample Diagrams.
            </p>
          </div>
        )}
      </div>

      {/* Floating Canvas Helper Tooltip */}
      <div className="absolute bottom-3 left-3 bg-slate-900/90 backdrop-blur border border-slate-800 px-3 py-1.5 rounded-lg text-[11px] text-slate-400 flex items-center gap-3 shadow-lg pointer-events-none z-30">
        {activeTool === 'select' ? (
          <>
            <span className="flex items-center gap-1">
              <MousePointer className="w-3 h-3 text-sky-400" /> Click / Drag box to multi-select
            </span>
            <span className="text-slate-700">•</span>
            <span className="flex items-center gap-1">
              <Move className="w-3 h-3 text-sky-400" /> Drag to move batch
            </span>
            <span className="text-slate-700">•</span>
            <span className="flex items-center gap-1">
              <Hand className="w-3 h-3 text-sky-400" /> Space + Drag to Pan
            </span>
          </>
        ) : activeTool === 'brush' ? (
          <span className="flex items-center gap-1 text-amber-300">
            <Paintbrush className="w-3.5 h-3.5" /> Click and drag to paint directly on the image
          </span>
        ) : activeTool === 'shape' ? (
          <span className="flex items-center gap-1 text-emerald-300">
            <Shapes className="w-3.5 h-3.5" /> Drag to draw shape (Hold Shift to snap lines H/V)
          </span>
        ) : activeTool === 'region' ? (
          <span className="flex items-center gap-1 text-violet-300">
            <BoxSelect className="w-3.5 h-3.5" /> Drag to select image region, then Cut, Copy, Paste, Move, Rotate or Flip
          </span>
        ) : (
          <span className="flex items-center gap-1 text-rose-300">
            <Eraser className="w-3.5 h-3.5" /> Drag across strokes or diagram to erase
          </span>
        )}
      </div>

      {/* Drag Over Overlay */}
      {isDragOver && (
        <div className="absolute inset-0 bg-sky-950/80 backdrop-blur-sm border-2 border-dashed border-sky-400 flex flex-col items-center justify-center text-sky-200 z-50 pointer-events-none">
          <Upload className="w-12 h-12 text-sky-400 mb-2 animate-bounce" />
          <p className="text-base font-semibold">Drop image to load</p>
          <p className="text-xs text-sky-400/80">Supports PNG, JPEG, SVG, WebP</p>
        </div>
      )}

      {/* Interactive Brush / Eraser Floating Cursor Ring */}
      {(activeTool === 'brush' || activeTool === 'eraser') && mouseClientPos && (
        <div
          className="fixed pointer-events-none rounded-full transform -translate-x-1/2 -translate-y-1/2 z-50 transition-none"
          style={{
            left: `${mouseClientPos.x}px`,
            top: `${mouseClientPos.y}px`,
            width: `${Math.max(brushSize * zoom.scale, 6)}px`,
            height: `${Math.max(brushSize * zoom.scale, 6)}px`,
            border: `1.5px solid ${activeTool === 'eraser' ? '#ffffff' : brushColor}`,
            backgroundColor: activeTool === 'eraser' ? 'rgba(255,255,255,0.2)' : `${brushColor}33`,
            boxShadow: '0 0 0 1px rgba(0,0,0,0.6)',
          }}
        >
          {/* Exact Center Dot */}
          <div
            className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              width: '4px',
              height: '4px',
              backgroundColor: activeTool === 'eraser' ? '#ffffff' : brushColor,
              boxShadow: '0 0 0 1px rgba(0,0,0,0.8)',
            }}
          />
        </div>
      )}
    </div>
  );
};
