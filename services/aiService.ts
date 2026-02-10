import { Coordinate, CellStatus, Difficulty } from '../types';
import { BOARD_SIZE } from '../constants';

// --- Helpers ---

const getRandomMove = (viewGrid: CellStatus[][]): Coordinate => {
  const validMoves: Coordinate[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (viewGrid[r][c] === CellStatus.Empty) {
        validMoves.push({ row: r, col: c });
      }
    }
  }
  if (validMoves.length === 0) return { row: 0, col: 0 };
  return validMoves[Math.floor(Math.random() * validMoves.length)];
};

const getValidNeighbors = (coord: Coordinate, viewGrid: CellStatus[][]): Coordinate[] => {
  const neighbors: Coordinate[] = [];
  const dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]]; 
  
  for (const [dr, dc] of dirs) {
    const r = coord.row + dr;
    const c = coord.col + dc;
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
      if (viewGrid[r][c] === CellStatus.Empty) {
        neighbors.push({ row: r, col: c });
      }
    }
  }
  return neighbors;
};

// --- Difficulty Specific Logic ---

// Easy: Pure Random
const getEasyMove = (viewGrid: CellStatus[][]): { coordinate: Coordinate; thought: string } => {
  return { 
    coordinate: getRandomMove(viewGrid), 
    thought: "Firing wildly!" 
  };
};

// Medium: Hunt & Kill (Standard)
// Randomly hunts. If it finds a Hit that isn't Sunk, it targets neighbors.
// Has a small chance to mess up.
const getMediumMove = (viewGrid: CellStatus[][]): { coordinate: Coordinate; thought: string } => {
  // Find active hits (hits that are part of unsunk ships)
  // In viewGrid, Sunk ships are marked Sunk, Hits are marked Hit.
  const activeHits: Coordinate[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (viewGrid[r][c] === CellStatus.Hit) {
        activeHits.push({ row: r, col: c });
      }
    }
  }

  // Kill Mode
  if (activeHits.length > 0) {
    // 20% chance to make a "mistake" and fire randomly even if we have a target
    if (Math.random() < 0.2) {
      return { coordinate: getRandomMove(viewGrid), thought: "Communications glitch... losing target lock." };
    }

    // Pick a random hit and fire at a neighbor
    // A smarter Medium AI might prioritize neighbors aligned with 2+ hits, but we keep it simple for Medium.
    const hit = activeHits[Math.floor(Math.random() * activeHits.length)];
    const neighbors = getValidNeighbors(hit, viewGrid);
    
    if (neighbors.length > 0) {
      return { 
        coordinate: neighbors[Math.floor(Math.random() * neighbors.length)], 
        thought: "Engaging target vicinity." 
      };
    }
  }

  // Hunt Mode
  return { 
    coordinate: getRandomMove(viewGrid), 
    thought: "Scanning sector..." 
  };
};

// Hard: Probability Density Function (Heatmap)
// Calculates the most likely cell to contain a ship based on:
// 1. Where remaining ships CAN fit (valid placement).
// 2. Overlap with existing HITs (Targeting).
const getHardMove = (viewGrid: CellStatus[][], remainingShipSizes: number[]): { coordinate: Coordinate; thought: string } => {
  const heatmap = Array(BOARD_SIZE).fill(0).map(() => Array(BOARD_SIZE).fill(0));

  // If no specific ship info is passed (fallback), assume standard fleet
  const shipsToPlace = remainingShipSizes.length > 0 ? remainingShipSizes : [5, 4, 3, 3, 2];

  let maxScore = 0;

  shipsToPlace.forEach(size => {
    // Check every cell as a starting point for this ship
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        
        // Horizontal Placement Check
        if (c + size <= BOARD_SIZE) {
          let valid = true;
          let hitOverlap = 0;
          for (let i = 0; i < size; i++) {
            const cell = viewGrid[r][c + i];
            if (cell === CellStatus.Miss || cell === CellStatus.Sunk) {
              valid = false;
              break;
            }
            if (cell === CellStatus.Hit) hitOverlap++;
          }
          
          if (valid) {
            // Weight logic:
            // Base weight = 1 (Hunt mode)
            // Hit overlap weight = +10 per hit (Target mode - massively favors lines connected to hits)
            const weight = 1 + (hitOverlap * 15);
            for (let i = 0; i < size; i++) {
              if (viewGrid[r][c + i] === CellStatus.Empty) {
                 heatmap[r][c + i] += weight;
                 if (heatmap[r][c + i] > maxScore) maxScore = heatmap[r][c + i];
              }
            }
          }
        }

        // Vertical Placement Check
        if (r + size <= BOARD_SIZE) {
          let valid = true;
          let hitOverlap = 0;
          for (let i = 0; i < size; i++) {
            const cell = viewGrid[r + i][c];
            if (cell === CellStatus.Miss || cell === CellStatus.Sunk) {
              valid = false;
              break;
            }
            if (cell === CellStatus.Hit) hitOverlap++;
          }
          
          if (valid) {
            const weight = 1 + (hitOverlap * 15);
            for (let i = 0; i < size; i++) {
              if (viewGrid[r + i][c] === CellStatus.Empty) {
                 heatmap[r + i][c] += weight;
                 if (heatmap[r + i][c] > maxScore) maxScore = heatmap[r + i][c];
              }
            }
          }
        }

      }
    }
  });

  // Collect all candidates with the highest score
  const candidates: Coordinate[] = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (viewGrid[r][c] === CellStatus.Empty && heatmap[r][c] === maxScore) {
        candidates.push({ row: r, col: c });
      }
    }
  }

  // Selection
  if (candidates.length > 0) {
    const choice = candidates[Math.floor(Math.random() * candidates.length)];
    // Add flavorful thought based on context
    const thought = maxScore > 20 
      ? "Target solution locked. Firing for effect." // High score = hitting a line
      : "Probability map analyzed. Firing at optimal sector."; // Low score = hunting
    return { coordinate: choice, thought };
  }

  // Fallback (should theoretically never happen if board isn't full)
  return { coordinate: getRandomMove(viewGrid), thought: "Recalibrating sensors..." };
};

// --- Main Export ---

export const getAlgorithmicMove = (
  _previousShots: Coordinate[], // Unused, viewGrid is source of truth
  viewGrid: CellStatus[][],
  difficulty: Difficulty,
  remainingShipSizes: number[] = []
): { coordinate: Coordinate; thought: string } => {
  switch (difficulty) {
    case Difficulty.Easy:
      return getEasyMove(viewGrid);
    case Difficulty.Medium:
      return getMediumMove(viewGrid);
    case Difficulty.Hard:
      return getHardMove(viewGrid, remainingShipSizes);
    default:
      return getHardMove(viewGrid, remainingShipSizes);
  }
};