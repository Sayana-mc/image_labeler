import React, { useRef } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  RotateCcw,
  Undo2,
  Redo2,
  Download,
  Upload,
  Sparkles,
  Server,
  Layers,
  MousePointer,
  Paintbrush,
  Eraser,
  Trash2,
  Shapes,
  Minus,
  ArrowUpRight,
  Square,
  RectangleHorizontal,
  Circle,
  BoxSelect,
  Scissors,
  Copy,
  ClipboardPaste,
  RotateCw,
  FlipHorizontal2,
  FlipVertical2
} from 'lucide-react';
import { ZoomState, ActiveTool, ShapeType } from '../types';

interface HeaderProps {
  imageName: string;
  imageWidth: number;
  imageHeight: number;
  totalLabels: number;
  selectedCount: number;
  zoom: ZoomState;
  onZoomChange: (newZoom: ZoomState) => void;
  onFitToScreen: () => void;
  onResetZoom: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onUploadImage: (file: File) => void;
  onOpenSamples: () => void;
  onClientExport: () => void;
  onServerExport: () => void;
  isExporting: boolean;

  // Painting Brush Props
  activeTool: ActiveTool;
  onToolChange: (tool: ActiveTool) => void;
  brushSize: number;
  onBrushSizeChange: (size: number) => void;
  brushColor: string;
  onBrushColorChange: (color: string) => void;
  brushOpacity: number;
  onBrushOpacityChange: (opacity: number) => void;
  drawingStrokesCount: number;
  onClearDrawings: () => void;

  // Shapes Props
  shapeType: ShapeType;
  onShapeTypeChange: (type: ShapeType) => void;
  shapeColor: string;
  onShapeColorChange: (color: string) => void;
  shapeStrokeWidth: number;
  onShapeStrokeWidthChange: (width: number) => void;
  selectedShapeCount: number;
  onDeleteSelectedShapes: () => void;

  // Selection & Transform Props
  hasRegionSelection: boolean;
  selectedPatchCount: number;
  hasClipboardPatch: boolean;
  onCutRegion: () => void;
  onCopyRegion: () => void;
  onPasteRegion: () => void;
  onRotatePatch: (deg: 90 | 180 | 270) => void;
  onFlipPatchH: () => void;
  onFlipPatchV: () => void;
  onDeleteSelectedPatches: () => void;
}

const BRUSH_COLORS = [
  '#ef4444', // Red
  '#f59e0b', // Amber/Yellow
  '#10b981', // Emerald
  '#06b6d4', // Cyan
  '#3b82f6', // Blue
  '#8b5cf6', // Violet
  '#ec4899', // Pink
  '#ffffff', // White
  '#000000', // Black
];

