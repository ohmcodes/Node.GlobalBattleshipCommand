
import React from 'react';
import { CellStatus, ShipInstance } from '../types';
import { ALPHABET } from '../constants';
import Cell from './Cell';
import ShipHull from './ShipHull';
import { Shuffle } from 'lucide-react';

interface BoardProps {
  grid: CellStatus[][];
  onCellClick: (row: number, col: number) => void;
  interactive: boolean;
  ships?: ShipInstance[]; // Ships to render as overlays on the grid (Arrangement)
  fleetStatus?: ShipInstance[]; // Ships to render in the status footer (Health)
  
  // DnD Props
  onShipDrop?: (shipId: string, row: number, col: number) => void;
  previewPlacement?: {
    row: number;
    col: number;
    size: number;
    orientation: 'horizontal' | 'vertical';
    isValid: boolean;
  } | null;
  onCellDragOver?: (row: number, col: number) => void;
  onShipDragStart?: (ship: ShipInstance) => void;
  onShipDragEnd?: () => void;
  onShipClick?: (ship: ShipInstance, e: React.MouseEvent) => void; 
  onShipDoubleClick?: (ship: ShipInstance) => void;
  draggingShipId?: string | null;
  
  title: string;
  activeBorder?: 'green' | 'red'; // New prop for turn animation
  onRandomize?: () => void;
}

