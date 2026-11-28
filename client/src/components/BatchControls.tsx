import React from 'react';
import {
  Trash2,
  Copy,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  CheckSquare,
  Square,
  Type,
  Palette,
  Sliders,
  ArrowUpRight,
  RotateCw,
  AlignJustify,
  CornerDownRight,
  Plus,
  CircleDot,
  Minus
} from 'lucide-react';
import { BatchAlignType, LabelItem, PointerLine, getLabelPointerLines } from '../types';

interface BatchControlsProps {
  selectedIds: string[];
  totalLabels: number;
  selectedLabels: LabelItem[];
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onBatchUpdate: (updates: Partial<LabelItem>) => void;
  onBatchFontSizeDelta: (delta: number) => void;
  onBatchAlign: (type: BatchAlignType) => void;
  onBatchDelete: () => void;
  onBatchDuplicate: () => void;
  onTogglePointer: () => void;
  onAddPointerLine?: () => void;
  onAddBendToLines?: () => void;
  onBatchUpdateLineStyle?: (style: Partial<PointerLine>) => void;
}

const COLOR_PRESETS = [
  { name: 'White', color: '#ffffff' },
  { name: 'Sky', color: '#38bdf8' },
  { name: 'Emerald', color: '#34d399' },
  { name: 'Amber', color: '#fbbf24' },
  { name: 'Rose', color: '#fb7185' },
  { name: 'Purple', color: '#c084fc' },
  { name: 'Slate', color: '#0f172a' },
];

const BG_PRESETS = [
  { name: 'Transparent', bg: 'transparent', border: 'transparent' },
  { name: 'Dark Slate', bg: 'rgba(15, 23, 42, 0.9)', border: 'rgba(51, 65, 85, 0.8)' },
  { name: 'Pure Black', bg: 'rgba(0, 0, 0, 0.85)', border: 'rgba(255, 255, 255, 0.2)' },
  { name: 'Sky Badge', bg: 'rgba(2, 132, 199, 0.9)', border: '#38bdf8' },
  { name: 'Emerald Badge', bg: 'rgba(5, 150, 105, 0.9)', border: '#34d399' },
  { name: 'Amber Badge', bg: 'rgba(217, 119, 6, 0.9)', border: '#fbbf24' },
  { name: 'White Crisp', bg: 'rgba(248, 250, 252, 0.95)', border: '#cbd5e1' },
];