export const Header: React.FC<HeaderProps> = ({
  imageName,
  imageWidth,
  imageHeight,
  totalLabels,
  selectedCount,
  zoom,
  onZoomChange,
  onFitToScreen,
  onResetZoom,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onUploadImage,
  onOpenSamples,
  onClientExport,
  onServerExport,
  isExporting,
  activeTool,
  onToolChange,
  brushSize,
  onBrushSizeChange,
  brushColor,
  onBrushColorChange,
  brushOpacity,
  onBrushOpacityChange,
  drawingStrokesCount,
  onClearDrawings,
  shapeType,
  onShapeTypeChange,
  shapeColor,
  onShapeColorChange,
  shapeStrokeWidth,
  onShapeStrokeWidthChange,
  selectedShapeCount,
  onDeleteSelectedShapes,
  hasRegionSelection,
  selectedPatchCount,
  hasClipboardPatch,
  onCutRegion,
  onCopyRegion,
  onPasteRegion,
  onRotatePatch,
  onFlipPatchH,
  onFlipPatchV,
  onDeleteSelectedPatches,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleZoomIn = () => {
    onZoomChange({ ...zoom, scale: Math.min(zoom.scale * 1.25, 5) });
  };

  const handleZoomOut = () => {
    onZoomChange({ ...zoom, scale: Math.max(zoom.scale / 1.25, 0.2) });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadImage(file);
      e.target.value = '';
    }
  };

  return (
    <header className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between select-none gap-2">
      {/* Brand & File Info */}
      <div className="flex items-center space-x-3 shrink-0">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-sky-500 text-white font-bold shadow-md shadow-sky-500/20">
          <Layers className="w-5 h-5" />
        </div>
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="font-semibold text-slate-100 text-sm tracking-wide">Image Parts Labeller</h1>
            <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-sky-950 text-sky-400 border border-sky-800/60">
              TS + React + Node
            </span>
          </div>
          {imageWidth > 0 ? (
            <p className="text-xs text-slate-400 truncate max-w-xs flex items-center gap-1.5">
              <span className="truncate">{imageName}</span>
              <span className="text-slate-600">•</span>
              <span>{imageWidth}×{imageHeight}px</span>
            </p>
          ) : (
            <p className="text-xs text-slate-500">No image loaded</p>
          )}
        </div>
      </div>

      {/* Primary Tool Switcher: Select vs Brush vs Eraser */}
      <div className="flex items-center bg-slate-950/80 p-1 rounded-lg border border-slate-800 gap-1 shrink-0">
        <button
          onClick={() => onToolChange('select')}
          className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTool === 'select'
              ? 'bg-sky-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Select & Move Labels (V)"
        >
          <MousePointer className="w-3.5 h-3.5" />
          <span>Select</span>
        </button>

        <button
          onClick={() => onToolChange('brush')}
          className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTool === 'brush'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Paint Brush (B)"
        >
          <Paintbrush className="w-3.5 h-3.5" />
          <span>Paint Brush</span>
        </button>

        <button
          onClick={() => onToolChange('eraser')}
          className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTool === 'eraser'
              ? 'bg-rose-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Eraser (E)"
        >
          <Eraser className="w-3.5 h-3.5" />
          <span>Eraser</span>
        </button>

        <button
          onClick={() => onToolChange('shape')}
          className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTool === 'shape'
              ? 'bg-emerald-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Shapes Tool (S)"
        >
          <Shapes className="w-3.5 h-3.5" />
          <span>Shapes</span>
        </button>

        <button
          onClick={() => onToolChange('region')}
          className={`px-2.5 py-1 rounded text-xs font-medium flex items-center gap-1.5 transition-colors ${
            activeTool === 'region'
              ? 'bg-violet-600 text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
          title="Select & Transform Image Region (R)"
        >
          <BoxSelect className="w-3.5 h-3.5" />
          <span>Crop / Transform</span>
        </button>
      </div>

      {/* Brush Settings Sub-bar (Visible when Brush or Eraser is active) */}
      {(activeTool === 'brush' || activeTool === 'eraser') && (
        <div className="flex items-center bg-slate-950/80 px-2.5 py-1 rounded-lg border border-amber-900/40 gap-2 shrink-0 animate-in fade-in duration-150">
          {/* Size Steppers & Slider */}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-slate-400 font-medium">Size:</span>
            <input
              type="range"
              min="2"
              max="60"
              step="1"
              value={brushSize}
              onChange={(e) => onBrushSizeChange(Number(e.target.value))}
              className="w-20 h-1.5 accent-amber-500 bg-slate-800 rounded cursor-pointer"
            />
            <span className="text-[11px] font-mono text-amber-400 w-7 text-right">{brushSize}px</span>

            {/* Quick Size Presets */}
            <div className="flex items-center gap-0.5 ml-1">
              {[4, 10, 20, 36].map((s) => (
                <button
                  key={s}
                  onClick={() => onBrushSizeChange(s)}
                  className={`px-1 py-0.5 rounded text-[10px] font-mono transition-colors ${
                    brushSize === s
                      ? 'bg-amber-500 text-slate-950 font-bold'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>

          {/* Color Palette (for Brush) */}
          {activeTool === 'brush' && (
            <>
              <div className="w-px h-4 bg-slate-800 mx-1" />
              <div className="flex items-center gap-1">
                {BRUSH_COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => onBrushColorChange(c)}
                    className={`w-4 h-4 rounded-full border transition-transform hover:scale-125 ${
                      brushColor === c ? 'ring-2 ring-white scale-110' : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={brushColor}
                  onChange={(e) => onBrushColorChange(e.target.value)}
                  className="w-5 h-5 rounded-full cursor-pointer bg-transparent border-0"
                  title="Custom brush color"
                />
              </div>

              {/* Opacity */}
              <div className="w-px h-4 bg-slate-800 mx-1" />
              <div className="flex items-center gap-1">
                <button
                  onClick={() => onBrushOpacityChange(brushOpacity === 1 ? 0.4 : 1)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    brushOpacity < 1
                      ? 'bg-amber-950 text-amber-400 border border-amber-800'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                  title="Toggle semi-transparent highlighter vs solid paint"
                >
                  {brushOpacity < 1 ? 'Highlighter (40%)' : 'Solid (100%)'}
                </button>
              </div>
            </>
          )}

          {drawingStrokesCount > 0 && (
            <button
              onClick={onClearDrawings}
              className="p-1 hover:bg-rose-950/60 text-slate-400 hover:text-rose-400 rounded transition-colors ml-1"
              title="Clear All Brush Strokes"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Shape Settings Sub-bar (Visible when Shapes tool is active or shapes are selected) */}
      {(activeTool === 'shape' || (activeTool === 'select' && selectedShapeCount > 0)) && (
        <div className="flex items-center bg-slate-950/80 px-2.5 py-1 rounded-lg border border-emerald-900/40 gap-2 shrink-0 animate-in fade-in duration-150">
          {activeTool === 'shape' && (
            <>
              <div className="flex items-center gap-0.5">
                {[
                  { id: 'line' as ShapeType, label: 'Line (Hold Shift to snap H/V)', icon: <Minus className="w-3.5 h-3.5 -rotate-45" /> },
                  { id: 'arrow' as ShapeType, label: 'Arrow (Hold Shift to snap H/V)', icon: <ArrowUpRight className="w-3.5 h-3.5" /> },
                  { id: 'rectangle' as ShapeType, label: 'Rectangle', icon: <RectangleHorizontal className="w-3.5 h-3.5" /> },
                  { id: 'square' as ShapeType, label: 'Square', icon: <Square className="w-3.5 h-3.5" /> },
                  { id: 'circle' as ShapeType, label: 'Circle', icon: <Circle className="w-3.5 h-3.5" /> },
                  {
                    id: 'ellipse' as ShapeType,
                    label: 'Ellipse',
                    icon: (
                      <svg className="w-3.5 h-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <ellipse cx="8" cy="8" rx="6.5" ry="4" />
                      </svg>
                    ),
                  },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => onShapeTypeChange(item.id)}
                    title={item.label}
                    className={`p-1 rounded transition-colors ${
                      shapeType === item.id
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {item.icon}
                  </button>
                ))}
              </div>
              <div className="w-px h-4 bg-slate-800 mx-0.5" />
            </>
          )}

          {/* Line Thickness */}
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-slate-400 font-medium">Width:</span>
            <input
              type="range"
              min="1"
              max="20"
              step="1"
              value={shapeStrokeWidth}
              onChange={(e) => onShapeStrokeWidthChange(Number(e.target.value))}
              className="w-16 h-1.5 accent-emerald-500 bg-slate-800 rounded cursor-pointer"
            />
            <span className="text-[11px] font-mono text-emerald-400 w-7 text-right">{shapeStrokeWidth}px</span>
            <div className="flex items-center gap-0.5 ml-0.5">
              {[1, 2, 4, 6].map((w) => (
                <button
                  key={w}
                  onClick={() => onShapeStrokeWidthChange(w)}
                  className={`px-1 py-0.5 rounded text-[10px] font-mono transition-colors ${
                    shapeStrokeWidth === w
                      ? 'bg-emerald-500 text-slate-950 font-bold'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          <div className="w-px h-4 bg-slate-800 mx-0.5" />

          {/* Shape Color */}
          <div className="flex items-center gap-1">
            {BRUSH_COLORS.map((c) => (
              <button
                key={c}
                onClick={() => onShapeColorChange(c)}
                className={`w-4 h-4 rounded-full border transition-transform hover:scale-125 ${
                  shapeColor === c ? 'ring-2 ring-white scale-110' : 'border-slate-700'
                }`}
                style={{ backgroundColor: c }}
                title={`Color ${c}`}
              />
            ))}
            <input
              type="color"
              value={shapeColor}
              onChange={(e) => onShapeColorChange(e.target.value)}
              className="w-5 h-5 rounded-full cursor-pointer bg-transparent border-0"
              title="Custom shape color"
            />
          </div>

          {selectedShapeCount > 0 && (
            <>
              <div className="w-px h-4 bg-slate-800 mx-0.5" />
              <button
                onClick={onDeleteSelectedShapes}
                className="p-1 hover:bg-rose-950/60 text-rose-400 hover:text-rose-300 rounded transition-colors"
                title="Delete Selected Shape(s) (Del)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Selection & Transform Sub-bar (Visible when Crop/Transform tool is active or a patch is selected) */}
      {(activeTool === 'region' || (activeTool === 'select' && selectedPatchCount > 0)) && (
        <div className="flex items-center bg-slate-950/80 px-2.5 py-1 rounded-lg border border-violet-900/50 gap-1.5 shrink-0 animate-in fade-in duration-150">
          <button
            onClick={onCutRegion}
            disabled={!hasRegionSelection && selectedPatchCount === 0}
            className="px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 transition-colors"
            title="Cut selected region/patch (Ctrl+X)"
          >
            <Scissors className="w-3 h-3 text-violet-400" />
            <span>Cut</span>
          </button>

          <button
            onClick={onCopyRegion}
            disabled={!hasRegionSelection && selectedPatchCount === 0}
            className="px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 transition-colors"
            title="Copy selected region/patch (Ctrl+C)"
          >
            <Copy className="w-3 h-3 text-sky-400" />
            <span>Copy</span>
          </button>

          <button
            onClick={onPasteRegion}
            disabled={!hasClipboardPatch}
            className="px-2 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 transition-colors"
            title="Paste copied region (Ctrl+V)"
          >
            <ClipboardPaste className="w-3 h-3 text-emerald-400" />
            <span>Paste</span>
          </button>

          <div className="w-px h-4 bg-slate-800 mx-0.5" />

          {([90, 180, 270] as const).map((deg) => (
            <button
              key={deg}
              onClick={() => onRotatePatch(deg)}
              disabled={!hasRegionSelection && selectedPatchCount === 0}
              className="px-1.5 py-0.5 rounded text-[10px] font-mono flex items-center gap-0.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 transition-colors"
              title={`Rotate ${deg}°`}
            >
              <RotateCw className="w-3 h-3 text-violet-400" />
              <span>{deg}°</span>
            </button>
          ))}

          <div className="w-px h-4 bg-slate-800 mx-0.5" />

          <button
            onClick={onFlipPatchH}
            disabled={!hasRegionSelection && selectedPatchCount === 0}
            className="px-1.5 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 transition-colors"
            title="Flip Horizontally (Left/Right)"
          >
            <FlipHorizontal2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Flip H</span>
          </button>

          <button
            onClick={onFlipPatchV}
            disabled={!hasRegionSelection && selectedPatchCount === 0}
            className="px-1.5 py-0.5 rounded text-[11px] font-medium flex items-center gap-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-35 text-slate-200 transition-colors"
            title="Flip Vertically (Upside Down)"
          >
            <FlipVertical2 className="w-3.5 h-3.5 text-amber-400" />
            <span>Flip V</span>
          </button>

          {selectedPatchCount > 0 && (
            <>
              <div className="w-px h-4 bg-slate-800 mx-0.5" />
              <button
                onClick={onDeleteSelectedPatches}
                className="p-1 hover:bg-rose-950/60 text-rose-400 hover:text-rose-300 rounded transition-colors"
                title="Delete Selected Cutout (Del)"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      )}

      {/* Middle Controls: Zoom & History */}
      <div className="flex items-center space-x-1.5 bg-slate-950/70 p-1 rounded-lg border border-slate-800/80 shrink-0">
        <button
          onClick={onUndo}
          disabled={!canUndo}
          className="p-1.5 rounded hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent text-slate-300 transition-colors"
          title="Undo (Ctrl/Cmd+Z)"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          onClick={onRedo}
          disabled={!canRedo}
          className="p-1.5 rounded hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent text-slate-300 transition-colors"
          title="Redo (Ctrl/Cmd+Y)"
        >
          <Redo2 className="w-4 h-4" />
        </button>

        <div className="w-px h-4 bg-slate-800 mx-1" />

        <button
          onClick={handleZoomOut}
          className="p-1.5 rounded hover:bg-slate-800 text-slate-300 transition-colors"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        <span className="text-xs font-mono text-slate-400 w-12 text-center">
          {Math.round(zoom.scale * 100)}%
        </span>

        <button
          onClick={handleZoomIn}
          className="p-1.5 rounded hover:bg-slate-800 text-slate-300 transition-colors"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <button
          onClick={onResetZoom}
          className="p-1.5 rounded hover:bg-slate-800 text-slate-300 transition-colors"
          title="Reset to 100%"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={onFitToScreen}
          className="p-1.5 rounded hover:bg-slate-800 text-slate-300 transition-colors"
          title="Fit Image to View"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Right Actions: Samples, Upload, Export */}
      <div className="flex items-center space-x-2 shrink-0">
        <button
          onClick={onOpenSamples}
          className="px-2.5 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center space-x-1.5 transition-colors border border-slate-700"
        >
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Samples</span>
        </button>

        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept="image/*"
          className="hidden"
        />

        <button
          onClick={() => fileInputRef.current?.click()}
          className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 flex items-center space-x-1.5 transition-colors border border-slate-700"
        >
          <Upload className="w-3.5 h-3.5 text-sky-400" />
          <span>Upload Image</span>
        </button>

        <div className="relative group">
          <button
            onClick={onClientExport}
            disabled={isExporting}
            className="px-3.5 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:hover:bg-sky-600 text-xs font-semibold text-white flex items-center space-x-1.5 shadow-sm shadow-sky-600/30 transition-all"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Exporting...' : 'Merge & Download'}</span>
          </button>
        </div>

        {/* Server merge alternative button */}
        <button
          onClick={onServerExport}
          disabled={isExporting}
          title="Composite on Node.js backend"
          className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-xs flex items-center transition-colors"
        >
          <Server className="w-4 h-4 text-emerald-400" />
        </button>
      </div>
    </header>
  );
};