const Board: React.FC<BoardProps> = ({
  grid,
  onCellClick,
  interactive,
  ships,
  fleetStatus,
  onShipDrop,
  previewPlacement,
  onCellDragOver,
  onShipDragStart,
  onShipDragEnd,
  onShipClick,
  onShipDoubleClick,
  draggingShipId,
  title,
  activeBorder,
  onRandomize
}) => {

  const handleDragOver = (e: React.DragEvent, r: number, c: number) => {
    e.preventDefault();
    if (interactive && onCellDragOver) {
      onCellDragOver(r, c);
    }
  };

  const handleDrop = (e: React.DragEvent, r: number, c: number) => {
    e.preventDefault();
    const shipId = e.dataTransfer.getData("shipId");
    if (shipId && interactive && onShipDrop) {
      onShipDrop(shipId, r, c);
    }
  };

  const isPreviewCell = (r: number, c: number) => {
    if (!previewPlacement) return false;
    const { row, col, size, orientation } = previewPlacement;
    if (orientation === 'horizontal') {
      return r === row && c >= col && c < col + size;
    } else {
      return c === col && r >= row && r < row + size;
    }
  };

  // Determine border classes based on activeBorder prop
  // We use custom classes defined in style tag to avoid opacity blink
  let borderClasses = "border-radar-line shadow-[0_0_15px_rgba(59,130,246,0.1)]";
  if (activeBorder === 'green') {
    borderClasses = "animate-border-green border-emerald-500";
  } else if (activeBorder === 'red') {
    borderClasses = "animate-border-red border-red-500";
  }

  // Calculate if ships should be interactive (catch pointer events)
  const shipsInteractive = interactive && (!!onShipDragStart || !!onShipClick || !!onShipDoubleClick);

  return (
    <div className="flex flex-col items-center transition-all duration-300">
      <div className="flex items-center justify-center gap-3 mb-2">
          <h3 className={`font-mono text-lg uppercase tracking-widest glow-text ${activeBorder === 'green' ? 'text-emerald-400' : activeBorder === 'red' ? 'text-red-400' : 'text-radar-ship'}`}>
            {title}
          </h3>
          {onRandomize && (
            <button 
              onClick={(e) => {
                  e.stopPropagation();
                  onRandomize();
              }}
              className="p-1.5 rounded bg-slate-800 border border-slate-700 text-slate-400 hover:text-emerald-400 hover:border-emerald-500/50 hover:shadow-[0_0_10px_rgba(16,185,129,0.2)] transition-all group"
              title="Randomize Fleet"
            >
              <Shuffle size={14} className="group-hover:rotate-180 transition-transform duration-500" />
            </button>
          )}
      </div>
      <div className={`relative p-1 bg-radar-bg border transition-colors duration-500 ${borderClasses}`}>
        
        {/* Column Markers */}
        <div className="grid grid-cols-10 mb-1 ml-6">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="text-center text-xs text-slate-500 font-mono">
              {i + 1}
            </div>
          ))}
        </div>

        <div className="flex">
          {/* Row Markers */}
          <div className="grid grid-rows-10 mr-2 w-4">
            {ALPHABET.map((char) => (
              <div key={char} className="flex items-center justify-center text-xs text-slate-500 font-mono">
                {char}
              </div>
            ))}
          </div>

          {/* Grid Container */}
          <div className="relative w-[300px] h-[300px] sm:w-[350px] sm:h-[350px] lg:w-[400px] lg:h-[400px]">
            
            {/* Grid Cells */}
            <div className="absolute inset-0 grid grid-cols-10 grid-rows-10 gap-px bg-radar-grid z-0">
              {grid.map((row, rIndex) =>
                row.map((cellStatus, cIndex) => (
                  <Cell
                    key={`${rIndex}-${cIndex}`}
                    row={rIndex}
                    col={cIndex}
                    status={cellStatus}
                    onClick={() => interactive && onCellClick(rIndex, cIndex)}
                    disabled={!interactive}
                    onDragOver={(e) => handleDragOver(e, rIndex, cIndex)}
                    onDrop={(e) => handleDrop(e, rIndex, cIndex)}
                    isValidPreview={isPreviewCell(rIndex, cIndex) ? previewPlacement?.isValid : undefined}
                  />
                ))
              )}
            </div>

            {/* Ship Overlays (Arrangement on Board) */}
            {ships && (
              <div className="absolute inset-0 pointer-events-none z-10">
                {ships.map((ship) => (
                  <div
                    key={ship.id}
                    className={`absolute transition-all duration-200 ${
                       shipsInteractive ? 'cursor-grab active:cursor-grabbing pointer-events-auto' : ''
                    } ${draggingShipId === ship.id ? 'opacity-0' : ''}`}
                    style={{
                      top: `${ship.startRow * 10}%`,
                      left: `${ship.startCol * 10}%`,
                      width: ship.orientation === 'horizontal' ? `${ship.size * 10}%` : '10%',
                      height: ship.orientation === 'vertical' ? `${ship.size * 10}%` : '10%',
                      zIndex: 30
                    }}
                    draggable={interactive && !!onShipDragStart}
                    onDragStart={(e) => {
                      if (interactive) {
                          e.dataTransfer.setData("shipId", ship.id);
                          if (onShipDragStart) onShipDragStart(ship);
                      } else {
                          e.preventDefault();
                      }
                    }}
                    onDragEnd={() => {
                      if (onShipDragEnd) onShipDragEnd();
                    }}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (interactive && onShipClick) onShipClick(ship, e);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      if (interactive && onShipDoubleClick) onShipDoubleClick(ship);
                    }}
                    title={interactive && !!onShipDragStart ? "Drag to Move. Click to Rotate. Double Click to Remove." : undefined}
                  >
                    {/* Visual Hull */}
                    <ShipHull
                      type={ship.id}
                      size={ship.size}
                      orientation={ship.orientation}
                      sunk={ship.sunk}
                      className="w-full h-full pointer-events-none" 
                    />
                    
                    {/* Highlight Overlay */}
                    {interactive && !!onShipDragStart && (
                      <div className="absolute inset-0 rounded hover:bg-white/10 transition-colors pointer-events-none border border-transparent hover:border-white/30" />
                    )}
                  </div>
                ))}
              </div>
            )}

          </div>
        </div>

        {/* Scan line effect */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden opacity-10 z-20">
           <div className="w-full h-1 bg-green-400 absolute animate-[scan_3s_linear_infinite] shadow-[0_0_10px_#4ade80]" />
        </div>
      </div>

      {/* Fleet Status Footer (Health Indicators) */}
      {fleetStatus && fleetStatus.length > 0 && (
        <div className="mt-4 w-full px-2 max-w-[350px] lg:max-w-[400px]">
            <div className="text-[10px] uppercase text-slate-500 font-bold mb-2 tracking-widest border-b border-slate-700 pb-1">
              Confirmed Hostiles
            </div>
            <div className="flex justify-between items-end gap-2">
                {fleetStatus.map(ship => (
                    <div 
                        key={ship.id} 
                        className={`flex flex-col items-center transition-opacity duration-500 ${ship.sunk ? 'opacity-50 grayscale' : 'opacity-100'}`}
                        title={`${ship.name} (${ship.size}) - ${ship.sunk ? 'SUNK' : 'ACTIVE'}`}
                    >
                        <div style={{ width: `${ship.size * 6}px`, height: '14px' }} className="mb-1 relative">
                            <ShipHull 
                                type={ship.id}
                                size={ship.size}
                                orientation="horizontal"
                                sunk={ship.sunk}
                                className="w-full h-full"
                            />
                            {/* Size indicator overlay */}
                            <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.8)] pointer-events-none">
                                {ship.size}u
                            </span>
                        </div>
                        <div className={`h-1 w-full rounded-full transition-colors ${ship.sunk ? 'bg-red-900' : 'bg-emerald-500/50'}`} />
                    </div>
                ))}
            </div>
        </div>
      )}
      
      <style>{`
        @keyframes scan {
          0% { top: 0%; opacity: 0; }
          10% { opacity: 1; }
          90% { opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
        .glow-text {
          text-shadow: 0 0 5px rgba(16, 185, 129, 0.5);
        }
        
        .animate-border-green {
          animation: border-pulse-green 2s infinite;
        }
        @keyframes border-pulse-green {
          0%, 100% { border-color: #10b981; box-shadow: 0 0 20px rgba(16, 185, 129, 0.4); }
          50% { border-color: rgba(16, 185, 129, 0.3); box-shadow: 0 0 5px rgba(16, 185, 129, 0.1); }
        }

        .animate-border-red {
          animation: border-pulse-red 2s infinite;
        }
        @keyframes border-pulse-red {
          0%, 100% { border-color: #ef4444; box-shadow: 0 0 20px rgba(239, 68, 68, 0.4); }
          50% { border-color: rgba(239, 68, 68, 0.3); box-shadow: 0 0 5px rgba(239, 68, 68, 0.1); }
        }
      `}</style>
    </div>
  );
};

export default Board;
