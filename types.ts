

export enum PlayerType {
  Human = 'HUMAN',
  Computer = 'COMPUTER',
}

export enum GameMode {
  SinglePlayer = 'SINGLE_PLAYER',
  LocalMultiplayer = 'LOCAL_MULTIPLAYER',
  OnlineMultiplayer = 'ONLINE_MULTIPLAYER',
  CustomMatch = 'CUSTOM_MATCH',
}

export enum Difficulty {
  Easy = 'EASY',
  Medium = 'MEDIUM',
  Hard = 'HARD',
}

export enum GamePhase {
  Menu = 'MENU',
  Matchmaking = 'MATCHMAKING',
  Placement = 'PLACEMENT',
  Initiative = 'INITIATIVE',
  Battle = 'BATTLE',
  TurnTransition = 'TURN_TRANSITION', // For hotseat
  GameOver = 'GAME_OVER',
}

export enum CellStatus {
  Empty = 'EMPTY',
  Ship = 'SHIP',
  Miss = 'MISS',
  Hit = 'HIT',
  Sunk = 'SUNK',
}

export interface Coordinate {
  row: number;
  col: number;
}

export interface ShipConfig {
  name: string;
  size: number;
  id: string;
}

export interface ShipInstance extends ShipConfig {
  startRow: number;
  startCol: number;
  orientation: 'horizontal' | 'vertical';
  hits: number;
  sunk: boolean;
}

export interface PlayerState {
  id: string;
  type: PlayerType;
  name: string;
  grid: CellStatus[][]; // The truth (where ships are)
  viewGrid: CellStatus[][]; // What the opponent sees (fog of war)
  ships: ShipInstance[];
  shotsFired: Coordinate[];
  rank?: string; // For online display
}

export interface TurnResult {
  hit: boolean;
  sunk: boolean;
  shipName?: string;
  coordinate: Coordinate;
  gameOver: boolean;
}