export const BatchControls: React.FC<BatchControlsProps> = ({
  selectedIds,
  totalLabels,
  selectedLabels,
  onSelectAll,
  onDeselectAll,
  onBatchUpdate,
  onBatchFontSizeDelta,
  onBatchAlign,
  onBatchDelete,
  onBatchDuplicate,
  onTogglePointer,
  onAddPointerLine,
  onAddBendToLines,
  onBatchUpdateLineStyle,
}) => {
  const count = selectedIds.length;
  const isAllSelected = count > 0 && count === totalLabels;

  // Average font size of selected
  const avgFontSize = count > 0
    ? Math.round(selectedLabels.reduce((acc, l) => acc + l.fontSize, 0) / count)
    : 16;

  // Average rotation of selected
  const avgRotation = count > 0
    ? Math.round(selectedLabels.reduce((acc, l) => acc + (l.rotation || 0), 0) / count)
    : 0;

  // Average line height of selected
  const avgLineHeight = count > 0
    ? Math.round((selectedLabels.reduce((acc, l) => acc + (l.lineHeight || 1.35), 0) / count) * 100) / 100
    : 1.35;

  const anyHasPointer = selectedLabels.some(
    (l) => l.hasPointer || (l.pointerLines && l.pointerLines.length > 0)
  );

  return (
    <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 space-y-3.5 shadow-sm">
      {/* Selection Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-sky-500/20 text-sky-400 text-xs font-semibold">
            {count}
          </span>
          <span className="text-xs font-semibold text-slate-200">
            {count === 1 ? '1 Label Selected' : `${count} Labels Selected`}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {count < totalLabels ? (
            <button
              onClick={onSelectAll}
              className="text-[11px] text-sky-400 hover:text-sky-300 font-medium px-2 py-0.5 rounded hover:bg-slate-800 transition-colors flex items-center gap-1"
              title="Select All (Ctrl+A)"
            >
              <CheckSquare className="w-3 h-3" />
              <span>Select All</span>
            </button>
          ) : (
            <button
              onClick={onDeselectAll}
              className="text-[11px] text-slate-400 hover:text-slate-300 font-medium px-2 py-0.5 rounded hover:bg-slate-800 transition-colors flex items-center gap-1"
              title="Deselect All (Esc)"
            >
              <Square className="w-3 h-3" />
              <span>Deselect</span>
            </button>
          )}
        </div>
      </div>

      {count > 0 ? (
        <>
          {/* Batch Resize (Font Size) */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-1.5 font-medium">
                <Type className="w-3.5 h-3.5 text-sky-400" />
                Font Size
              </span>
              <span className="font-mono text-[11px] text-sky-400">{avgFontSize}px</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onBatchFontSizeDelta(-2)}
                className="w-7 h-7 flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 text-xs font-bold transition-colors"
                title="Decrease font size (-2px)"
              >
                -
              </button>
              <input
                type="range"
                min="10"
                max="48"
                step="1"
                value={avgFontSize}
                onChange={(e) => onBatchUpdate({ fontSize: Number(e.target.value) })}
                className="flex-1 accent-sky-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
              <button
                onClick={() => onBatchFontSizeDelta(2)}
                className="w-7 h-7 flex items-center justify-center bg-slate-800 hover:bg-slate-700 text-slate-200 rounded border border-slate-700 text-xs font-bold transition-colors"
                title="Increase font size (+2px)"
              >
                +
              </button>
            </div>

            {/* Quick Size Presets */}
            <div className="flex items-center gap-1 pt-0.5">
              {[12, 16, 20, 26, 32].map((size) => (
                <button
                  key={size}
                  onClick={() => onBatchUpdate({ fontSize: size })}
                  className={`flex-1 py-1 text-[10px] font-mono rounded border transition-colors ${
                    avgFontSize === size
                      ? 'bg-sky-600 text-white border-sky-500 font-bold'
                      : 'bg-slate-800/60 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          {/* Text Rotation Controls */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-1.5 font-medium">
                <RotateCw className="w-3.5 h-3.5 text-sky-400" />
                Rotation Angle
              </span>
              <span className="font-mono text-[11px] text-sky-400">{avgRotation}°</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onBatchUpdate({ rotation: (avgRotation - 15 + 360) % 360 })}
                className="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 text-[10px] font-mono transition-colors"
                title="-15 degrees"
              >
                -15°
              </button>
              <input
                type="range"
                min="0"
                max="360"
                step="5"
                value={avgRotation}
                onChange={(e) => onBatchUpdate({ rotation: Number(e.target.value) })}
                className="flex-1 accent-sky-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
              <button
                onClick={() => onBatchUpdate({ rotation: (avgRotation + 15) % 360 })}
                className="px-1.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded border border-slate-700 text-[10px] font-mono transition-colors"
                title="+15 degrees"
              >
                +15°
              </button>
            </div>

            {/* Quick Angle Presets */}
            <div className="grid grid-cols-4 gap-1 pt-0.5">
              {[
                { label: '0° Horiz', deg: 0 },
                { label: '90° Vert', deg: 90 },
                { label: '180°', deg: 180 },
                { label: '270° Vert', deg: 270 },
              ].map((p) => (
                <button
                  key={p.deg}
                  onClick={() => onBatchUpdate({ rotation: p.deg })}
                  className={`py-1 text-[10px] rounded border transition-colors ${
                    avgRotation === p.deg
                      ? 'bg-sky-600 text-white border-sky-500 font-semibold'
                      : 'bg-slate-800/60 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Line Height Option */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span className="flex items-center gap-1.5 font-medium">
                <AlignJustify className="w-3.5 h-3.5 text-sky-400" />
                Line Height
              </span>
              <span className="font-mono text-[11px] text-sky-400">{avgLineHeight}x</span>
            </div>

            <input
              type="range"
              min="1.0"
              max="2.5"
              step="0.05"
              value={avgLineHeight}
              onChange={(e) => onBatchUpdate({ lineHeight: Number(e.target.value) })}
              className="w-full accent-sky-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
            />

            <div className="flex items-center gap-1 pt-0.5">
              {[
                { label: '1.0x', val: 1.0 },
                { label: '1.2x', val: 1.2 },
                { label: '1.35x', val: 1.35 },
                { label: '1.6x', val: 1.6 },
                { label: '2.0x', val: 2.0 },
              ].map((item) => (
                <button
                  key={item.val}
                  onClick={() => onBatchUpdate({ lineHeight: item.val })}
                  className={`flex-1 py-1 text-[10px] font-mono rounded border transition-colors ${
                    Math.abs(avgLineHeight - item.val) < 0.05
                      ? 'bg-sky-600 text-white border-sky-500 font-semibold'
                      : 'bg-slate-800/60 text-slate-400 border-slate-800 hover:bg-slate-800 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Pointer Lines & Multiline Lines Section */}
          <div className="space-y-2 pt-2 border-t border-slate-800/80">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
                <ArrowUpRight className="w-3.5 h-3.5 text-sky-400" />
                Component Pointer Lines
              </span>

              <button
                onClick={onTogglePointer}
                className={`px-2 py-0.5 rounded text-[11px] font-medium border transition-colors ${
                  anyHasPointer
                    ? 'bg-sky-950 text-sky-400 border-sky-800'
                    : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
                }`}
              >
                {anyHasPointer ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            {anyHasPointer && (
              <div className="bg-slate-950/60 p-2 rounded-lg border border-slate-800 space-y-2">
                {/* Actions: Add another line & Add Bend */}
                <div className="flex items-center gap-1.5">
                  {onAddPointerLine && (
                    <button
                      onClick={onAddPointerLine}
                      className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] font-medium border border-slate-700 flex items-center justify-center gap-1 transition-colors"
                      title="Add an extra line to point to another component"
                    >
                      <Plus className="w-3 h-3 text-sky-400" />
                      <span>+ Add Line</span>
                    </button>
                  )}

                  {onAddBendToLines && (
                    <button
                      onClick={onAddBendToLines}
                      className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-[10px] font-medium border border-slate-700 flex items-center justify-center gap-1 transition-colors"
                      title="Add bend waypoint (multiline line)"
                    >
                      <CornerDownRight className="w-3 h-3 text-amber-400" />
                      <span>+ Add Bend</span>
                    </button>
                  )}
                </div>

                {/* Line Routing Type */}
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 block">Line Routing:</span>
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'straight', label: 'Straight' },
                      { id: 'elbow', label: 'Elbow 90°' },
                      { id: 'polyline', label: 'Multi-Segment' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        onClick={() =>
                          onBatchUpdateLineStyle &&
                          onBatchUpdateLineStyle({ lineType: t.id as any })
                        }
                        className="flex-1 py-1 bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white rounded text-[10px] border border-slate-700/80 transition-colors"
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Arrowhead / Cap Style */}
                <div className="space-y-1">
                  <span className="text-[10px] text-slate-400 block">Pointer Head:</span>
                  <div className="flex items-center gap-1">
                    {[
                      { id: 'arrow', label: 'Arrowhead ➔' },
                      { id: 'dot', label: 'Pin Dot ●' },
                      { id: 'none', label: 'Plain —' },
                    ].map((cap) => (
                      <button
                        key={cap.id}
                        onClick={() =>
                          onBatchUpdateLineStyle &&
                          onBatchUpdateLineStyle({ arrowType: cap.id as any })
                        }
                        className="flex-1 py-1 bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white rounded text-[10px] border border-slate-700/80 transition-colors"
                      >
                        {cap.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Line Pattern & Width */}
                <div className="flex items-center justify-between gap-1 pt-0.5">
                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">Pattern:</span>
                    {[
                      { id: 'solid', label: 'Solid' },
                      { id: 'dashed', label: 'Dashed' },
                      { id: 'dotted', label: 'Dotted' },
                    ].map((st) => (
                      <button
                        key={st.id}
                        onClick={() =>
                          onBatchUpdateLineStyle &&
                          onBatchUpdateLineStyle({ style: st.id as any })
                        }
                        className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] border border-slate-700 hover:bg-slate-700"
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1">
                    <span className="text-[10px] text-slate-400">Width:</span>
                    {[1, 2, 3, 4].map((w) => (
                      <button
                        key={w}
                        onClick={() =>
                          onBatchUpdateLineStyle &&
                          onBatchUpdateLineStyle({ width: w })
                        }
                        className="px-1.5 py-0.5 bg-slate-800 text-slate-300 rounded text-[10px] font-mono border border-slate-700 hover:bg-slate-700"
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Text Color Presets */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 text-sky-400" />
              Text Color
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              {COLOR_PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => onBatchUpdate({ textColor: p.color })}
                  className="w-6 h-6 rounded-full border border-slate-600 hover:scale-110 transition-transform shadow-sm"
                  style={{ backgroundColor: p.color }}
                  title={p.name}
                />
              ))}
              <input
                type="color"
                onChange={(e) => onBatchUpdate({ textColor: e.target.value })}
                className="w-6 h-6 rounded-full cursor-pointer bg-transparent border-0"
                title="Custom color"
              />
            </div>
          </div>

          {/* Background Badge Style */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-sky-400" />
              Badge Theme
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {BG_PRESETS.map((bg) => (
                <button
                  key={bg.name}
                  onClick={() =>
                    onBatchUpdate({
                      backgroundColor: bg.bg,
                      borderColor: bg.border,
                      borderWidth: bg.border === 'transparent' ? 0 : 1,
                      textColor:
                        bg.name === 'Transparent' || bg.name === 'White Crisp'
                          ? '#0f172a'
                          : '#ffffff',
                    })
                  }
                  className="px-2 py-1 bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80 rounded text-[11px] text-slate-200 flex items-center gap-1.5 transition-colors"
                >
                  <span
                    className="w-3 h-3 rounded-full border border-slate-600"
                    style={{ backgroundColor: bg.bg }}
                  />
                  <span className="truncate">{bg.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Corner Radius */}
          <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">Corners:</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => onBatchUpdate({ borderRadius: 2 })}
                className="px-2 py-0.5 bg-slate-800 text-[10px] text-slate-300 rounded border border-slate-700 hover:bg-slate-700"
              >
                Square
              </button>
              <button
                onClick={() => onBatchUpdate({ borderRadius: 6 })}
                className="px-2 py-0.5 bg-slate-800 text-[10px] text-slate-300 rounded border border-slate-700 hover:bg-slate-700"
              >
                Round
              </button>
              <button
                onClick={() => onBatchUpdate({ borderRadius: 999 })}
                className="px-2 py-0.5 bg-slate-800 text-[10px] text-slate-300 rounded border border-slate-700 hover:bg-slate-700"
              >
                Pill
              </button>
            </div>
          </div>

          {/* Batch Alignment (if >= 2 items) */}
          {count >= 2 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
              <span className="text-xs font-medium text-slate-300">Batch Alignment</span>
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded border border-slate-800">
                <button
                  onClick={() => onBatchAlign('left')}
                  className="flex-1 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 transition-colors flex justify-center"
                  title="Align Left"
                >
                  <AlignLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onBatchAlign('center-x')}
                  className="flex-1 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 transition-colors flex justify-center"
                  title="Align Horizontal Center"
                >
                  <AlignCenter className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onBatchAlign('right')}
                  className="flex-1 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 transition-colors flex justify-center"
                  title="Align Right"
                >
                  <AlignRight className="w-3.5 h-3.5" />
                </button>

                <div className="w-px h-3.5 bg-slate-800 mx-0.5" />

                <button
                  onClick={() => onBatchAlign('top')}
                  className="flex-1 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 transition-colors flex justify-center"
                  title="Align Top"
                >
                  <AlignStartVertical className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onBatchAlign('center-y')}
                  className="flex-1 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 transition-colors flex justify-center"
                  title="Align Vertical Center"
                >
                  <AlignCenterVertical className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => onBatchAlign('bottom')}
                  className="flex-1 p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-slate-200 transition-colors flex justify-center"
                  title="Align Bottom"
                >
                  <AlignEndVertical className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Action Buttons: Duplicate & Delete */}
          <div className="pt-2 border-t border-slate-800/80 flex items-center gap-2">
            <button
              onClick={onBatchDuplicate}
              className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 rounded border border-slate-700 flex items-center justify-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-sky-400" />
              <span>Duplicate ({count})</span>
            </button>

            <button
              onClick={onBatchDelete}
              className="flex-1 py-1.5 bg-rose-950/60 hover:bg-rose-900/80 text-rose-300 text-xs font-medium rounded border border-rose-800/60 flex items-center justify-center gap-1.5 transition-colors"
              title="Delete selected (Delete or Backspace)"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete ({count})</span>
            </button>
          </div>
        </>
      ) : (
        <div className="py-4 text-center text-xs text-slate-500">
          <p>Click labels or drag a box across the canvas to multi-select items.</p>
        </div>
      )}
    </div>
  );
};
