import React from 'react';
import { CellStatus } from '../types';
import { Target, X, Circle, Flame } from 'lucide-react';

interface CellProps {
  row: number;
  col: number;
  status: CellStatus;
  onClick: () => void;
  disabled?: boolean;
  isValidPreview?: boolean;
  isDragTarget?: boolean;
  isDragSource?: boolean;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

const Cell: React.FC<CellProps> = ({ 
  row, col, status, onClick, disabled, 
  isValidPreview, isDragTarget, isDragSource,
  onDragOver, onDrop
}) => {
  
  let content = null;
  let bgClass = "bg-radar-grid/30";
  let borderClass = "border-radar-line/50";

  // Base state logic
  if (status === CellStatus.Hit) {
    content = <Flame className="text-orange-500 w-5 h-5 animate-pulse" />;
    bgClass = "bg-radar-hit/20";
    borderClass = "border-radar-hit/50";
  } else if (status === CellStatus.Sunk) {
    content = <X className="text-radar-hit w-6 h-6" />;
    bgClass = "bg-red-900/40";
    borderClass = "border-red-500";
  } else if (status === CellStatus.Miss) {
    content = <Circle className="text-radar-miss w-3 h-3" />;
    bgClass = "bg-radar-miss/10";
  }

  // Drag interaction styles
  if (isValidPreview) {
    bgClass = "bg-emerald-500/40";
  } else if (isValidPreview === false) {
    bgClass = "bg-red-500/40";
  }

  return (
    <div
      onClick={!disabled ? onClick : undefined}
      onDragOver={!disabled ? onDragOver : undefined}
      onDrop={!disabled ? onDrop : undefined}
      className={`
        relative
        w-full h-full aspect-square border ${borderClass} ${bgClass}
        flex items-center justify-center transition-all duration-200
        ${!disabled && status === CellStatus.Empty ? 'cursor-crosshair' : ''}
        ${isDragSource ? 'opacity-50' : ''}
      `}
    >
      {content}
    </div>
  );
};

export default React.memo(Cell);