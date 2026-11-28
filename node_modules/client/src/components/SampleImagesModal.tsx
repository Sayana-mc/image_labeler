import React from 'react';
import { X, Sparkles, Image as ImageIcon } from 'lucide-react';
import { SampleImageInfo } from '../types';

interface SampleImagesModalProps {
  isOpen: boolean;
  onClose: () => void;
  samples: SampleImageInfo[];
  onSelectSample: (sample: SampleImageInfo) => void;
}

export const SampleImagesModal: React.FC<SampleImagesModalProps> = ({
  isOpen,
  onClose,
  samples,
  onSelectSample,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded-xl max-w-xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-semibold text-slate-100">Load Sample Diagram</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          <p className="text-xs text-slate-400">
            Select a sample image to instantly test the parts labeller with pre-loaded technical diagrams and label lists:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {samples.map((sample) => (
              <div
                key={sample.id}
                onClick={() => {
                  onSelectSample(sample);
                  onClose();
                }}
                className="group p-3 bg-slate-950/60 hover:bg-slate-800/80 border border-slate-800 hover:border-sky-500/60 rounded-lg cursor-pointer transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="w-full h-28 rounded bg-slate-900 overflow-hidden mb-2.5 border border-slate-800 flex items-center justify-center relative">
                    <img
                      src={sample.svgDataUrl}
                      alt={sample.name}
                      className="w-full h-full object-contain p-1 group-hover:scale-105 transition-transform"
                    />
                  </div>
                  <h3 className="text-xs font-semibold text-slate-200 group-hover:text-sky-300 transition-colors">
                    {sample.name}
                  </h3>
                  <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">
                    {sample.description}
                  </p>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500">
                  <span>{sample.width}×{sample.height}px</span>
                  <span className="font-mono text-sky-400 font-medium">
                    {sample.defaultLabels.length} labels
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="px-5 py-3 bg-slate-950/50 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 transition-colors"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
