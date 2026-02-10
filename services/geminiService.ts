// This service is deprecated and has been replaced by the local algorithmic AI in aiService.ts.
// It is no longer used in the application.

import { Coordinate, CellStatus } from '../types';

export const getAiMove = async (
  _previousShots: Coordinate[],
  _viewGrid: CellStatus[][],
  _difficulty: 'easy' | 'hard' = 'hard'
): Promise<{ coordinate: Coordinate; thought?: string }> => {
  return { coordinate: { row: 0, col: 0 }, thought: "Service Deprecated" };
};