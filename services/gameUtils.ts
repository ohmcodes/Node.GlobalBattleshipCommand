import { BOARD_SIZE, SHIPS } from '../constants';
import { CellStatus, Coordinate, PlayerState, ShipInstance, ShipConfig } from '../types';

export const createEmptyGrid = (): CellStatus[][] => {
  return Array(BOARD_SIZE).fill(null).map(() => Array(BOARD_SIZE).fill(CellStatus.Empty));
};

export const isValidPlacement = (
  grid: CellStatus[][],
  row: number,
  col: number,
  size: number,
  orientation: 'horizontal' | 'vertical'
): boolean => {
  if (orientation === 'horizontal') {
    if (col + size > BOARD_SIZE) return false;
    for (let i = 0; i < size; i++) {
      if (grid[row][col + i] !== CellStatus.Empty) return false;
    }
  } else {
    if (row + size > BOARD_SIZE) return false;
    for (let i = 0; i < size; i++) {
      if (grid[row + i][col] !== CellStatus.Empty) return false;
    }
  }
  return true;
};

export const placeShip = (
  grid: CellStatus[][],
  ship: ShipConfig,
  row: number,
  col: number,
  orientation: 'horizontal' | 'vertical'
): { grid: CellStatus[][]; instance: ShipInstance } => {
  const newGrid = grid.map((r) => [...r]);
  
  if (orientation === 'horizontal') {
    for (let i = 0; i < ship.size; i++) {
      newGrid[row][col + i] = CellStatus.Ship;
    }
  } else {
    for (let i = 0; i < ship.size; i++) {
      newGrid[row + i][col] = CellStatus.Ship;
    }
  }

  const instance: ShipInstance = {
    ...ship,
    startRow: row,
    startCol: col,
    orientation,
    hits: 0,
    sunk: false,
  };

  return { grid: newGrid, instance };
};

export const generateRandomBoard = (): { grid: CellStatus[][]; ships: ShipInstance[] } => {
  let grid = createEmptyGrid();
  const ships: ShipInstance[] = [];

  for (const shipConfig of SHIPS) {
    let placed = false;
    while (!placed) {
      const orientation = Math.random() > 0.5 ? 'horizontal' : 'vertical';
      const row = Math.floor(Math.random() * BOARD_SIZE);
      const col = Math.floor(Math.random() * BOARD_SIZE);

      if (isValidPlacement(grid, row, col, shipConfig.size, orientation)) {
        const result = placeShip(grid, shipConfig, row, col, orientation);
        grid = result.grid;
        ships.push(result.instance);
        placed = true;
      }
    }
  }
  return { grid, ships };
};

export const checkHit = (
  targetPlayer: PlayerState,
  row: number,
  col: number
): { isHit: boolean; shipSunk?: ShipInstance; gameOver: boolean } => {
  const isHit = targetPlayer.grid[row][col] === CellStatus.Ship;
  let shipSunk: ShipInstance | undefined;
  let gameOver = false;

  if (isHit) {
    // Find which ship was hit
    const ship = targetPlayer.ships.find((s) => {
      if (s.orientation === 'horizontal') {
        return row === s.startRow && col >= s.startCol && col < s.startCol + s.size;
      } else {
        return col === s.startCol && row >= s.startRow && row < s.startRow + s.size;
      }
    });

    if (ship) {
      ship.hits += 1;
      if (ship.hits >= ship.size) {
        ship.sunk = true;
        shipSunk = ship;
      }
    }

    // Check game over
    gameOver = targetPlayer.ships.every((s) => s.sunk);
  }

  return { isHit, shipSunk, gameOver };
};