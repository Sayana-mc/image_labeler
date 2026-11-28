import React, { useState } from 'react';
import { Search, Eye, EyeOff, Trash2, ArrowUpRight, CheckSquare, Square } from 'lucide-react';
import { LabelItem } from '../types';

interface LabelListProps {
  labels: LabelItem[];
  selectedIds: string[];
  onToggleSelect: (id: string, isShift: boolean) => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onToggleVisible: (id: string) => void;
  onDeleteSingle: (id: string) => void;
  onClearAll: () => void;
}

export const LabelList: React.FC<LabelListProps> = ({
  labels,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onDeselectAll,
  onToggleVisible,
  onDeleteSingle,
  onClearAll,
}) => {
  const [search, setSearch] = useState('');

  const filteredLabels = labels.filter((l) =>
    l.text.toLowerCase().includes(search.toLowerCase())
  );

  const selectedSet = new Set(selectedIds);

  return (
    <div className="flex flex-col h-full space-y-2">
      {/* Search & Bulk selection bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search labels..."
            className="w-full pl-8 pr-2 py-1 bg-slate-900 border border-slate-700/80 rounded text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>

        {labels.length > 0 && (
          <button
            onClick={onClearAll}
            className="p-1 hover:bg-rose-950/50 text-slate-500 hover:text-rose-400 rounded transition-colors"
            title="Clear all labels"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Item count & selection actions */}
      <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
        <span>
          {filteredLabels.length} {filteredLabels.length === 1 ? 'label' : 'labels'}
        </span>
        {labels.length > 0 && (
          <div className="flex items-center gap-2">
            <button
              onClick={onSelectAll}
              className="text-sky-400 hover:text-sky-300 font-medium"
            >
              All
            </button>
            <span>/</span>
            <button
              onClick={onDeselectAll}
              className="text-slate-400 hover:text-slate-200 font-medium"
            >
              None
            </button>
          </div>
        )}
      </div>

      {/* List items */}
      <div className="flex-1 overflow-y-auto space-y-1 pr-1">
        {filteredLabels.length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            {labels.length === 0 ? 'No labels added yet.' : 'No matching labels found.'}
          </div>
        ) : (
          filteredLabels.map((label) => {
            const isSelected = selectedSet.has(label.id);
            return (
              <div
                key={label.id}
                onClick={(e) => onToggleSelect(label.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                className={`flex items-center justify-between px-2.5 py-1.5 rounded text-xs cursor-pointer transition-colors group select-none border ${
                  isSelected
                    ? 'bg-sky-950/70 border-sky-600/80 text-sky-200'
                    : 'bg-slate-900/60 hover:bg-slate-800/80 border-slate-800/80 text-slate-300'
                }`}
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="text-slate-500">
                    {isSelected ? (
                      <CheckSquare className="w-3.5 h-3.5 text-sky-400" />
                    ) : (
                      <Square className="w-3.5 h-3.5 text-slate-600" />
                    )}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: label.textColor }}
                  />
                  <span className="truncate font-medium" title={label.text}>
                    {label.text.replace(/\r?\n/g, ' ↵ ')}
                  </span>
                  {label.hasPointer && (
                    <span title="Has pointer line">
                      <ArrowUpRight className="w-3 h-3 text-sky-400 shrink-0" />
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleVisible(label.id);
                    }}
                    className="p-1 hover:text-slate-100 text-slate-400"
                    title={label.visible ? 'Hide label' : 'Show label'}
                  >
                    {label.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-600" />}
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSingle(label.id);
                    }}
                    className="p-1 hover:text-rose-400 text-slate-500"
                    title="Delete label"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
