import React, { useState, useRef, useEffect } from 'react';
import { LabelItem, PointerLine, getLabelPointerLines } from '../types';
import { RotateCw, Plus, X } from 'lucide-react';
import { getResolvedLinePoints, calculateArrowhead } from '../utils/lineUtils';

interface LabelItemViewProps {
  label: LabelItem;
  isSelected: boolean;
  scale: number;
  onMouseDown: (e: React.MouseEvent, labelId: string) => void;
  onPointerPinMouseDown: (e: React.MouseEvent, labelId: string, lineId: string) => void;
  onWaypointMouseDown?: (e: React.MouseEvent, labelId: string, lineId: string, index: number) => void;
  onAddWaypoint?: (labelId: string, lineId: string, atIndex: number, point: { x: number; y: number }) => void;
  onDeleteWaypoint?: (labelId: string, lineId: string, index: number) => void;
  onRotateMouseDown?: (e: React.MouseEvent, labelId: string) => void;
  onResizeMouseDown?: (
    e: React.MouseEvent,
    labelId: string,
    corner: 'se' | 'sw' | 'ne' | 'nw'
  ) => void;
  onTextChange: (id: string, newText: string) => void;
}

export const LabelItemView: React.FC<LabelItemViewProps> = ({
  label,
  isSelected,
  scale,
  onMouseDown,
  onPointerPinMouseDown,
  onWaypointMouseDown,
  onAddWaypoint,
  onDeleteWaypoint,
  onRotateMouseDown,
  onResizeMouseDown,
  onTextChange,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(label.text);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isEditing) {
      textareaRef.current?.focus();
      textareaRef.current?.select();
    }
  }, [isEditing]);

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditing(true);
    setEditText(label.text);
  };

  const handleBlur = () => {
    setIsEditing(false);
    if (editText.trim() && editText !== label.text) {
      onTextChange(label.id, editText.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
      e.preventDefault();
      handleBlur();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      setEditText(label.text);
    }
  };

  if (!label.visible) return null;

  const lines = label.text.split('\n');
  const rotation = label.rotation || 0;
  const lineHeightMultiplier = label.lineHeight || 1.35;
  const isTransparent = !label.backgroundColor || label.backgroundColor === 'transparent';

  const pointerLines = getLabelPointerLines(label);

  return (
    <>
      {/* Pointer Lines & Multi-segment Polylines */}
      {pointerLines.length > 0 && (
        <svg
          className="absolute inset-0 pointer-events-none overflow-visible"
          style={{ zIndex: label.zIndex - 1 }}
        >
          {pointerLines.map((line) => {
            const points = getResolvedLinePoints(label, line);
            const pointsString = points.map((p) => `${p.x},${p.y}`).join(' ');
            const strokeColor = line.color || label.textColor || '#38bdf8';
            const strokeWidth = line.width || 2;
            const strokeDash =
              line.style === 'dashed'
                ? '5,3'
                : line.style === 'dotted'
                  ? '2,3'
                  : undefined;

            // Arrowhead at target point
            const lastPoint = points[points.length - 1];
            const prevPoint = points[points.length - 2] || points[0];
            const arrowPoly =
              line.arrowType === 'arrow'
                ? calculateArrowhead(prevPoint, lastPoint, 10 + strokeWidth * 1.5)
                : null;

            return (
              <g key={line.id}>
                {/* Multi-segment Polyline */}
                <polyline
                  points={pointsString}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeWidth}
                  strokeDasharray={strokeDash}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Arrowhead polygon if requested */}
                {arrowPoly && (
                  <polygon
                    points={arrowPoly.map((p) => `${p.x},${p.y}`).join(' ')}
                    fill={strokeColor}
                  />
                )}
              </g>
            );
          })}
        </svg>
      )}

      {/* Interactive Line Handles (Target pins, Waypoint bends, Add bend buttons) */}
      {pointerLines.map((line) => {
        const strokeColor = line.color || label.textColor || '#38bdf8';
        const points = getResolvedLinePoints(label, line);
        const waypoints = line.waypoints || [];

        return (
          <React.Fragment key={`handles-${line.id}`}>
            {/* Target Pin Handle */}
            <div
              onMouseDown={(e) => onPointerPinMouseDown(e, label.id, line.id)}
              className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full cursor-crosshair flex items-center justify-center transition-transform hover:scale-125 z-40 group"
              style={{
                left: `${line.target.x}px`,
                top: `${line.target.y}px`,
                backgroundColor: strokeColor,
                boxShadow: '0 0 6px rgba(0,0,0,0.8)',
              }}
              title="Drag pin onto target component"
            >
              <div className="w-1.5 h-1.5 rounded-full bg-slate-950" />
            </div>

            {/* Intermediate Waypoint Bend Handles (when selected) */}
            {isSelected &&
              waypoints.map((wp, wpIndex) => (
                <div
                  key={`wp-${line.id}-${wpIndex}`}
                  onMouseDown={(e) =>
                    onWaypointMouseDown &&
                    onWaypointMouseDown(e, label.id, line.id, wpIndex)
                  }
                  className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] bg-sky-400 hover:bg-sky-300 border-2 border-slate-950 rounded cursor-move flex items-center justify-center z-40 transition-transform hover:scale-125 group shadow-md"
                  style={{
                    left: `${wp.x}px`,
                    top: `${wp.y}px`,
                  }}
                  title="Drag bend waypoint (Click 'x' to remove)"
                >
                  {onDeleteWaypoint && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteWaypoint(label.id, line.id, wpIndex);
                      }}
                      className="absolute -top-3.5 -right-3.5 w-3.5 h-3.5 bg-rose-600 hover:bg-rose-500 rounded-full text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      title="Remove bend"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              ))}

            {/* Midpoint '+' buttons to insert a bend (when selected) */}
            {isSelected &&
              onAddWaypoint &&
              points.slice(0, points.length - 1).map((pA, segIdx) => {
                const pB = points[segIdx + 1];
                const midX = (pA.x + pB.x) / 2;
                const midY = (pA.y + pB.y) / 2;

                return (
                  <button
                    key={`add-wp-${line.id}-${segIdx}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddWaypoint(label.id, line.id, segIdx, {
                        x: Math.round(midX),
                        y: Math.round(midY),
                      });
                    }}
                    className="absolute w-3.5 h-3.5 -ml-[7px] -mt-[7px] bg-slate-900/90 hover:bg-sky-600 text-slate-300 hover:text-white border border-slate-600 rounded-full flex items-center justify-center text-[8px] z-30 transition-transform hover:scale-125 shadow"
                    style={{ left: `${midX}px`, top: `${midY}px` }}
                    title="Click to add bend point (multiline line)"
                  >
                    <Plus className="w-2.5 h-2.5" />
                  </button>
                );
              })}
          </React.Fragment>
        );
      })}

      {/* Main Draggable Label Container */}
      <div
        ref={containerRef}
        id={`label-elem-${label.id}`}
        onMouseDown={(e) => onMouseDown(e, label.id)}
        onDoubleClick={handleDoubleClick}
        className={`absolute cursor-move select-none transition-shadow ${isSelected
              ? 'ring-2 ring-sky-500 ring-offset-2 ring-offset-sky-500/20 shadow-lg shadow-sky-500/30'
              : isTransparent
                  ? 'hover:ring-1 hover:ring-sky-500/70 hover:bg-sky-500/10 rounded'
                  : 'hover:ring-1 hover:ring-slate-400 shadow-md'
        }`}
        style={{
          left: `${label.x}px`,
          top: `${label.y}px`,
          transform: `rotate(${rotation}deg)`,
          transformOrigin: 'center center',
          zIndex: isSelected ? 50 : label.zIndex,
          borderRadius: `${label.borderRadius}px`,
          backgroundColor: isTransparent
            ? isSelected
              ? 'rgba(56, 189, 248, 0.16)'
              : 'transparent'
            : label.backgroundColor,
          borderColor: isTransparent ? 'transparent' : label.borderColor,
          borderWidth: isTransparent ? 0 : `${label.borderWidth}px`,
          borderStyle: !isTransparent && label.borderWidth > 0 ? 'solid' : 'none',
          padding: `${label.padding}px`,
          boxShadow: isTransparent ? 'none' : '0 2px 8px rgba(0,0,0,0.5)',
        }}
      >
        {/* Interactive Rotation Stem and Handle when selected */}
        {isSelected && onRotateMouseDown && (
          <div
            onMouseDown={(e) => {
              e.stopPropagation();
              onRotateMouseDown(e, label.id);
            }}
            className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-grab active:cursor-grabbing group z-50"
            title={`Rotate (${rotation}°)`}
          >
            <div className="w-5 h-5 rounded-full bg-sky-500 hover:bg-sky-400 text-white flex items-center justify-center shadow-md shadow-sky-500/40 border border-white/80 transition-transform group-hover:scale-110">
              <RotateCw className="w-3 h-3" />
            </div>
            <div className="w-0.5 h-2 bg-sky-400/80" />
          </div>
        )}

        {isEditing ? (
          <textarea
            ref={textareaRef}
            rows={lines.length || 1}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            className="bg-slate-950/90 text-white font-semibold rounded px-1 outline-none border border-sky-400 resize-none font-sans block"
            style={{
              fontSize: `${label.fontSize}px`,
              fontFamily: label.fontFamily,
              color: label.textColor,
              lineHeight: lineHeightMultiplier,
            }}
          />
        ) : (
          <div
            className="font-semibold block whitespace-pre"
            style={{
              fontSize: `${label.fontSize}px`,
              fontFamily: label.fontFamily,
              color: label.textColor,
              lineHeight: lineHeightMultiplier,
            }}
          >
            {label.text}
          </div>
        )}

        {/* Corner Resize Handles */}
        {isSelected && !isEditing && onResizeMouseDown && (
          <>
            {(
              [
                { corner: 'nw', pos: '-top-1.5 -left-1.5', cursor: 'cursor-nwse-resize' },
                { corner: 'ne', pos: '-top-1.5 -right-1.5', cursor: 'cursor-nesw-resize' },
                { corner: 'sw', pos: '-bottom-1.5 -left-1.5', cursor: 'cursor-nesw-resize' },
                { corner: 'se', pos: '-bottom-1.5 -right-1.5', cursor: 'cursor-nwse-resize' },
              ] as const
            ).map(({ corner, pos, cursor }) => (
              <div
                key={corner}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  onResizeMouseDown(e, label.id, corner);
                }}
                className={`absolute ${pos} w-3 h-3 rounded-full bg-sky-500 hover:bg-sky-400 border border-white shadow-sm hover:scale-125 transition-transform z-50 ${cursor}`}
                title="Drag to resize"
              />
            ))}
          </>
        )}
      </div>
    </>
  );
};
