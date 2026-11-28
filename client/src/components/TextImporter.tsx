import React, { useState } from 'react';
import { Plus, ListPlus, Sparkles, AlignLeft, Split } from 'lucide-react';

interface TextImporterProps {
  onAddLabels: (texts: string[], layout?: 'grid' | 'column' | 'center') => void;
}

const PRESET_LISTS = [
  {
    title: 'Computer Parts (Multiline Specs)',
    items: [
      'CPU Socket\nAM5 (1718-pin)',
      'DDR5 RAM\nDual Channel 6000MHz',
      'PCIe 5.0 x16\nGPU Graphics Slot',
      'M.2 NVMe SSD\nGen 4x4 with Heatsink',
      'VRM Power Phase\n14+2+1 Stages',
    ],
  },
  {
    title: 'Engine Parts (Multi-line Details)',
    items: [
      'Piston Crown\nAluminum Alloy',
      'Connecting Rod\nForged Steel',
      'Crankshaft\nMain Journal',
      'Spark Plug\nIridium Tip',
      'Intake Valve\nTitanium 36mm',
    ],
  },
];

export const TextImporter: React.FC<TextImporterProps> = ({ onAddLabels }) => {
  const [bulkText, setBulkText] = useState('');
  const [singleText, setSingleText] = useState('');
  const [placementMode, setPlacementMode] = useState<'grid' | 'column' | 'center'>('grid');
  const [bulkSplitMode, setBulkSplitMode] = useState<'lines' | 'blocks' | 'single'>('lines');

  const handleAddBulk = () => {
    if (!bulkText.trim()) return;

    let items: string[] = [];

    if (bulkSplitMode === 'lines') {
      // Split by individual lines
      items = bulkText
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    } else if (bulkSplitMode === 'blocks') {
      // Split by blank lines / paragraphs (allows multiline within each label)
      items = bulkText
        .split(/\r?\n\s*\r?\n/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
    } else {
      // Entire text is a single multiline label
      items = [bulkText.trim()];
    }

    if (items.length > 0) {
      onAddLabels(items, placementMode);
      setBulkText('');
    }
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleText.trim()) return;
    onAddLabels([singleText.trim()], 'center');
    setSingleText('');
  };

  const handleSingleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (singleText.trim()) {
        onAddLabels([singleText.trim()], 'center');
        setSingleText('');
      }
    }
  };

  const handleApplyPreset = (items: string[]) => {
    onAddLabels(items, placementMode);
  };

  return (
    <div className="space-y-4">
      {/* Single label quick add (with multiline support) */}
      <form onSubmit={handleAddSingle} className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
          <span className="flex items-center gap-1">
            <AlignLeft className="w-3.5 h-3.5 text-sky-400" />
            Add Single Label (Supports Multiline)
          </span>
          <span className="text-[10px] text-slate-500">Shift+Enter for newline</span>
        </div>

        <div className="flex gap-2">
          <textarea
            rows={2}
            value={singleText}
            onChange={(e) => setSingleText(e.target.value)}
            onKeyDown={handleSingleKeyDown}
            placeholder="Type label... (Shift+Enter for newline, Enter to add)"
            className="flex-1 bg-slate-900 border border-slate-700/80 rounded-md p-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500 resize-none font-sans"
          />
          <button
            type="submit"
            disabled={!singleText.trim()}
            className="px-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs font-medium text-slate-200 rounded-md border border-slate-700 flex flex-col items-center justify-center gap-0.5 transition-colors"
          >
            <Plus className="w-4 h-4 text-sky-400" />
            <span>Add</span>
          </button>
        </div>
      </form>

      {/* Bulk list textarea */}
      <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
        <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
          <span className="flex items-center gap-1">
            <ListPlus className="w-3.5 h-3.5 text-sky-400" />
            Bulk Import
          </span>

          {/* Mode Switcher */}
          <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded border border-slate-800 text-[10px]">
            <button
              type="button"
              onClick={() => setBulkSplitMode('lines')}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                bulkSplitMode === 'lines' ? 'bg-sky-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Each line becomes a separate label"
            >
              1 Per Line
            </button>
            <button
              type="button"
              onClick={() => setBulkSplitMode('blocks')}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                bulkSplitMode === 'blocks' ? 'bg-sky-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Double newline (blank line) separates multiline labels"
            >
              Multiline Blocks
            </button>
            <button
              type="button"
              onClick={() => setBulkSplitMode('single')}
              className={`px-1.5 py-0.5 rounded transition-colors ${
                bulkSplitMode === 'single' ? 'bg-sky-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Everything is imported as one multiline label"
            >
              As 1 Label
            </button>
          </div>
        </div>

        <textarea
          rows={5}
          value={bulkText}
          onChange={(e) => setBulkText(e.target.value)}
          placeholder={
            bulkSplitMode === 'blocks'
              ? `CPU Socket\nAM5 (1718-pin)\n\nDDR5 RAM\nDual Channel 6000MHz\n\nPCIe 5.0 x16\nGPU Graphics Slot`
              : bulkSplitMode === 'single'
              ? `Component: Capacitor\nVoltage: 16V\nCapacitance: 100uF\nTolerance: ±10%`
              : `Piston Head\nCrankshaft\nSpark Plug\nConnecting Rod`
          }
          className="w-full bg-slate-900 border border-slate-700/80 rounded-md p-2.5 text-xs font-mono text-slate-200 placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-sky-500 resize-none whitespace-pre"
        />

        {/* Layout option and Add button */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded border border-slate-800 text-[11px]">
            <button
              type="button"
              onClick={() => setPlacementMode('grid')}
              className={`px-2 py-0.5 rounded transition-colors ${
                placementMode === 'grid' ? 'bg-sky-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Arrange in grid"
            >
              Grid
            </button>
            <button
              type="button"
              onClick={() => setPlacementMode('column')}
              className={`px-2 py-0.5 rounded transition-colors ${
                placementMode === 'column' ? 'bg-sky-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Arrange in column"
            >
              Column
            </button>
            <button
              type="button"
              onClick={() => setPlacementMode('center')}
              className={`px-2 py-0.5 rounded transition-colors ${
                placementMode === 'center' ? 'bg-sky-600 text-white font-medium' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Center on canvas"
            >
              Center
            </button>
          </div>

          <button
            type="button"
            onClick={handleAddBulk}
            disabled={!bulkText.trim()}
            className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:hover:bg-sky-600 text-xs font-semibold text-white rounded-md flex items-center gap-1.5 transition-colors shadow-sm shadow-sky-600/20"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Labels</span>
          </button>
        </div>
      </div>

      {/* Preset Quick Packs */}
      <div className="pt-2 border-t border-slate-800/80">
        <p className="text-[11px] font-medium text-slate-400 mb-2 flex items-center gap-1">
          <Sparkles className="w-3 h-3 text-amber-400" />
          Multiline Preset Packs
        </p>
        <div className="grid grid-cols-1 gap-1.5">
          {PRESET_LISTS.map((preset) => (
            <button
              key={preset.title}
              onClick={() => handleApplyPreset(preset.items)}
              className="text-left px-2.5 py-1.5 bg-slate-900/80 hover:bg-slate-800 border border-slate-800 hover:border-slate-700 rounded text-xs transition-colors group flex items-center justify-between"
            >
              <div>
                <span className="font-medium text-slate-200 group-hover:text-sky-300 transition-colors">
                  {preset.title}
                </span>
                <span className="text-[10px] text-slate-500 block truncate max-w-[190px]">
                  {preset.items.map((i) => i.replace(/\n/g, ' / ')).join(', ')}
                </span>
              </div>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                +{preset.items.length}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
