import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Header } from './components/Header';
import { CanvasArea } from './components/CanvasArea';
import { TextImporter } from './components/TextImporter';
import { BatchControls } from './components/BatchControls';
import { LabelList } from './components/LabelList';
import { SampleImagesModal } from './components/SampleImagesModal';
import {
  LabelItem,
  ZoomState,
  BatchAlignType,
  SampleImageInfo,
  ActiveTool,
  DrawingStroke,
  PointerLine,
  ShapeItem,
  ShapeType,
  ImagePatchItem,
  CutMaskItem,
  getLabelPointerLines
} from './types';
import { mergeAndExportClientCanvas, downloadDataUrl } from './utils/canvasMerge';
import { uploadImageToServer, mergeOnServer, fetchServerSamples } from './utils/api';
import { extractImageRegionDataUrl, RegionRect } from './utils/regionUtils';
import {
  saveWorkspace,
  loadWorkspace,
  ImageDocument,
  AutosaveWorkspace,
} from './utils/autosave';
import { ListPlus, Sliders, List, AlertCircle, CheckCircle2, Plus, X, Image as ImageIcon } from 'lucide-react';

export const App: React.FC = () => {
  // Image state
  const [imageName, setImageName] = useState<string>('motherboard-architecture.svg');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [imageWidth, setImageWidth] = useState<number>(1000);
  const [imageHeight, setImageHeight] = useState<number>(750);

  // Labels and selection state
  const [labels, setLabels] = useState<LabelItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'import' | 'batch' | 'list'>('batch');

  // Drawing Brush & Tool states
  const [activeTool, setActiveTool] = useState<ActiveTool>('select');
  const [brushSize, setBrushSize] = useState<number>(10);
  const [brushColor, setBrushColor] = useState<string>('#ef4444');
  const [brushOpacity, setBrushOpacity] = useState<number>(1);
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);

  // Shapes tool states
  const [shapeType, setShapeType] = useState<ShapeType>('line');
  const [shapeColor, setShapeColor] = useState<string>('#ef4444');
  const [shapeStrokeWidth, setShapeStrokeWidth] = useState<number>(2);
  const [shapes, setShapes] = useState<ShapeItem[]>([]);
  const [selectedShapeIds, setSelectedShapeIds] = useState<string[]>([]);

  // Region Selection & Image Patch Transform states
  const [patches, setPatches] = useState<ImagePatchItem[]>([]);
  const [cutMasks, setCutMasks] = useState<CutMaskItem[]>([]);
  const [selectedPatchIds, setSelectedPatchIds] = useState<string[]>([]);
  const [regionSelection, setRegionSelection] = useState<RegionRect | null>(null);
  const [clipboardPatch, setClipboardPatch] = useState<{
    imageDataUrl: string;
    width: number;
    height: number;
    sourceX?: number;
    sourceY?: number;
    rotation?: number;
    flipH?: boolean;
    flipV?: boolean;
  } | null>(null);
  const pasteCountRef = useRef<number>(0);

  // Zoom and pan
  const [zoom, setZoom] = useState<ZoomState>({ scale: 0.9, panX: 60, panY: 40 });

  // History stack for Undo / Redo
  const [history, setHistory] = useState<
    {
      labels: LabelItem[];
      strokes: DrawingStroke[];
      shapes: ShapeItem[];
      patches: ImagePatchItem[];
      cutMasks: CutMaskItem[];
    }[]
  >([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const isUndoRedoActionRef = useRef(false);

  // Multi-image workspace state
  const [documents, setDocuments] = useState<ImageDocument[]>([]);
  const [activeDocId, setActiveDocId] = useState<string>('');
  const newImageInputRef = useRef<HTMLInputElement>(null);

  // Autosave refs
  const hasHydratedRef = useRef(false);
  const localImageBlobRef = useRef<Blob | null>(null);
  const latestWorkspaceRef = useRef<AutosaveWorkspace | null>(null);

  // Modals & notifications
  const [isSamplesModalOpen, setIsSamplesModalOpen] = useState(false);
  const [sampleList, setSampleList] = useState<SampleImageInfo[]>([]);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // Push state to undo/redo history
  const pushHistory = useCallback(
    (
      newLabels: LabelItem[],
      newStrokes: DrawingStroke[],
      newShapes: ShapeItem[],
      newPatches: ImagePatchItem[] = patches,
      newCutMasks: CutMaskItem[] = cutMasks
    ) => {
      if (isUndoRedoActionRef.current) {
        isUndoRedoActionRef.current = false;
        return;
      }
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [
          ...sliced,
          {
            labels: newLabels,
            strokes: newStrokes,
            shapes: newShapes,
            patches: newPatches,
            cutMasks: newCutMasks,
          },
        ];
      });
      setHistoryIndex((prev) => prev + 1);
    },
    [historyIndex, patches, cutMasks]
  );

  // Update labels and push to history
  const updateLabelsWithHistory = useCallback(
    (newLabels: LabelItem[]) => {
      setLabels(newLabels);
      pushHistory(newLabels, strokes, shapes, patches, cutMasks);
    },
    [pushHistory, strokes, shapes, patches, cutMasks]
  );

  // Update strokes and push to history
  const updateStrokesWithHistory = useCallback(
    (newStrokes: DrawingStroke[]) => {
      setStrokes(newStrokes);
      pushHistory(labels, newStrokes, shapes, patches, cutMasks);
    },
    [pushHistory, labels, shapes, patches, cutMasks]
  );

  // Update shapes and push to history
  const updateShapesWithHistory = useCallback(
    (newShapes: ShapeItem[]) => {
      setShapes(newShapes);
      pushHistory(labels, strokes, newShapes, patches, cutMasks);
    },
    [pushHistory, labels, strokes, patches, cutMasks]
  );

  // Update patches and push to history
  const updatePatchesWithHistory = useCallback(
    (newPatches: ImagePatchItem[], newCutMasks: CutMaskItem[] = cutMasks) => {
      setPatches(newPatches);
      setCutMasks(newCutMasks);
      pushHistory(labels, strokes, shapes, newPatches, newCutMasks);
    },
    [pushHistory, labels, strokes, shapes, cutMasks]
  );

  const computeFitZoom = (w: number, h: number): ZoomState => {
    const viewportWidth = Math.max(window.innerWidth - 360, 320);
    const viewportHeight = Math.max(window.innerHeight - 88, 280);
    const scaleX = (viewportWidth * 0.85) / Math.max(w, 1);
    const scaleY = (viewportHeight * 0.85) / Math.max(h, 1);
    const fitScale = Math.min(scaleX, scaleY, 1.0);
    const panX = Math.max(Math.round((viewportWidth - w * fitScale) / 2), 20);
    const panY = Math.max(Math.round((viewportHeight - h * fitScale) / 2), 20);
    return { scale: fitScale, panX, panY };
  };

  const applyDocumentToEditor = (doc: ImageDocument) => {
    const restoredUrl = doc.imageBlob
      ? URL.createObjectURL(doc.imageBlob)
      : doc.imageUrl;
    localImageBlobRef.current = doc.imageBlob ?? null;

    setImageName(doc.imageName);
    setImageUrl(restoredUrl);
    setImageWidth(doc.imageWidth);
    setImageHeight(doc.imageHeight);
    setLabels(doc.labels || []);
    setStrokes(doc.strokes || []);
    setShapes(doc.shapes || []);
    setPatches(doc.patches || []);
    setCutMasks(doc.cutMasks || []);
    setHistory(
      doc.history && doc.history.length > 0
        ? doc.history.map((h) => ({
            ...h,
            shapes: h.shapes || [],
            patches: h.patches || [],
            cutMasks: h.cutMasks || [],
          }))
        : [
            {
              labels: doc.labels || [],
              strokes: doc.strokes || [],
              shapes: doc.shapes || [],
              patches: doc.patches || [],
              cutMasks: doc.cutMasks || [],
            },
          ]
    );
    setHistoryIndex(
      typeof doc.historyIndex === 'number' && doc.historyIndex >= 0
        ? doc.historyIndex
        : 0
    );
    if (doc.zoom) {
      setZoom(doc.zoom);
    }
    setSelectedIds([]);
    setSelectedShapeIds([]);
    setSelectedPatchIds([]);
    setRegionSelection(null);
  };

  const getCurrentDocSnapshot = (): ImageDocument => ({
    id: activeDocId || `doc-${Date.now()}`,
    imageName,
    imageUrl,
    imageWidth,
    imageHeight,
    imageBlob: imageUrl.startsWith('blob:') ? localImageBlobRef.current : null,
    labels,
    strokes,
    shapes,
    patches,
    cutMasks,
    history,
    historyIndex,
    zoom,
    updatedAt: Date.now(),
  });

  // Load autosaved workspace (if any) or initial sample from backend
  useEffect(() => {
    async function init() {
      const [savedWorkspace, samples] = await Promise.all([
        loadWorkspace(),
        fetchServerSamples(),
      ]);

      if (samples.length > 0) {
        setSampleList(samples);
      }

      if (savedWorkspace && savedWorkspace.documents.length > 0) {
        const activeDoc =
          savedWorkspace.documents.find((d) => d.id === savedWorkspace.activeDocId) ||
          savedWorkspace.documents[0];
        setDocuments(savedWorkspace.documents);
        setActiveDocId(activeDoc.id);
        applyDocumentToEditor(activeDoc);
        hasHydratedRef.current = true;
        return;
      }

      if (samples.length > 0) {
        const initialSample = samples[0];
        const fitZoom = computeFitZoom(initialSample.width, initialSample.height);
        const initialLabels: LabelItem[] = initialSample.defaultLabels.map((text, i) => ({
          id: `label-${Date.now()}-${i}`,
          text,
          x: 40 + (i % 2) * 170,
          y: 420 + Math.floor(i / 2) * 55,
          fontSize: 14,
          fontFamily: 'Inter, sans-serif',
          textColor: '#ffffff',
          backgroundColor: 'rgba(15, 23, 42, 0.9)',
          borderColor: '#38bdf8',
          borderWidth: 1.5,
          borderRadius: 6,
          padding: 8,
          hasPointer: false,
          visible: true,
          zIndex: 10 + i,
        }));

        const initialDoc: ImageDocument = {
          id: `doc-${Date.now()}`,
          imageName: initialSample.name,
          imageUrl: initialSample.svgDataUrl,
          imageWidth: initialSample.width,
          imageHeight: initialSample.height,
          imageBlob: null,
          labels: initialLabels,
          strokes: [],
          shapes: [],
          patches: [],
          cutMasks: [],
          history: [{ labels: initialLabels, strokes: [], shapes: [], patches: [], cutMasks: [] }],
          historyIndex: 0,
          zoom: fitZoom,
          updatedAt: Date.now(),
        };

        setDocuments([initialDoc]);
        setActiveDocId(initialDoc.id);
        applyDocumentToEditor(initialDoc);
      }

      hasHydratedRef.current = true;
    }
    init();
  }, []);

  // Automatically save workspace & all open image documents to IndexedDB
  useEffect(() => {
    if (!hasHydratedRef.current || !imageUrl || !activeDocId) return;

    const currentSnapshot = getCurrentDocSnapshot();
    const updatedDocs = documents.some((d) => d.id === activeDocId)
      ? documents.map((d) => (d.id === activeDocId ? currentSnapshot : d))
      : [...documents, currentSnapshot];

    const workspace: AutosaveWorkspace = {
      activeDocId,
      documents: updatedDocs,
      updatedAt: Date.now(),
    };
    latestWorkspaceRef.current = workspace;

    const timer = window.setTimeout(() => {
      saveWorkspace(workspace).catch((err) => {
        console.warn('Autosave failed:', err);
      });
    }, 250);

    return () => window.clearTimeout(timer);
  }, [activeDocId, documents, imageName, imageUrl, imageWidth, imageHeight, labels, strokes, shapes, patches, cutMasks, history, historyIndex, zoom]);

  // Flush latest autosave immediately when the page is about to unload/hide
  useEffect(() => {
    const flushAutosave = () => {
      if (hasHydratedRef.current && latestWorkspaceRef.current) {
        saveWorkspace(latestWorkspaceRef.current).catch(() => {});
      }
    };
    window.addEventListener('beforeunload', flushAutosave);
    window.addEventListener('pagehide', flushAutosave);
    return () => {
      window.removeEventListener('beforeunload', flushAutosave);
      window.removeEventListener('pagehide', flushAutosave);
    };
  }, []);

  // Automatically switch tab to batch when items are selected
  useEffect(() => {
    if (selectedIds.length > 0) {
      setActiveTab('batch');
    }
  }, [selectedIds.length]);

  // Keyboard shortcut tool switching (V = Select, B = Brush, E = Eraser)
  useEffect(() => {
    const handleToolShortcuts = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement).isContentEditable
      ) {
        return;
      }

      if (e.key === 'v' || e.key === 'V') {
        setActiveTool('select');
      } else if (e.key === 'b' || e.key === 'B') {
        setActiveTool('brush');
      } else if (e.key === 'e' || e.key === 'E') {
        setActiveTool('eraser');
      } else if (e.key === 's' || e.key === 'S') {
        setActiveTool('shape');
      } else if (e.key === 'r' || e.key === 'R') {
        setActiveTool('region');
      }
    };

    window.addEventListener('keydown', handleToolShortcuts);
    return () => window.removeEventListener('keydown', handleToolShortcuts);
  }, []);

  // Undo / Redo handlers
  const canUndo = historyIndex > 0;
  const canRedo = historyIndex < history.length - 1;

  const handleUndo = () => {
    if (!canUndo) return;
    isUndoRedoActionRef.current = true;
    const targetState = history[historyIndex - 1];
    setHistoryIndex((prev) => prev - 1);
    setLabels(targetState.labels);
    setStrokes(targetState.strokes);
    setShapes(targetState.shapes || []);
    setPatches(targetState.patches || []);
    setCutMasks(targetState.cutMasks || []);
  };

  const handleRedo = () => {
    if (!canRedo) return;
    isUndoRedoActionRef.current = true;
    const targetState = history[historyIndex + 1];
    setHistoryIndex((prev) => prev + 1);
    setLabels(targetState.labels);
    setStrokes(targetState.strokes);
    setShapes(targetState.shapes || []);
    setPatches(targetState.patches || []);
    setCutMasks(targetState.cutMasks || []);
  };

  const handleDeleteSelectedShapes = () => {
    if (selectedShapeIds.length === 0) return;
    const remaining = shapes.filter((s) => !selectedShapeIds.includes(s.id));
    updateShapesWithHistory(remaining);
    setSelectedShapeIds([]);
    showToast(`Deleted ${selectedShapeIds.length} shape(s)`, 'success');
  };

  const handleShapeColorChange = (color: string) => {
    setShapeColor(color);
    if (selectedShapeIds.length > 0) {
      const updated = shapes.map((s) =>
        selectedShapeIds.includes(s.id) ? { ...s, color } : s
      );
      updateShapesWithHistory(updated);
    }
  };

  const handleShapeStrokeWidthChange = (width: number) => {
    setShapeStrokeWidth(width);
    if (selectedShapeIds.length > 0) {
      const updated = shapes.map((s) =>
        selectedShapeIds.includes(s.id) ? { ...s, strokeWidth: width } : s
      );
      updateShapesWithHistory(updated);
    }
  };

  // Lift a raw regionSelection into a movable/transformable ImagePatchItem + white CutMaskItem
  const handleLiftRegion = async (
    rect: RegionRect,
    overrides?: Partial<ImagePatchItem>
  ): Promise<ImagePatchItem | null> => {
    if (!imageUrl || rect.width < 2 || rect.height < 2) return null;
    try {
      const imageDataUrl = await extractImageRegionDataUrl(imageUrl, rect, cutMasks, patches);
      const mask: CutMaskItem = {
        id: `mask-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
      };
      const newPatch: ImagePatchItem = {
        id: `patch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        imageDataUrl,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        rotation: 0,
        flipH: false,
        flipV: false,
        zIndex: (patches.length || 0) + 1,
        visible: true,
        ...overrides,
      };
      const nextPatches = [...patches, newPatch];
      const nextMasks = [...cutMasks, mask];
      updatePatchesWithHistory(nextPatches, nextMasks);
      setRegionSelection(null);
      setSelectedPatchIds([newPatch.id]);
      return newPatch;
    } catch (err: any) {
      showToast(`Failed to extract selection: ${err.message}`, 'error');
      return null;
    }
  };

  const handleCopyRegion = async () => {
    if (selectedPatchIds.length > 0) {
      const target = patches.find((p) => p.id === selectedPatchIds[0]);
      if (!target) return;
      pasteCountRef.current = 0;
      setClipboardPatch({
        imageDataUrl: target.imageDataUrl,
        width: target.width,
        height: target.height,
        sourceX: target.x,
        sourceY: target.y,
        rotation: target.rotation || 0,
        flipH: target.flipH || false,
        flipV: target.flipV || false,
      });
      showToast('Copied cutout to clipboard', 'success');
      return;
    }

    if (regionSelection && regionSelection.width >= 2 && regionSelection.height >= 2 && imageUrl) {
      try {
        const imageDataUrl = await extractImageRegionDataUrl(imageUrl, regionSelection, cutMasks, patches);
        pasteCountRef.current = 0;
        setClipboardPatch({
          imageDataUrl,
          width: regionSelection.width,
          height: regionSelection.height,
          sourceX: regionSelection.x,
          sourceY: regionSelection.y,
          rotation: 0,
          flipH: false,
          flipV: false,
        });
        showToast('Copied selected region to clipboard', 'success');
      } catch (err: any) {
        showToast(`Copy failed: ${err.message}`, 'error');
      }
    }
  };

  const handleCutRegion = async () => {
    if (selectedPatchIds.length > 0) {
      const target = patches.find((p) => p.id === selectedPatchIds[0]);
      if (!target) return;
      pasteCountRef.current = 0;
      setClipboardPatch({
        imageDataUrl: target.imageDataUrl,
        width: target.width,
        height: target.height,
        sourceX: target.x,
        sourceY: target.y,
        rotation: target.rotation || 0,
        flipH: target.flipH || false,
        flipV: target.flipV || false,
      });
      const remaining = patches.filter((p) => !selectedPatchIds.includes(p.id));
      updatePatchesWithHistory(remaining, cutMasks);
      setSelectedPatchIds([]);
      showToast('Cut selection to clipboard', 'success');
      return;
    }

    if (regionSelection && regionSelection.width >= 2 && regionSelection.height >= 2 && imageUrl) {
      try {
        const imageDataUrl = await extractImageRegionDataUrl(imageUrl, regionSelection, cutMasks, patches);
        pasteCountRef.current = 0;
        setClipboardPatch({
          imageDataUrl,
          width: regionSelection.width,
          height: regionSelection.height,
          sourceX: regionSelection.x,
          sourceY: regionSelection.y,
          rotation: 0,
          flipH: false,
          flipV: false,
        });
        const mask: CutMaskItem = {
          id: `mask-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          x: regionSelection.x,
          y: regionSelection.y,
          width: regionSelection.width,
          height: regionSelection.height,
        };
        updatePatchesWithHistory(patches, [...cutMasks, mask]);
        setRegionSelection(null);
        showToast('Cut selected region to clipboard', 'success');
      } catch (err: any) {
        showToast(`Cut failed: ${err.message}`, 'error');
      }
    }
  };

  const handlePasteRegion = () => {
    if (!clipboardPatch) return;
    pasteCountRef.current += 1;
    const offset = pasteCountRef.current * 24;
    const baseX = clipboardPatch.sourceX ?? Math.round(imageWidth / 2 - clipboardPatch.width / 2);
    const baseY = clipboardPatch.sourceY ?? Math.round(imageHeight / 2 - clipboardPatch.height / 2);
    const pasteX = Math.max(0, Math.min(Math.max(imageWidth - clipboardPatch.width, 0), baseX + offset));
    const pasteY = Math.max(0, Math.min(Math.max(imageHeight - clipboardPatch.height, 0), baseY + offset));
    const newPatch: ImagePatchItem = {
      id: `patch-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      imageDataUrl: clipboardPatch.imageDataUrl,
      x: pasteX,
      y: pasteY,
      width: clipboardPatch.width,
      height: clipboardPatch.height,
      rotation: clipboardPatch.rotation || 0,
      flipH: clipboardPatch.flipH || false,
      flipV: clipboardPatch.flipV || false,
      zIndex: (patches.length || 0) + 1,
      visible: true,
    };
    updatePatchesWithHistory([...patches, newPatch], cutMasks);
    setRegionSelection(null);
    setSelectedPatchIds([newPatch.id]);
    showToast('Pasted image region', 'success');
  };

  const handleRotatePatch = async (deg: 90 | 180 | 270) => {
    if (selectedPatchIds.length > 0) {
      const updated = patches.map((p) =>
        selectedPatchIds.includes(p.id)
          ? { ...p, rotation: ((p.rotation || 0) + deg) % 360 }
          : p
      );
      updatePatchesWithHistory(updated, cutMasks);
      return;
    }
    if (regionSelection && regionSelection.width >= 2 && regionSelection.height >= 2) {
      await handleLiftRegion(regionSelection, { rotation: deg });
    }
  };

  const handleFlipPatchH = async () => {
    if (selectedPatchIds.length > 0) {
      const updated = patches.map((p) =>
        selectedPatchIds.includes(p.id) ? { ...p, flipH: !p.flipH } : p
      );
      updatePatchesWithHistory(updated, cutMasks);
      return;
    }
    if (regionSelection && regionSelection.width >= 2 && regionSelection.height >= 2) {
      await handleLiftRegion(regionSelection, { flipH: true });
    }
  };

  const handleFlipPatchV = async () => {
    if (selectedPatchIds.length > 0) {
      const updated = patches.map((p) =>
        selectedPatchIds.includes(p.id) ? { ...p, flipV: !p.flipV } : p
      );
      updatePatchesWithHistory(updated, cutMasks);
      return;
    }
    if (regionSelection && regionSelection.width >= 2 && regionSelection.height >= 2) {
      await handleLiftRegion(regionSelection, { flipV: true });
    }
  };

  const handleDeleteSelectedPatches = () => {
    if (selectedPatchIds.length === 0) return;
    const remaining = patches.filter((p) => !selectedPatchIds.includes(p.id));
    updatePatchesWithHistory(remaining, cutMasks);
    setSelectedPatchIds([]);
    showToast('Deleted selected cutout', 'success');
  };

  // Keyboard shortcuts (Delete, Ctrl+A, Undo, Redo, Nudge)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement).isContentEditable
      ) {
        return;
      }

      // Delete / Backspace: Delete selected labels, shapes, or image patches
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleBatchDelete();
        } else if (selectedShapeIds.length > 0) {
          e.preventDefault();
          handleDeleteSelectedShapes();
        } else if (selectedPatchIds.length > 0) {
          e.preventDefault();
          handleDeleteSelectedPatches();
        }
      }

      // Ctrl/Cmd + X: Cut selected region/patch
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x') {
        if (regionSelection || selectedPatchIds.length > 0) {
          e.preventDefault();
          handleCutRegion();
        }
      }

      // Ctrl/Cmd + C: Copy selected region/patch
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (regionSelection || selectedPatchIds.length > 0) {
          e.preventDefault();
          handleCopyRegion();
        }
      }

      // Ctrl/Cmd + V: Paste copied region/patch
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (clipboardPatch) {
          e.preventDefault();
          handlePasteRegion();
        }
      }

      // Ctrl/Cmd + A: Select all
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedIds(labels.map((l) => l.id));
      }

      // Escape: Deselect all
      if (e.key === 'Escape') {
        e.preventDefault();
        setSelectedIds([]);
        setSelectedShapeIds([]);
        setSelectedPatchIds([]);
        setRegionSelection(null);
      }

      // Ctrl/Cmd + Z: Undo
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      }

      // Ctrl/Cmd + Y or Ctrl/Cmd + Shift + Z: Redo
      if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      }

      // Arrow keys to nudge selected labels
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) &&
        selectedIds.length > 0
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

        const updated = labels.map((l) => {
          if (selectedIds.includes(l.id)) {
            return { ...l, x: l.x + dx, y: l.y + dy };
          }
          return l;
        });
        updateLabelsWithHistory(updated);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedIds, selectedShapeIds, selectedPatchIds, regionSelection, clipboardPatch, labels, strokes, shapes, patches, cutMasks, canUndo, canRedo, historyIndex, history]);

  // Fit image to screen
  const handleFitToScreen = () => {
    const viewportWidth = window.innerWidth - 360;
    const viewportHeight = window.innerHeight - 56;
    if (imageWidth > 0 && imageHeight > 0) {
      const scaleX = (viewportWidth * 0.85) / imageWidth;
      const scaleY = (viewportHeight * 0.85) / imageHeight;
      const fitScale = Math.min(scaleX, scaleY, 1.5);
      const panX = Math.max((viewportWidth - imageWidth * fitScale) / 2, 20);
      const panY = Math.max((viewportHeight - imageHeight * fitScale) / 2, 20);
      setZoom({ scale: fitScale, panX, panY });
    }
  };

  const handleResetZoom = () => {
    setZoom({ scale: 1, panX: 60, panY: 40 });
  };

  // Add a new image as a separate editing tab without losing the current image or its edits
  const handleAddNewImage = async (file: File) => {
    const currentSnapshot = getCurrentDocSnapshot();
    const preservedDocs = documents.some((d) => d.id === activeDocId)
      ? documents.map((d) => (d.id === activeDocId ? currentSnapshot : d))
      : imageUrl
      ? [...documents, currentSnapshot]
      : [...documents];

    const newDocId = `doc-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;

    try {
      showToast('Adding new image...', 'success');
      const data = await uploadImageToServer(file);
      const fitZoom = computeFitZoom(data.width, data.height);
      const newDoc: ImageDocument = {
        id: newDocId,
        imageName: data.originalName,
        imageUrl: data.url,
        imageWidth: data.width,
        imageHeight: data.height,
        imageBlob: null,
        labels: [],
        strokes: [],
        history: [{ labels: [], strokes: [] }],
        historyIndex: 0,
        zoom: fitZoom,
        updatedAt: Date.now(),
      };
      setDocuments([...preservedDocs, newDoc]);
      setActiveDocId(newDoc.id);
      applyDocumentToEditor(newDoc);
      showToast(`Added "${data.originalName}" in new tab`, 'success');
    } catch {
      const localUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const fitZoom = computeFitZoom(img.naturalWidth, img.naturalHeight);
        const newDoc: ImageDocument = {
          id: newDocId,
          imageName: file.name,
          imageUrl: localUrl,
          imageWidth: img.naturalWidth,
          imageHeight: img.naturalHeight,
          imageBlob: file,
          labels: [],
          strokes: [],
          history: [{ labels: [], strokes: [] }],
          historyIndex: 0,
          zoom: fitZoom,
          updatedAt: Date.now(),
        };
        setDocuments([...preservedDocs, newDoc]);
        setActiveDocId(newDoc.id);
        applyDocumentToEditor(newDoc);
        showToast(`Added "${file.name}" in new tab`, 'success');
      };
      img.src = localUrl;
    }
  };

  // Switch between open image tabs without losing any edits
  const handleSwitchDocument = (targetId: string) => {
    if (targetId === activeDocId) return;
    const currentSnapshot = getCurrentDocSnapshot();
    const updatedDocs = documents.map((d) => (d.id === activeDocId ? currentSnapshot : d));
    const targetDoc = updatedDocs.find((d) => d.id === targetId);
    if (!targetDoc) return;

    setDocuments(updatedDocs);
    setActiveDocId(targetId);
    applyDocumentToEditor(targetDoc);
  };

  // Close an image tab (keeps at least 1 tab open)
  const handleCloseDocument = (targetId: string) => {
    if (documents.length <= 1) return;
    const currentSnapshot = getCurrentDocSnapshot();
    const updatedDocs = documents
      .map((d) => (d.id === activeDocId ? currentSnapshot : d))
      .filter((d) => d.id !== targetId);

    setDocuments(updatedDocs);
    if (targetId === activeDocId && updatedDocs.length > 0) {
      const nextDoc = updatedDocs[updatedDocs.length - 1];
      setActiveDocId(nextDoc.id);
      applyDocumentToEditor(nextDoc);
    }
  };

  // Image upload (updates current tab's image)
  const handleUploadFile = async (file: File) => {
    try {
      showToast('Uploading image...', 'success');
      const data = await uploadImageToServer(file);
      localImageBlobRef.current = null;
      setImageName(data.originalName);
      setImageUrl(data.url);
      setImageWidth(data.width);
      setImageHeight(data.height);
      showToast(`Loaded ${data.originalName} (${data.width}×${data.height}px)`, 'success');
    } catch (err: any) {
      localImageBlobRef.current = file;
      const localUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        setImageName(file.name);
        setImageUrl(localUrl);
        setImageWidth(img.naturalWidth);
        setImageHeight(img.naturalHeight);
        showToast(`Loaded ${file.name} locally`, 'success');
      };
      img.src = localUrl;
    }
  };

  // Select a preset sample diagram
  const handleSelectSample = (sample: SampleImageInfo) => {
    localImageBlobRef.current = null;
    setImageName(sample.name);
    setImageUrl(sample.svgDataUrl);
    setImageWidth(sample.width);
    setImageHeight(sample.height);

    const viewportWidth = window.innerWidth - 360;
    const viewportHeight = window.innerHeight - 56;
    const scaleX = (viewportWidth * 0.85) / sample.width;
    const scaleY = (viewportHeight * 0.85) / sample.height;
    const fitScale = Math.min(scaleX, scaleY, 1.0);
    const panX = Math.max(Math.round((viewportWidth - sample.width * fitScale) / 2), 20);
    const panY = Math.max(Math.round((viewportHeight - sample.height * fitScale) / 2), 20);
    setZoom({ scale: fitScale, panX, panY });

    const newLabels: LabelItem[] = sample.defaultLabels.map((text, i) => ({
      id: `label-${Date.now()}-${i}`,
      text,
      x: 40 + (i % 2) * 170,
      y: 420 + Math.floor(i / 2) * 55,
      fontSize: 14,
      fontFamily: 'Inter, sans-serif',
      textColor: '#ffffff',
      backgroundColor: 'rgba(15, 23, 42, 0.9)',
      borderColor: '#38bdf8',
      borderWidth: 1.5,
      borderRadius: 6,
      padding: 8,
      hasPointer: false,
      visible: true,
      zIndex: 10 + i,
    }));

    setStrokes([]);
    setShapes([]);
    setPatches([]);
    setCutMasks([]);
    setLabels(newLabels);
    pushHistory(newLabels, [], [], [], []);
    setSelectedIds([]);
    setSelectedShapeIds([]);
    setSelectedPatchIds([]);
    setRegionSelection(null);
    showToast(`Loaded diagram: ${sample.name}`, 'success');
  };

  // Add labels from Text Importer
  const handleAddLabels = (
    texts: string[],
    layout: 'grid' | 'column' | 'center' = 'grid',
    styleOptions?: Partial<LabelItem>
  ) => {
    const canvasW = Math.max(window.innerWidth - 360, 320);
    const canvasH = Math.max(window.innerHeight - 56, 300);
    const viewCenterX = (canvasW / 2 - zoom.panX) / Math.max(zoom.scale, 0.1);
    const viewCenterY = (canvasH / 2 - zoom.panY) / Math.max(zoom.scale, 0.1);

    const safeCenterX = Math.max(40, Math.min(Math.max(imageWidth - 140, 40), viewCenterX));
    const safeCenterY = Math.max(40, Math.min(Math.max(imageHeight - 60, 40), viewCenterY));

    const startX = Math.max(40, Math.min(Math.max(imageWidth - 260, 40), safeCenterX - 160));
    const startY = Math.max(40, Math.min(Math.max(imageHeight - 140, 40), safeCenterY - 70));
    const colWidth = 190;
    const rowHeight = 55;

    const newItems: LabelItem[] = texts.map((text, idx) => {
      let x = startX;
      let y = startY;

      if (layout === 'grid') {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        x = startX + col * colWidth;
        y = startY + row * rowHeight;
      } else if (layout === 'column') {
        x = startX;
        y = startY + idx * rowHeight;
      } else {
        x = safeCenterX - 45 + (idx % 2) * 20;
        y = safeCenterY - 18 + idx * 38;
      }

      return {
        id: `label-${Date.now()}-${idx}-${Math.random().toString(36).substring(2, 6)}`,
        text,
        x: Math.round(x),
        y: Math.round(y),
        fontSize: 18,
        fontFamily: 'Inter, sans-serif',
        textColor: '#0f172a',
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        borderWidth: 0,
        borderRadius: 6,
        padding: 6,
        hasPointer: false,
        visible: true,
        zIndex: labels.length + idx + 1,
        ...styleOptions,
      };
    });

    const updated = [...labels, ...newItems];
    updateLabelsWithHistory(updated);
    setSelectedIds(newItems.map((item) => item.id));
    showToast(`Added ${newItems.length} labels to canvas`, 'success');
  };

  // Batch Updates (Styles, colors, corner radius, etc.)
  const handleBatchUpdate = (updates: Partial<LabelItem>) => {
    const updated = labels.map((l) =>
      selectedIds.includes(l.id) ? { ...l, ...updates } : l
    );
    updateLabelsWithHistory(updated);
  };

  // Batch Font Size Delta
  const handleBatchFontSizeDelta = (delta: number) => {
    const updated = labels.map((l) => {
      if (selectedIds.includes(l.id)) {
        return {
          ...l,
          fontSize: Math.min(Math.max(l.fontSize + delta, 8), 72),
        };
      }
      return l;
    });
    updateLabelsWithHistory(updated);
  };

  // Batch Alignment
  const handleBatchAlign = (type: BatchAlignType) => {
    if (selectedIds.length < 2) return;
    const selected = labels.filter((l) => selectedIds.includes(l.id));

    const minX = Math.min(...selected.map((l) => l.x));
    const maxX = Math.max(...selected.map((l) => l.x));
    const avgX = Math.round(selected.reduce((sum, l) => sum + l.x, 0) / selected.length);

    const minY = Math.min(...selected.map((l) => l.y));
    const maxY = Math.max(...selected.map((l) => l.y));
    const avgY = Math.round(selected.reduce((sum, l) => sum + l.y, 0) / selected.length);

    let updated = [...labels];

    if (type === 'left') {
      updated = updated.map((l) => (selectedIds.includes(l.id) ? { ...l, x: minX } : l));
    } else if (type === 'center-x') {
      updated = updated.map((l) => (selectedIds.includes(l.id) ? { ...l, x: avgX } : l));
    } else if (type === 'right') {
      updated = updated.map((l) => (selectedIds.includes(l.id) ? { ...l, x: maxX } : l));
    } else if (type === 'top') {
      updated = updated.map((l) => (selectedIds.includes(l.id) ? { ...l, y: minY } : l));
    } else if (type === 'center-y') {
      updated = updated.map((l) => (selectedIds.includes(l.id) ? { ...l, y: avgY } : l));
    } else if (type === 'bottom') {
      updated = updated.map((l) => (selectedIds.includes(l.id) ? { ...l, y: maxY } : l));
    } else if (type === 'distribute-x') {
      const sorted = [...selected].sort((a, b) => a.x - b.x);
      const gap = (maxX - minX) / (sorted.length - 1 || 1);
      const idToX: Record<string, number> = {};
      sorted.forEach((l, i) => {
        idToX[l.id] = Math.round(minX + i * gap);
      });
      updated = updated.map((l) => (idToX[l.id] !== undefined ? { ...l, x: idToX[l.id] } : l));
    } else if (type === 'distribute-y') {
      const sorted = [...selected].sort((a, b) => a.y - b.y);
      const gap = (maxY - minY) / (sorted.length - 1 || 1);
      const idToY: Record<string, number> = {};
      sorted.forEach((l, i) => {
        idToY[l.id] = Math.round(minY + i * gap);
      });
      updated = updated.map((l) => (idToY[l.id] !== undefined ? { ...l, y: idToY[l.id] } : l));
    }

    updateLabelsWithHistory(updated);
  };

  // Batch Delete
  const handleBatchDelete = () => {
    const updated = labels.filter((l) => !selectedIds.includes(l.id));
    updateLabelsWithHistory(updated);
    setSelectedIds([]);
    showToast('Deleted selected labels', 'success');
  };

  // Batch Duplicate
  const handleBatchDuplicate = () => {
    const toDuplicate = labels.filter((l) => selectedIds.includes(l.id));
    const duplicates: LabelItem[] = toDuplicate.map((l, i) => ({
      ...l,
      id: `label-${Date.now()}-dup-${i}`,
      text: `${l.text} (copy)`,
      x: l.x + 25,
      y: l.y + 25,
      zIndex: labels.length + i + 1,
    }));

    const updated = [...labels, ...duplicates];
    updateLabelsWithHistory(updated);
    setSelectedIds(duplicates.map((d) => d.id));
    showToast(`Duplicated ${duplicates.length} labels`, 'success');
  };

  // Toggle leader pointer pin on/off
  const handleTogglePointer = () => {
    const anyHasPointer = labels.some(
      (l) =>
        selectedIds.includes(l.id) &&
        (l.hasPointer || (l.pointerLines && l.pointerLines.length > 0))
    );
    const updated = labels.map((l) => {
      if (selectedIds.includes(l.id)) {
        if (anyHasPointer) {
          // Disable
          return {
            ...l,
            hasPointer: false,
            pointerLines: [],
          };
        } else {
          // Enable
          const defaultLine: PointerLine = {
            id: `pl-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            target: { x: l.x + 130, y: l.y + 70 },
            lineType: 'straight',
            arrowType: 'arrow',
            style: 'dashed',
            width: 2,
          };
          return {
            ...l,
            hasPointer: true,
            pointerTarget: defaultLine.target,
            pointerLines: [defaultLine],
          };
        }
      }
      return l;
    });
    updateLabelsWithHistory(updated);
  };

  // Add an extra pointer line to selected labels (Multi-pointer lines)
  const handleAddPointerLine = () => {
    const updated = labels.map((l) => {
      if (selectedIds.includes(l.id)) {
        const existing = getLabelPointerLines(l);
        const newLine: PointerLine = {
          id: `pl-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          target: {
            x: l.x + 140 + existing.length * 35,
            y: l.y + 70 + existing.length * 35,
          },
          lineType: 'straight',
          arrowType: 'arrow',
          style: 'dashed',
          width: 2,
        };
        return {
          ...l,
          hasPointer: true,
          pointerLines: [...existing, newLine],
        };
      }
      return l;
    });
    updateLabelsWithHistory(updated);
    showToast('Added pointer line to selected label(s)', 'success');
  };

  // Add bend waypoint to lines of selected labels (Multiline Lines)
  const handleAddBendToLines = () => {
    const updated = labels.map((l) => {
      if (selectedIds.includes(l.id)) {
        const existing = getLabelPointerLines(l);
        const updatedLines = existing.map((line) => {
          const wps = [...(line.waypoints || [])];
          // Insert halfway between current last point and target
          const lastPoint = wps[wps.length - 1] || { x: l.x + 40, y: l.y + 20 };
          const newWp = {
            x: Math.round((lastPoint.x + line.target.x) / 2),
            y: Math.round((lastPoint.y + line.target.y) / 2),
          };
          wps.push(newWp);
          return {
            ...line,
            lineType: 'polyline' as const,
            waypoints: wps,
          };
        });
        return {
          ...l,
          hasPointer: true,
          pointerLines: updatedLines,
        };
      }
      return l;
    });
    updateLabelsWithHistory(updated);
    showToast('Added bend waypoint to pointer line(s)', 'success');
  };

  // Batch update pointer line styling (routing, arrowhead, stroke style, width)
  const handleBatchUpdateLineStyle = (style: Partial<PointerLine>) => {
    const updated = labels.map((l) => {
      if (selectedIds.includes(l.id)) {
        const lines = getLabelPointerLines(l);
        const updatedLines = lines.map((line) => ({
          ...line,
          ...style,
        }));
        return {
          ...l,
          pointerLines: updatedLines,
        };
      }
      return l;
    });
    updateLabelsWithHistory(updated);
  };

  // Clear all brush strokes
  const handleClearDrawings = () => {
    if (window.confirm('Clear all painted brush strokes on this image?')) {
      updateStrokesWithHistory([]);
      showToast('Cleared all painted brush strokes', 'success');
    }
  };

  // Single label delete & toggle visible
  const handleDeleteSingle = (id: string) => {
    const updated = labels.filter((l) => l.id !== id);
    updateLabelsWithHistory(updated);
    setSelectedIds((prev) => prev.filter((i) => i !== id));
  };

  const handleToggleVisible = (id: string) => {
    const updated = labels.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l));
    updateLabelsWithHistory(updated);
  };

  const handleClearAll = () => {
    if (window.confirm('Are you sure you want to remove all labels?')) {
      updateLabelsWithHistory([]);
      setSelectedIds([]);
    }
  };

  // Client-side instant Canvas Merge & Download
  const handleClientExport = async () => {
    if (!imageUrl) return;
    try {
      setIsExporting(true);
      const dataUrl = await mergeAndExportClientCanvas(
        imageUrl,
        labels,
        strokes,
        'png',
        0.95,
        shapes,
        patches,
        cutMasks
      );
      const filename = `labelled-${imageName.replace(/\.[^/.]+$/, '')}.png`;
      downloadDataUrl(dataUrl, filename);
      showToast('Merged image downloaded successfully!', 'success');
    } catch (err: any) {
      console.error(err);
      showToast(`Export failed: ${err.message}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  // Node.js Backend Compositing & Download
  const handleServerExport = async () => {
    if (!imageUrl) return;
    try {
      setIsExporting(true);
      showToast('Compositing on Node.js backend...', 'success');
      const result = await mergeOnServer(
        imageUrl,
        imageWidth,
        imageHeight,
        labels,
        strokes,
        'png',
        shapes,
        patches,
        cutMasks
      );
      const filename = `server-labelled-${imageName.replace(/\.[^/.]+$/, '')}.png`;
      downloadDataUrl(result.dataUrl, filename);
      showToast('Backend composited image downloaded!', 'success');
    } catch (err: any) {
      console.error('Server merge error:', err);
      showToast(`Backend merge failed: ${err.message}. Using client exporter.`, 'error');
      await handleClientExport();
    } finally {
      setIsExporting(false);
    }
  };

  const selectedLabels = labels.filter((l) => selectedIds.includes(l.id));

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-950 text-slate-100 font-sans">
      {/* Top Header with Tools, Brush & Export */}
      <Header
        imageName={imageName}
        imageWidth={imageWidth}
        imageHeight={imageHeight}
        totalLabels={labels.length}
        selectedCount={selectedIds.length}
        zoom={zoom}
        onZoomChange={setZoom}
        onFitToScreen={handleFitToScreen}
        onResetZoom={handleResetZoom}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onUploadImage={handleUploadFile}
        onOpenSamples={() => setIsSamplesModalOpen(true)}
        onClientExport={handleClientExport}
        onServerExport={handleServerExport}
        isExporting={isExporting}
        activeTool={activeTool}
        onToolChange={setActiveTool}
        brushSize={brushSize}
        onBrushSizeChange={setBrushSize}
        brushColor={brushColor}
        onBrushColorChange={setBrushColor}
        brushOpacity={brushOpacity}
        onBrushOpacityChange={setBrushOpacity}
        drawingStrokesCount={strokes.length}
        onClearDrawings={handleClearDrawings}
        shapeType={shapeType}
        onShapeTypeChange={setShapeType}
        shapeColor={shapeColor}
        onShapeColorChange={handleShapeColorChange}
        shapeStrokeWidth={shapeStrokeWidth}
        onShapeStrokeWidthChange={handleShapeStrokeWidthChange}
        selectedShapeCount={selectedShapeIds.length}
        onDeleteSelectedShapes={handleDeleteSelectedShapes}
        hasRegionSelection={Boolean(regionSelection && regionSelection.width >= 2 && regionSelection.height >= 2)}
        selectedPatchCount={selectedPatchIds.length}
        hasClipboardPatch={Boolean(clipboardPatch)}
        onCutRegion={handleCutRegion}
        onCopyRegion={handleCopyRegion}
        onPasteRegion={handlePasteRegion}
        onRotatePatch={handleRotatePatch}
        onFlipPatchH={handleFlipPatchH}
        onFlipPatchV={handleFlipPatchV}
        onDeleteSelectedPatches={handleDeleteSelectedPatches}
      />

      {/* Multi-Image Tabs Bar + Add New Image */}
      <div className="h-9 bg-slate-900/90 border-b border-slate-800 px-3 flex items-center gap-1.5 overflow-x-auto shrink-0 select-none">
        {documents.map((doc) => {
          const isActive = doc.id === activeDocId;
          const displayName = isActive ? imageName : doc.imageName;
          const editCount = isActive
            ? labels.length + strokes.length + shapes.length
            : (doc.labels?.length || 0) + (doc.strokes?.length || 0) + (doc.shapes?.length || 0);

          return (
            <div
              key={doc.id}
              onClick={() => handleSwitchDocument(doc.id)}
              className={`group flex items-center gap-1.5 px-2.5 py-1 rounded text-xs cursor-pointer border transition-colors max-w-[200px] shrink-0 ${
                isActive
                  ? 'bg-slate-800 text-sky-300 border-sky-500/50 font-medium'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
              title={displayName}
            >
              <ImageIcon className="w-3 h-3 shrink-0 text-sky-400" />
              <span className="truncate">{displayName}</span>
              {editCount > 0 && (
                <span className="text-[10px] px-1 rounded bg-slate-900 text-slate-400 font-mono">
                  {editCount}
                </span>
              )}
              {documents.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseDocument(doc.id);
                  }}
                  className="p-0.5 rounded hover:bg-slate-700 text-slate-500 hover:text-rose-400 transition-colors"
                  title="Close image tab"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <input
          type="file"
          ref={newImageInputRef}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              handleAddNewImage(file);
              e.target.value = '';
            }
          }}
          accept="image/*"
          className="hidden"
        />

        <button
          onClick={() => newImageInputRef.current?.click()}
          className="flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium bg-emerald-950/60 hover:bg-emerald-900/70 text-emerald-300 border border-emerald-700/60 transition-colors shrink-0"
          title="Open another image in a new tab without losing current image or edits"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add New Image</span>
        </button>
      </div>

      {/* Main Workspace: Left Sidebar + Center Canvas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Control Sidebar */}
        <div className="w-80 shrink-0 bg-slate-950 border-r border-slate-800 flex flex-col h-full z-10">
          {/* Navigation Tabs */}
          <div className="flex border-b border-slate-800 bg-slate-900/50 p-1 gap-1">
            <button
              onClick={() => setActiveTab('batch')}
              className={`flex-1 py-1.5 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors ${activeTab === 'batch'
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Batch Edit</span>
              {selectedIds.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-slate-950 text-[10px] flex items-center justify-center font-bold">
                  {selectedIds.length}
                </span>
              )}
            </button>

            <button
              onClick={() => setActiveTab('import')}
              className={`flex-1 py-1.5 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors ${activeTab === 'import'
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
            >
              <ListPlus className="w-3.5 h-3.5" />
              <span>Add Labels</span>
            </button>

            <button
              onClick={() => setActiveTab('list')}
              className={`flex-1 py-1.5 text-xs font-medium rounded flex items-center justify-center gap-1.5 transition-colors ${activeTab === 'list'
                  ? 'bg-sky-600 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Labels</span>
              <span className="text-[10px] text-slate-400">({labels.length})</span>
            </button>
          </div>

          {/* Sidebar Tab Content */}
          <div className="flex-1 overflow-y-auto p-3">
            {activeTab === 'batch' && (
              <BatchControls
                selectedIds={selectedIds}
                totalLabels={labels.length}
                selectedLabels={selectedLabels}
                onSelectAll={() => setSelectedIds(labels.map((l) => l.id))}
                onDeselectAll={() => setSelectedIds([])}
                onBatchUpdate={handleBatchUpdate}
                onBatchFontSizeDelta={handleBatchFontSizeDelta}
                onBatchAlign={handleBatchAlign}
                onBatchDelete={handleBatchDelete}
                onBatchDuplicate={handleBatchDuplicate}
                onTogglePointer={handleTogglePointer}
                onAddPointerLine={handleAddPointerLine}
                onAddBendToLines={handleAddBendToLines}
                onBatchUpdateLineStyle={handleBatchUpdateLineStyle}
              />
            )}

            {activeTab === 'import' && <TextImporter onAddLabels={handleAddLabels} />}

            {activeTab === 'list' && (
              <LabelList
                labels={labels}
                selectedIds={selectedIds}
                onToggleSelect={(id, isShift) => {
                  if (isShift) {
                    setSelectedIds((prev) =>
                      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
                    );
                  } else {
                    setSelectedIds([id]);
                  }
                }}
                onSelectAll={() => setSelectedIds(labels.map((l) => l.id))}
                onDeselectAll={() => setSelectedIds([])}
                onToggleVisible={handleToggleVisible}
                onDeleteSingle={handleDeleteSingle}
                onClearAll={handleClearAll}
              />
            )}
          </div>
        </div>

        {/* Center Canvas Area with Brush and Labels */}
        <div className="flex-1 relative overflow-hidden bg-slate-950">
          <CanvasArea
            imageUrl={imageUrl}
            imageWidth={imageWidth}
            imageHeight={imageHeight}
            labels={labels}
            selectedIds={selectedIds}
            zoom={zoom}
            onZoomChange={setZoom}
            onLabelsChange={updateLabelsWithHistory}
            onSelectLabels={setSelectedIds}
            onToggleSelectLabel={(id, isMulti) => {
              if (isMulti) {
                setSelectedIds((prev) =>
                  prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
                );
              } else {
                setSelectedIds([id]);
              }
            }}
            onImageDrop={handleUploadFile}
            onImageLoad={(w, h) => {
              setImageWidth(w);
              setImageHeight(h);
            }}
            activeTool={activeTool}
            brushSize={brushSize}
            brushColor={brushColor}
            brushOpacity={brushOpacity}
            strokes={strokes}
            onStrokesChange={updateStrokesWithHistory}
            shapeType={shapeType}
            shapeColor={shapeColor}
            shapeStrokeWidth={shapeStrokeWidth}
            shapes={shapes}
            selectedShapeIds={selectedShapeIds}
            onShapesChange={updateShapesWithHistory}
            onSelectShapes={setSelectedShapeIds}
            patches={patches}
            cutMasks={cutMasks}
            selectedPatchIds={selectedPatchIds}
            regionSelection={regionSelection}
            onPatchesChange={(next) => updatePatchesWithHistory(next, cutMasks)}
            onSelectPatches={setSelectedPatchIds}
            onRegionSelectionChange={setRegionSelection}
            onLiftRegion={handleLiftRegion}
          />
        </div>
      </div>

      {/* Sample Diagrams Modal */}
      <SampleImagesModal
        isOpen={isSamplesModalOpen}
        onClose={() => setIsSamplesModalOpen(false)}
        samples={sampleList}
        onSelectSample={handleSelectSample}
      />

      {/* Toast Notification Banner */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 border border-slate-700 shadow-xl text-xs font-medium animate-in fade-in slide-in-from-bottom-3 duration-200">
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span className="text-slate-100">{toast.message}</span>
        </div>
      )}
    </div>
  );
};
