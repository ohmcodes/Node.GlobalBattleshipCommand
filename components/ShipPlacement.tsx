
import React, { useState, useEffect } from 'react';
import { PlayerState, ShipConfig, CellStatus, ShipInstance } from '../types';
import { SHIPS } from '../constants';
import { isValidPlacement, placeShip, generateRandomBoard, createEmptyGrid } from '../services/gameUtils';
import { soundService } from '../services/soundService';
import Board from './Board';
import ShipHull from './ShipHull';
import { RotateCw, Shuffle, ArrowRight, Save, Download, Trash2, CheckCircle, ChevronUp, ChevronDown, ArrowLeft } from 'lucide-react';

interface ShipPlacementProps {
  player: PlayerState;
  onPlacementComplete: (updatedPlayer: PlayerState) => void;
  onGoBack: () => void;
}

const ShipPlacement: React.FC<ShipPlacementProps> = ({ player, onPlacementComplete, onGoBack }) => {
  const [placedShips, setPlacedShips] = useState<ShipInstance[]>([]);
  const [draggingShip, setDraggingShip] = useState<ShipConfig | null>(null);
  const [draggingShipId, setDraggingShipId] = useState<string | null>(null);
  const [orientation, setOrientation] = useState<'horizontal' | 'vertical'>('horizontal');
  const [preview, setPreview] = useState<{ row: number; col: number; isValid: boolean } | null>(null);
  const [autoSaveStatus, setAutoSaveStatus] = useState<string>('');
  const [isDryDockOpen, setIsDryDockOpen] = useState(false); // Default to closed as ships are auto-placed
  
  // Local Storage Key (Unique to P1 to avoid spoilers in PvP)
  const STORAGE_KEY = `battleship_layout_${player.id}`;

  // Auto-Load on Mount OR Randomize
  useEffect(() => {
    let loadedShips: ShipInstance[] | null = null;
    
    if (player.id === 'p1') {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Validate basic structure
            const isValid = parsed.every(s => s.id && typeof s.startRow === 'number');
            if (isValid) {
              loadedShips = parsed;
              setAutoSaveStatus('Layout Loaded');
              setTimeout(() => setAutoSaveStatus(''), 2000);
            }
          }
        } catch (e) {
          console.error("Failed to load saved layout", e);
        }
      }
    }

    if (loadedShips) {
        setPlacedShips(loadedShips);
        // If loaded ships are partial (unlikely but possible), dock state remains default (closed) unless we check count
        if (loadedShips.length < SHIPS.length) setIsDryDockOpen(true);
    } else {
        // Auto-place random fleet if no save or P2
        const { ships } = generateRandomBoard();
        setPlacedShips(ships);
        // Dry dock stays closed as fleet is full
    }
  }, [player.id]);

  // Auto-Save on Change
  useEffect(() => {
    if (player.id === 'p1' && placedShips.length > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(placedShips));
    }
  }, [placedShips, player.id]);
  
  // Derive grid from placedShips excluding the one currently being dragged
  const grid = createEmptyGrid();
  placedShips.forEach(ship => {
    if (ship.id !== draggingShipId) {
        if (ship.orientation === 'horizontal') {
            for (let i = 0; i < ship.size; i++) grid[ship.startRow][ship.startCol + i] = CellStatus.Ship;
        } else {
            for (let i = 0; i < ship.size; i++) grid[ship.startRow + i][ship.startCol] = CellStatus.Ship;
        }
    }
  });

  const unplacedShips = SHIPS.filter(s => !placedShips.find(ps => ps.id === s.id));
  const isAllPlaced = unplacedShips.length === 0;

  const handleDragStart = (ship: ShipConfig) => {
    setDraggingShip(ship);
    if ('orientation' in ship) {
      setOrientation((ship as ShipInstance).orientation);
    }
    setTimeout(() => {
        setDraggingShipId(ship.id);
    }, 0);
  };

  const handleDragEnd = () => {
    setDraggingShip(null);
    setDraggingShipId(null);
    setPreview(null);
  };

  const getGridExcludingShip = (shipId: string) => {
    const otherShips = placedShips.filter(s => s.id !== shipId);
    const tempGrid = createEmptyGrid();
    otherShips.forEach(ship => {
        if (ship.orientation === 'horizontal') {
            for (let i = 0; i < ship.size; i++) tempGrid[ship.startRow][ship.startCol + i] = CellStatus.Ship;
        } else {
            for (let i = 0; i < ship.size; i++) tempGrid[ship.startRow + i][ship.startCol] = CellStatus.Ship;
        }
    });
    return tempGrid;
  };

  const handleGridDragOver = (row: number, col: number) => {
    if (!draggingShip) return;
    
    // Check placement against other ships
    const tempGrid = getGridExcludingShip(draggingShip.id);
    const isValid = isValidPlacement(tempGrid, row, col, draggingShip.size, orientation);
    setPreview({ row, col, isValid });
  };

  const handleDrop = (shipId: string, row: number, col: number) => {
    const shipConfig = SHIPS.find(s => s.id === shipId);
    if (!shipConfig) return;

    const tempGrid = getGridExcludingShip(shipId);

    if (isValidPlacement(tempGrid, row, col, shipConfig.size, orientation)) {
      const otherShips = placedShips.filter(s => s.id !== shipId);
      const newShip: ShipInstance = {
        ...shipConfig,
        startRow: row,
        startCol: col,
        orientation: orientation,
        hits: 0,
        sunk: false
      };
      setPlacedShips([...otherShips, newShip]);
      soundService.playPlacement();
    }
    handleDragEnd();
  };

  const handleAutoPlaceShip = (ship: ShipConfig) => {
    // Try to find a valid spot automatically
    // 1. Try horizontal
    for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
            if (isValidPlacement(grid, r, c, ship.size, 'horizontal')) {
                const newShip: ShipInstance = {
                    ...ship,
                    startRow: r,
                    startCol: c,
                    orientation: 'horizontal',
                    hits: 0,
                    sunk: false
                };
                setPlacedShips([...placedShips, newShip]);
                soundService.playPlacement();
                return;
            }
        }
    }
    // 2. Try vertical
    for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
            if (isValidPlacement(grid, r, c, ship.size, 'vertical')) {
                const newShip: ShipInstance = {
                    ...ship,
                    startRow: r,
                    startCol: c,
                    orientation: 'vertical',
                    hits: 0,
                    sunk: false
                };
                setPlacedShips([...placedShips, newShip]);
                soundService.playPlacement();
                return;
            }
        }
    }
    soundService.playSplash(); // Error sound
  };

  const handleShipClick = (clickedShip: ShipInstance) => {
    // Rotate Logic with center pivot
    const newOrientation: 'horizontal' | 'vertical' = clickedShip.orientation === 'horizontal' ? 'vertical' : 'horizontal';
    
    // Pivot logic:
    const pivotOffset = Math.floor((clickedShip.size - 1) / 2);
    let newRow = clickedShip.startRow;
    let newCol = clickedShip.startCol;

    if (clickedShip.orientation === 'horizontal') {
      newRow = clickedShip.startRow - pivotOffset;
      newCol = clickedShip.startCol + pivotOffset;
    } else {
      newRow = clickedShip.startRow + pivotOffset;
      newCol = clickedShip.startCol - pivotOffset;
    }
    
    // Clamp to board to attempt staying valid
    if (newRow < 0) newRow = 0;
    if (newCol < 0) newCol = 0;
    if (newOrientation === 'vertical' && newRow + clickedShip.size > 10) newRow = 10 - clickedShip.size;
    if (newOrientation === 'horizontal' && newCol + clickedShip.size > 10) newCol = 10 - clickedShip.size;

    const tempGrid = getGridExcludingShip(clickedShip.id);
    
    // First try the pivoted position
    if (isValidPlacement(tempGrid, newRow, newCol, clickedShip.size, newOrientation)) {
      const updatedShip: ShipInstance = { 
        ...clickedShip, 
        orientation: newOrientation,
        startRow: newRow,
        startCol: newCol
      };
      setPlacedShips(prev => prev.map(s => s.id === clickedShip.id ? updatedShip : s));
      soundService.playRotate();
    } else {
      // If pivot fails, try rotating in place (top-left anchor)
      if (isValidPlacement(tempGrid, clickedShip.startRow, clickedShip.startCol, clickedShip.size, newOrientation)) {
         const updatedShip: ShipInstance = { ...clickedShip, orientation: newOrientation };
         setPlacedShips(prev => prev.map(s => s.id === clickedShip.id ? updatedShip : s));
         soundService.playRotate();
      }
    }
  };

  const handleShipDoubleClick = (clickedShip: ShipInstance) => {
    setPlacedShips(prev => prev.filter(s => s.id !== clickedShip.id));
    soundService.playDelete();
    setIsDryDockOpen(true); // Open dock so user can see where the ship went
  };

  const handleRandomize = () => {
    const { ships } = generateRandomBoard();
    setPlacedShips(ships);
    soundService.playClick();
    setIsDryDockOpen(false); // Close dock as all ships are placed
  };

  const handleReset = () => {
    setPlacedShips([]);
    soundService.playClick();
    setIsDryDockOpen(true); // Open dock to show all ships
  };

  const handleConfirm = () => {
    soundService.playClick();
    onPlacementComplete({
      ...player,
      grid,
      ships: placedShips,
    });
  };

  return (
    <div className="flex flex-col items-center w-full max-w-6xl mx-auto p-4 space-y-6 relative">
      <button
        onClick={() => {
            soundService.playClick();
            onGoBack();
        }}
        className="absolute top-0 left-4 xl:left-0 z-50 flex items-center gap-2 text-slate-500 hover:text-white transition-colors bg-slate-900/50 p-2 rounded-lg border border-slate-800 hover:border-slate-600 backdrop-blur-sm"
        title="Return to Menu"
      >
        <ArrowLeft size={16} /> <span className="hidden sm:inline font-bold text-xs uppercase tracking-wider">Abort</span>
      </button>

      <div className="text-center mb-4 relative w-full pt-6">
        <h2 className="text-3xl font-bold text-emerald-400 uppercase tracking-widest mb-1">
          Fleet Deployment
        </h2>
        <p className="text-slate-400 text-sm font-mono">
          Drag ships to board. <span className="text-white">Click</span> to <span className="text-emerald-400">ROTATE</span>. <span className="text-white">Double Click</span> to <span className="text-red-400">REMOVE</span>.
        </p>
        {autoSaveStatus && (
          <div className="absolute top-0 right-0 text-emerald-500 font-mono text-xs flex items-center gap-1 animate-pulse">
            <CheckCircle size={12} /> {autoSaveStatus}
          </div>
        )}
      </div>

      <div className="flex flex-col xl:flex-row gap-8 items-start justify-center w-full">
        
        {/* Dock / Sidebar */}
        {/* <div className="w-full xl:w-80 bg-slate-800/50 p-6 rounded-xl border border-slate-700 backdrop-blur-sm order-2 xl:order-1 transition-all duration-300">
          <div className="space-y-4">
            
            <div className="bg-slate-900/50 rounded-lg border border-slate-700/50 overflow-hidden">
                <button 
                  onClick={() => setIsDryDockOpen(!isDryDockOpen)}
                  className="w-full p-4 flex justify-between items-center text-xs uppercase text-slate-500 font-bold tracking-wider hover:bg-slate-800/50 transition-colors"
                >
                    <span>Dry Dock ({unplacedShips.length})</span>
                    {isDryDockOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
                
                {isDryDockOpen && (
                  <div className="p-4 pt-0 min-h-[100px] animate-in slide-in-from-top-2">
                      {unplacedShips.length === 0 ? (
                          <div className="text-center text-emerald-500/50 py-4 font-mono text-sm">All ships deployed</div>
                      ) : (
                          <div className="space-y-4">
                              {unplacedShips.map(ship => (
                                  <div 
                                      key={ship.id}
                                      draggable
                                      onDragStart={(e) => {
                                          e.dataTransfer.setData("shipId", ship.id);
                                          handleDragStart(ship);
                                          soundService.playClick();
                                      }}
                                      onDoubleClick={() => handleAutoPlaceShip(ship)}
                                      className="cursor-grab active:cursor-grabbing hover:bg-slate-800 p-2 rounded transition-colors group relative"
                                      title="Double click to auto-deploy"
                                  >
                                      <div className="text-xs text-slate-400 mb-1 flex justify-between">
                                          <span>{ship.name}</span>
                                          <span>{ship.size}u</span>
                                      </div>
                                      <div className="h-8 relative w-full flex items-center">
                                          <div style={{ width: `${ship.size * 20}px`, height: '30px' }}>
                                              <ShipHull 
                                                type={ship.id} 
                                                size={ship.size} 
                                                orientation="horizontal" 
                                                className="w-full h-full" 
                                              />
                                          </div>
                                      </div>
                                  </div>
                              ))}
                          </div>
                      )}
                  </div>
                )}
            </div>

          </div>
        </div> */}

        {/* Board */}
        <div className="order-1 xl:order-2 flex flex-col items-center">
          <Board 
            grid={grid} 
            onCellClick={() => {}} // Click handled by drag/ship click
            interactive={true}
            ships={placedShips}
            onShipDrop={handleDrop}
            onCellDragOver={handleGridDragOver}
            onShipDragStart={(ship) => handleDragStart(ship)}
            onShipDragEnd={handleDragEnd}
            onShipClick={handleShipClick}
            onShipDoubleClick={handleShipDoubleClick}
            draggingShipId={draggingShipId}
            previewPlacement={preview && draggingShip ? { 
                ...preview, 
                size: draggingShip.size, 
                orientation: orientation 
            } : null}
            title="Deployment Zone"
            onRandomize={handleRandomize}
          />
          <div className="mt-4 text-xs text-slate-500 font-mono">
            Drag to Move. Click to Rotate.
          </div>
        </div>
      </div>

      {isAllPlaced && (
        <button
          onClick={handleConfirm}
          className="fixed bottom-8 right-8 xl:static animate-in slide-in-from-bottom-4 flex items-center space-x-3 px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-full shadow-lg shadow-emerald-500/20 font-bold tracking-wider transition-all transform hover:scale-105 z-50"
        >
          <span>CONFIRM DEPLOYMENT</span>
          <ArrowRight size={20} />
        </button>
      )}
    </div>
  );
};

export default ShipPlacement;
