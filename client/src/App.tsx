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
  getLabelPointerLines
} from './types';
import { mergeAndExportClientCanvas, downloadDataUrl } from './utils/canvasMerge';
import { uploadImageToServer, mergeOnServer, fetchServerSamples } from './utils/api';
import { ListPlus, Sliders, List, AlertCircle, CheckCircle2 } from 'lucide-react';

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

  // Zoom and pan
  const [zoom, setZoom] = useState<ZoomState>({ scale: 0.9, panX: 60, panY: 40 });

  // History stack for Undo / Redo
  const [history, setHistory] = useState<{ labels: LabelItem[]; strokes: DrawingStroke[] }[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const isUndoRedoActionRef = useRef(false);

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
    (newLabels: LabelItem[], newStrokes: DrawingStroke[]) => {
      if (isUndoRedoActionRef.current) {
        isUndoRedoActionRef.current = false;
        return;
      }
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, { labels: newLabels, strokes: newStrokes }];
      });
      setHistoryIndex((prev) => prev + 1);
    },
    [historyIndex]
  );

  // Update labels and push to history
  const updateLabelsWithHistory = useCallback(
    (newLabels: LabelItem[]) => {
      setLabels(newLabels);
      pushHistory(newLabels, strokes);
    },
    [pushHistory, strokes]
  );

  // Update strokes and push to history
  const updateStrokesWithHistory = useCallback(
    (newStrokes: DrawingStroke[]) => {
      setStrokes(newStrokes);
      pushHistory(labels, newStrokes);
    },
    [pushHistory, labels]
  );

  // Load initial sample from backend or fallback
  useEffect(() => {
    async function init() {
      const samples = await fetchServerSamples();
      if (samples.length > 0) {
        setSampleList(samples);
        const initialSample = samples[0];
        setImageName(initialSample.name);
        setImageUrl(initialSample.svgDataUrl);
        setImageWidth(initialSample.width);
        setImageHeight(initialSample.height);

        const viewportWidth = window.innerWidth - 360;
        const viewportHeight = window.innerHeight - 56;
        const scaleX = (viewportWidth * 0.85) / initialSample.width;
        const scaleY = (viewportHeight * 0.85) / initialSample.height;
        const fitScale = Math.min(scaleX, scaleY, 1.0);
        const panX = Math.max(Math.round((viewportWidth - initialSample.width * fitScale) / 2), 20);
        const panY = Math.max(Math.round((viewportHeight - initialSample.height * fitScale) / 2), 20);
        setZoom({ scale: fitScale, panX, panY });

        // Populate initial labels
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

        setLabels(initialLabels);
        setHistory([{ labels: initialLabels, strokes: [] }]);
        setHistoryIndex(0);
      }
    }
    init();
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
  };

  const handleRedo = () => {
    if (!canRedo) return;
    isUndoRedoActionRef.current = true;
    const targetState = history[historyIndex + 1];
    setHistoryIndex((prev) => prev + 1);
    setLabels(targetState.labels);
    setStrokes(targetState.strokes);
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

      // Delete / Backspace: Delete selected
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedIds.length > 0) {
          e.preventDefault();
          handleBatchDelete();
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
  }, [selectedIds, labels, strokes, canUndo, canRedo, historyIndex, history]);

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

  // Image upload
  const handleUploadFile = async (file: File) => {
    try {
      showToast('Uploading image...', 'success');
      const data = await uploadImageToServer(file);
      setImageName(data.originalName);
      setImageUrl(data.url);
      setImageWidth(data.width);
      setImageHeight(data.height);
      showToast(`Loaded ${data.originalName} (${data.width}×${data.height}px)`, 'success');
    } catch (err: any) {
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
    updateLabelsWithHistory(newLabels);
    setSelectedIds([]);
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
        'png'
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
        'png'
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
      />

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
