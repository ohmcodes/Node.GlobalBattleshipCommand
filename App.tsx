

import React, { useState, useEffect, useRef } from 'react';
import { 
  GameMode, 
  GamePhase, 
  PlayerType, 
  PlayerState, 
  CellStatus,
  Coordinate,
  Difficulty,
  ShipInstance
} from './types';
import { createEmptyGrid, checkHit, generateRandomBoard } from './services/gameUtils';
import { getAlgorithmicMove } from './services/aiService';
import { soundService } from './services/soundService';
import { socketService } from './services/socketService';
import Board from './components/Board';
import GameMenu from './components/GameMenu';
import ShipPlacement from './components/ShipPlacement';
import RadarDice from './components/RadarDice';
import OnlineMatchmaking from './components/OnlineMatchmaking';
import CustomMatchSetup from './components/CustomMatchSetup';
import { Loader2, Trophy, AlertTriangle, RefreshCw, Flame, Skull, ChevronDown, ChevronUp, Radar, Shield, Bug, Swords, LogOut, XCircle, Globe, Wifi } from 'lucide-react';

// -- Initial State Helpers --
const createInitialPlayer = (id: string, name: string, type: PlayerType): PlayerState => ({
  id,
  name,
  type,
  grid: createEmptyGrid(),
  viewGrid: createEmptyGrid(),
  ships: [],
  shotsFired: [],
});

interface LogEntry {
  message: string;
  timestamp: string;
}

const App: React.FC = () => {
  // -- State --
  const [mode, setMode] = useState<GameMode | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>(Difficulty.Medium);
  const [debugMode, setDebugMode] = useState(false);
  const [phase, setPhase] = useState<GamePhase>(GamePhase.Menu);
  const [turn, setTurn] = useState<0 | 1>(0); // 0 = Player 1, 1 = Player 2
  const [players, setPlayers] = useState<[PlayerState, PlayerState]>([
    createInitialPlayer('p1', 'Player 1', PlayerType.Human),
    createInitialPlayer('p2', 'Computer', PlayerType.Computer)
  ]);
  
  // Online State
  const [roomId, setRoomId] = useState<string | null>(null);
  const [gameOverReason, setGameOverReason] = useState<'disconnect' | null>(null);
  
  // Initiative State
  const [initiativeRolls, setInitiativeRolls] = useState<{p1: number | null, p2: number | null}>({ p1: null, p2: null });
  const [rollingPlayer, setRollingPlayer] = useState<'p1' | 'p2' | null>(null);
  const [initiativeMessage, setInitiativeMessage] = useState<string | null>(null);
  
  const [gameLog, setGameLog] = useState<LogEntry[]>([]);
  const logContainerRef = useRef<HTMLDivElement>(null);
  
  const [aiThinking, setAiThinking] = useState(false);
  const [turnProcessing, setTurnProcessing] = useState(false); // New state to block input during delays
  const [streak, setStreak] = useState(false);

  // Mobile View States
  const [isLogCollapsed, setIsLogCollapsed] = useState(true);

  // Confirm Abort State
  const [confirmAbort, setConfirmAbort] = useState(false);

  // Phase Ref for Async Guards
  const phaseRef = useRef(phase);
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Deep Link Handling
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const roomParam = urlParams.get('room');
    if (roomParam) {
        setMode(GameMode.CustomMatch);
        setRoomId(roomParam);
        setPhase(GamePhase.Matchmaking); // Go straight to matchmaking/custom setup
    }
  }, []);

  // -- Socket Integration Effects --
  useEffect(() => {
    // Phase Change Listener
    socketService.on('phase_change', ({ phase }: { phase: string }) => {
        if (phase === 'INITIATIVE') {
            setPhase(GamePhase.Initiative);
            setInitiativeRolls({ p1: null, p2: null });
            addToLog("Both fleets deployed. Determining initiative...");
        }
    });

    // Initiative Result Listener
    socketService.on('initiative_result', ({ playerId, roll }: { playerId: string, roll: number }) => {
        const mySocketId = socketService.socket?.id;
        const isMe = playerId === mySocketId;
        
        console.log('[INITIATIVE] Result received:', { 
            playerId, 
            roll, 
            mySocketId, 
            isMe,
            currentRolls: initiativeRolls 
        });
        
        setInitiativeRolls(prev => {
            const newRolls = {
                ...prev,
                [isMe ? 'p1' : 'p2']: roll
            };
            console.log('[INITIATIVE] Rolls updated to:', newRolls);
            return newRolls;
        });
        
        soundService.playPlacement();
    });

    // Battle Start Listener
    socketService.on('battle_start', ({ startPlayerId }: { startPlayerId: string }) => {
        const isMe = startPlayerId === socketService.socket?.id;
        console.log('[BATTLE_START] Received:', { startPlayerId, isMe });
        setTurn(isMe ? 0 : 1);
        
        setInitiativeMessage(isMe ? "YOU ATTACK FIRST" : "ENEMY ATTACKS FIRST");
        soundService.speak(isMe ? "Initiative won. Weapons free." : "Initiative lost. Brace for impact.");
        
        setTimeout(() => {
            setPhase(GamePhase.Battle);
            setInitiativeMessage(null);
        }, 3000);
    });

    // Shot Result Listener (When ANYONE shoots)
    socketService.on('shot_result', (data: any) => {
        const { shooterId, row, col, isHit, shipSunk, gameOver } = data;
        const isMeShooter = shooterId === socketService.socket?.id;
        
        const targetPlayerIndex = isMeShooter ? 1 : 0; // If I shot, update p2 (enemy). If they shot, update p1 (me).
        const coordStr = `${String.fromCharCode(65 + row)}${col + 1}`;
        const name = isMeShooter ? players[0].name : players[1].name;

        // Visual Updates
        if (isHit) {
            soundService.playExplosion();
            addToLog(`${name} fired at ${coordStr}: HIT!`);
        } else {
            soundService.playSplash();
            addToLog(`${name} fired at ${coordStr}: Miss.`);
        }

        if (shipSunk) {
            soundService.playSunk();
            addToLog(`CRITICAL: ${name} sunk a ship!`);
        }

        // Update Grid State
        setPlayers(prev => {
            const newPlayers = [...prev] as [PlayerState, PlayerState];
            const target = { ...newPlayers[targetPlayerIndex] };
            
            // Mark the cell
            target.grid[row][col] = isHit ? CellStatus.Hit : CellStatus.Miss;
            target.viewGrid[row][col] = isHit ? CellStatus.Hit : CellStatus.Miss;
            
            // Handle Sunk from Server
            if (shipSunk) {
                // If shipSunk is an object with details, add it to ships array so it renders
                // We assume server sends { id, size, startRow, startCol, orientation, name ... }
                // Only add if not already there
                const exists = target.ships.find(s => s.id === shipSunk.id);
                if (!exists) {
                     const sunkShip: ShipInstance = { ...shipSunk, sunk: true, hits: shipSunk.size };
                     target.ships.push(sunkShip);
                     
                     // Also mark cells as SUNK for visual clarity
                     if (sunkShip.orientation === 'horizontal') {
                         for(let i=0; i<sunkShip.size; i++) target.viewGrid[sunkShip.startRow][sunkShip.startCol + i] = CellStatus.Sunk;
                     } else {
                         for(let i=0; i<sunkShip.size; i++) target.viewGrid[sunkShip.startRow + i][sunkShip.startCol] = CellStatus.Sunk;
                     }
                }
            }
            
            newPlayers[targetPlayerIndex] = target;
            return newPlayers;
        });

        // Turn switching logic comes from server usually, but we can infer:
        if (!isHit) {
            setTurn(prev => prev === 0 ? 1 : 0);
        }

        if (gameOver) {
            setPhase(GamePhase.GameOver);
        }
    });

    socketService.on('opponent_disconnected', () => {
        setGameOverReason('disconnect');
        setPhase(GamePhase.GameOver);
        soundService.speak("Neural link severed. Enemy commander offline.");
        addToLog("Opponent disconnected. Victory by default.");
    });

    return () => {
        socketService.off('phase_change');
        socketService.off('initiative_result');
        socketService.off('battle_start');
        socketService.off('shot_result');
        socketService.off('opponent_disconnected');
    };
  }, [players]);
  
  // -- Computed Properties for Logic --
  const currentPlayer = players[turn]; // The player taking the action (Logic)
  const opponent = players[turn === 0 ? 1 : 0]; // The player being attacked (Logic)
  const isGameOver = phase === GamePhase.GameOver;
  
  // Calculate round/turn number (Round 1 starts at 1, increments when P1 has taken a shot)
  const roundNumber = players[0].shotsFired.length + 1;

  // -- Computed Properties for Rendering --
  const viewerIndex = ((mode === GameMode.SinglePlayer || mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch) && !debugMode) ? 0 : turn;
  const viewingPlayer = players[viewerIndex]; // The "Me" board
  const enemyPlayer = players[viewerIndex === 0 ? 1 : 0]; // The "Target" board

  const isAiTurn = (mode === GameMode.SinglePlayer || mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch) && turn === 1;
  const showStatusOnMobile = isAiTurn; 

  // Visibility Logic for Target Board
  const getVisibleEnemyShips = (): ShipInstance[] | undefined => {
      // 1. Game Over or Debug: Show all
      if (isGameOver || debugMode) return enemyPlayer.ships;
      
      // 2. Gameplay: Only show sunk ships
      // In Single Player, enemyPlayer.ships has all ships, so we filter.
      // In Online, enemyPlayer.ships only has sunk ships (added dynamically), so filter is safe.
      const sunkShips = enemyPlayer.ships.filter(s => s.sunk);
      return sunkShips.length > 0 ? sunkShips : undefined;
  };

  const targetShips = getVisibleEnemyShips();

  // Interaction Lock
  const isBoardInteractive = !aiThinking && !isGameOver && !turnProcessing && ((mode !== GameMode.SinglePlayer && mode !== GameMode.OnlineMultiplayer && mode !== GameMode.CustomMatch) || turn === 0);

  // -- Handlers --

  // Helper to format time
  const getCurrentTime = () => new Date().toLocaleTimeString([], {hour12: false, hour: '2-digit', minute:'2-digit', second:'2-digit'});

  const resetGame = () => {
    socketService.disconnect();
    // Clear URL param if present
    if (window.history.pushState) {
        const newUrl = window.location.protocol + "//" + window.location.host + window.location.pathname;
        window.history.pushState({path:newUrl},'',newUrl);
    }
    
    setPhase(GamePhase.Menu);
    setMode(null);
    setDifficulty(Difficulty.Medium);
    setDebugMode(false);
    setTurn(0);
    setRoomId(null);
    setPlayers([
        createInitialPlayer('p1', 'Player 1', PlayerType.Human),
        createInitialPlayer('p2', 'Computer', PlayerType.Computer)
    ]);
    setGameLog([]);
    setAiThinking(false);
    setTurnProcessing(false);
    setStreak(false);
    setInitiativeRolls({ p1: null, p2: null });
    setInitiativeMessage(null);
    setConfirmAbort(false);
    setGameOverReason(null);
    soundService.playClick();
  };

  const startGame = (selectedMode: GameMode, diff: Difficulty, debug: boolean) => {
    setMode(selectedMode);
    setDifficulty(diff);
    setDebugMode(debug);

    // Online Multiplayer Hook
    if (selectedMode === GameMode.OnlineMultiplayer) {
        setPhase(GamePhase.Matchmaking);
        soundService.playClick();
        return; 
    }
    
    // Custom Match Hook
    if (selectedMode === GameMode.CustomMatch) {
        setPhase(GamePhase.Matchmaking);
        soundService.playClick();
        return;
    }

    initializeGameSession(selectedMode, diff);
  };

  // Separated Initialization logic
  const initializeGameSession = (selectedMode: GameMode, diff: Difficulty, onlineOpponent?: {name: string, rank: string, roomId: string, localName?: string}) => {
    // Try to load saved layout for P1 if Single or Online
    let savedP1Grid: CellStatus[][] | null = null;
    let savedP1Ships: ShipInstance[] | null = null;

    // Use the passed Room ID or state. Prefer passed arg if available to avoid race conditions.
    const activeRoomId = onlineOpponent?.roomId || roomId;
    if (onlineOpponent?.roomId) {
        setRoomId(onlineOpponent.roomId);
    }

    if (selectedMode === GameMode.SinglePlayer || selectedMode === GameMode.OnlineMultiplayer || selectedMode === GameMode.CustomMatch) {
      const savedLayout = localStorage.getItem('battleship_layout_p1');
      if (savedLayout) {
        try {
          const parsed = JSON.parse(savedLayout);
          if (Array.isArray(parsed) && parsed.length > 0) {
            // Reconstruct grid from ships
            const grid = createEmptyGrid();
            parsed.forEach((s: ShipInstance) => {
               s.hits = 0;
               s.sunk = false;
               if (s.orientation === 'horizontal') {
                   for(let i=0; i<s.size; i++) if (s.startCol + i < 10) grid[s.startRow][s.startCol + i] = CellStatus.Ship;
               } else {
                   for(let i=0; i<s.size; i++) if (s.startRow + i < 10) grid[s.startRow + i][s.startCol] = CellStatus.Ship;
               }
            });
            savedP1Grid = grid;
            savedP1Ships = parsed;
          }
        } catch (e) {
          console.error("Failed to parse save", e);
        }
      }
    }

    // Determine P1 Name (use localName for online multiplayer)
    const p1Name = onlineOpponent?.localName || 'Commander 1';
    
    // Determine P2 Name and Type
    let p2Name = 'Commander 2';
    let p2Type = PlayerType.Human;
    
    // Default to empty for online
    let p2Grid = createEmptyGrid();
    let p2Ships: ShipInstance[] = [];

    if (selectedMode === GameMode.SinglePlayer) {
        p2Name = `AI (${diff})`;
        p2Type = PlayerType.Computer;
        // Generate AI Board
        const { grid, ships } = generateRandomBoard();
        p2Grid = grid;
        p2Ships = ships;
    } else if (selectedMode === GameMode.OnlineMultiplayer || selectedMode === GameMode.CustomMatch) {
        // Use the found opponent or fallback
        p2Name = onlineOpponent ? onlineOpponent.name : `Opponent`;
        p2Type = PlayerType.Human; 
        // DO NOT GENERATE RANDOM BOARD FOR ONLINE OPPONENT
        // We start empty, ships are revealed as they are sunk via socket events.
    }

    if (savedP1Grid && savedP1Ships) {
       // Skip Placement
       // If Online, we need to submit this immediately using the active room ID
       if ((selectedMode === GameMode.OnlineMultiplayer || selectedMode === GameMode.CustomMatch) && activeRoomId) {
           socketService.submitFleet(activeRoomId, savedP1Ships);
       }
       
       setPlayers([
         { ...createInitialPlayer('p1', p1Name, PlayerType.Human), grid: savedP1Grid, ships: savedP1Ships },
         { ...createInitialPlayer('p2', p2Name, p2Type), grid: p2Grid, ships: p2Ships }
       ]);
       
       // For Online, we wait for server "phase_change". For local, we go straight to Initiative.
       if (selectedMode === GameMode.OnlineMultiplayer || selectedMode === GameMode.CustomMatch) {
            setPhase(GamePhase.Placement); // Wait state essentially
            addToLog("Fleet uploaded. Waiting for opponent...");
       } else {
           setPhase(GamePhase.Initiative);
           setInitiativeRolls({ p1: null, p2: null });
           setInitiativeMessage(null);
       }
       
       const t = getCurrentTime();
       setGameLog([
         { message: selectedMode !== GameMode.SinglePlayer && selectedMode !== GameMode.LocalMultiplayer ? "Connection established." : "Fleet configuration loaded.", timestamp: t },
         { message: "Initialize Radar for Priority Check.", timestamp: t }
       ]);
       if(selectedMode !== GameMode.OnlineMultiplayer && selectedMode !== GameMode.CustomMatch) soundService.speak("Fleet configuration loaded. Prepare for initiative scan.");

    } else {
       // Go to Placement
       setPlayers([
        createInitialPlayer('p1', p1Name, PlayerType.Human),
        createInitialPlayer('p2', p2Name, p2Type)
       ]);
       setPhase(GamePhase.Placement);
       setTurn(0);
       const t = getCurrentTime();
       setGameLog([
         { message: "Initialization complete.", timestamp: t },
         { message: "Waiting for fleet deployment...", timestamp: t }
       ]);
       soundService.playClick();
    }
  };

  const handleMatchFound = (opponentName: string, localName: string, rank: string, roomId: string) => {
    // Generate a fallback name for opponent if server sends "Unknown"
    const finalOpponentName = opponentName === "Unknown" ? `Cmdr_${Math.floor(Math.random() * 9000) + 1000}` : opponentName;
    initializeGameSession(mode || GameMode.OnlineMultiplayer, difficulty, { name: finalOpponentName, rank, roomId, localName });
  };

  const openFleetSetup = () => {
    setMode(null); // Explicitly null to indicate "Edit Mode"
    setPhase(GamePhase.Placement);
    setTurn(0);
    setPlayers([
      createInitialPlayer('p1', 'Commander 1', PlayerType.Human),
      createInitialPlayer('p2', 'Dummy', PlayerType.Computer) 
    ]);
    soundService.playClick();
  };

  const handlePlacementComplete = (updatedPlayer: PlayerState) => {
    const newPlayers = [...players] as [PlayerState, PlayerState];
    newPlayers[turn] = updatedPlayer;
    setPlayers(newPlayers);

    // Fleet Setup Mode (Edit only)
    if (mode === null) {
        setPhase(GamePhase.Menu);
        soundService.speak("Fleet layout saved.");
        return;
    }

    if ((mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch) && roomId) {
        socketService.submitFleet(roomId, updatedPlayer.ships);
        addToLog("Fleet coordinates submitted. Awaiting opponent...");
        soundService.playPlacement();
        return; 
        // We stay in placement phase (or a waiting UI) until server sends 'phase_change'
    }

    if (mode === GameMode.SinglePlayer && turn === 0) {
      // Human done, auto-place AI
      const { grid, ships } = generateRandomBoard();
      newPlayers[1] = { ...newPlayers[1], grid, ships };
      setPlayers(newPlayers);
      
      // Go to Initiative
      setPhase(GamePhase.Initiative);
      setInitiativeRolls({ p1: null, p2: null });
      setInitiativeMessage(null);
      addToLog("Fleets deployed. determining initiative...");
      soundService.speak("Fleets deployed. Prepare for initiative scan.");

    } else if (turn === 0) {
      // Local MP: P1 done, P2 start placement
      setTurn(1);
      soundService.speak("Commander 1 deployed. Commander 2, report to bridge.");
    } else {
      // Both done (MP) - Go to Initiative
      setPhase(GamePhase.Initiative);
      setTurn(0);
      setInitiativeRolls({ p1: null, p2: null });
      setInitiativeMessage(null);
      addToLog("Both fleets deployed. Determining initiative...");
      soundService.speak("All fleets deployed. Initiate scanning sequence.");
    }
  };

  // --- Initiative Logic ---

  const handleRoll = (playerKey: 'p1' | 'p2') => {
    if (rollingPlayer) return; // Prevent double clicks
    
    setRollingPlayer(playerKey);
    soundService.playClick(); 
    soundService.playRotate(); 

    if ((mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch) && roomId) {
        console.log('[ROLL] Sending initiative roll for multiplayer');
        socketService.rollInitiative(roomId);
        
        // Set a timeout to detect if server doesn't respond
        const rollTimeout = setTimeout(() => {
            if (phaseRef.current === GamePhase.Initiative && rollingPlayer === playerKey) {
                console.log('[ROLL] Timeout - server not responding, simulating local roll');
                // Fallback: simulate a local roll
                const roll = Math.floor(Math.random() * 6) + 1;
                setInitiativeRolls(prev => ({
                    ...prev,
                    [playerKey]: roll
                }));
                setRollingPlayer(null);
                soundService.playPlacement();
                addToLog("Server timeout - using local roll");
            }
        }, 5000); // 5 second timeout
        
        // Clear timeout when rolling is done
        setTimeout(() => {
            clearTimeout(rollTimeout);
            setRollingPlayer(null);
        }, 1000);
        
        return;
    }

    // Local Logic
    setTimeout(() => {
        if (phaseRef.current !== GamePhase.Initiative) return;
        const roll = Math.floor(Math.random() * 6) + 1;
        setInitiativeRolls(prev => {
            const newState = { ...prev, [playerKey]: roll };
            return newState;
        });
        setRollingPlayer(null);
        soundService.playPlacement(); 
    }, 1500); 
  };

  // Effect to handle AI roll or End of Initiative (LOCAL ONLY)
  useEffect(() => {
    if (mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch) {
        // For online multiplayer, check if both players have rolled and transition to battle if server doesn't respond
        if (phase === GamePhase.Initiative) {
            const { p1, p2 } = initiativeRolls;
            
            if (p1 !== null && p2 !== null && !rollingPlayer && !initiativeMessage) {
                // Both players have rolled, but server hasn't sent battle_start yet
                console.log('[INITIATIVE] Both players rolled, waiting for server battle_start event');
                
                // Show a waiting message
                setInitiativeMessage("PROCESSING RESULTS...");
                
                // If server doesn't respond within 10 seconds, show error
                const errorTimeout = setTimeout(() => {
                    if (phaseRef.current === GamePhase.Initiative) {
                        console.log('[INITIATIVE] Server timeout - showing error');
                        setInitiativeMessage("CONNECTION ERROR - RETRYING...");
                        addToLog("Server not responding. Please check connection.");
                        
                        // Reset after showing error
                        setTimeout(() => {
                            if (phaseRef.current === GamePhase.Initiative) {
                                setInitiativeRolls({ p1: null, p2: null });
                                setInitiativeMessage(null);
                            }
                        }, 3000);
                    }
                }, 10000);
                
                return () => clearTimeout(errorTimeout);
            }
        }
        return;
    }

    if (phase === GamePhase.Initiative) {
        const { p1, p2 } = initiativeRolls;
        
        // If P1 rolled and P2 hasn't, and P2 is AI... auto roll for AI
        if (p1 !== null && p2 === null && players[1].type === PlayerType.Computer && !rollingPlayer) {
            const timer = setTimeout(() => {
                if (phaseRef.current !== GamePhase.Initiative) return;
                handleRoll('p2');
            }, 1000);
            return () => clearTimeout(timer);
        }

        // Both rolled? Check winner
        if (p1 !== null && p2 !== null && !rollingPlayer && !initiativeMessage) {
            
            // Wait a moment after the last roll before announcing result
            const timer = setTimeout(() => {
                if (phaseRef.current !== GamePhase.Initiative) return;
                
                if (p1 > p2) {
                    setInitiativeMessage(`${players[0].name.toUpperCase()} ATTACKS FIRST`);
                    soundService.speak("Initiative won. Weapons free.");
                    addToLog(`Initiative: ${players[0].name} (${p1}) vs ${players[1].name} (${p2}). P1 Wins.`);
                    
                    setTimeout(() => {
                       if (phaseRef.current !== GamePhase.Initiative) return;
                       setTurn(0);
                       setPhase(GamePhase.Battle);
                    }, 3000);

                } else if (p2 > p1) {
                    setInitiativeMessage(`${players[1].name.toUpperCase()} ATTACKS FIRST`);
                    soundService.speak("Initiative lost. Enemy attacking.");
                    addToLog(`Initiative: ${players[0].name} (${p1}) vs ${players[1].name} (${p2}). P2 Wins.`);
                    
                    setTimeout(() => {
                       if (phaseRef.current !== GamePhase.Initiative) return;
                       setTurn(1);
                       setPhase(GamePhase.Battle);
                    }, 3000);

                } else {
                    // Tie
                    setInitiativeMessage("SIGNAL INTERFERENCE (TIE)");
                    soundService.speak("Signal interference. Rescanning.");
                    addToLog(`Initiative Tie (${p1}). Re-rolling...`);
                    
                    setTimeout(() => {
                        if (phaseRef.current !== GamePhase.Initiative) return;
                        setInitiativeRolls({ p1: null, p2: null });
                        setInitiativeMessage(null);
                    }, 2500);
                }
            }, 800);
            
            return () => clearTimeout(timer);
        }
    }
  }, [phase, initiativeRolls, rollingPlayer, players, initiativeMessage]);

  // --- Battle Logic ---

  const addToLog = (msg: string) => {
    const timestamp = getCurrentTime();
    setGameLog(prev => [...prev, { message: msg, timestamp }].slice(-50)); // Keep last 50, append to end
  };
  
  // Auto-scroll to bottom of log
  useEffect(() => {
    if (logContainerRef.current) {
        logContainerRef.current.scrollTo({
            top: logContainerRef.current.scrollHeight,
            behavior: 'smooth'
        });
    }
  }, [gameLog, isLogCollapsed]);

  const handleFire = async (row: number, col: number) => {
    if (phase !== GamePhase.Battle || !isBoardInteractive) return;

    if ((mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch) && roomId) {
        if (turn !== 0) return; // Not my turn
        if (opponent.viewGrid[row][col] !== CellStatus.Empty) return; // Already shot

        socketService.fireShot(roomId, row, col);
        setTurnProcessing(true); // Lock until server result
        setTimeout(() => setTurnProcessing(false), 500); // Prevent spam
        return;
    }

    // Logic uses 'opponent' (the person being attacked based on whose turn it is)
    // In SinglePlayer, handleFire only runs on Human turn, so opponent is AI.
    if (opponent.viewGrid[row][col] !== CellStatus.Empty) {
      return; 
    }

    setTurnProcessing(true); // Lock input immediately

    soundService.playLaunch();
    
    // Small delay to simulate missile travel
    setTimeout(() => {
        if (phaseRef.current !== GamePhase.Battle) return;
        executeShot(row, col);
    }, 400);
  };

  const executeShot = (row: number, col: number) => {
    // Process Shot
    const { isHit, shipSunk, gameOver } = checkHit(opponent, row, col);
    
    // Update State
    const newOpponent = { ...opponent };
    const newCurrentPlayer = { ...currentPlayer };

    // Update grids
    newOpponent.grid[row][col] = isHit ? CellStatus.Hit : CellStatus.Miss;
    newOpponent.viewGrid[row][col] = isHit ? CellStatus.Hit : CellStatus.Miss;
    
    if (shipSunk) {
       const ship = newOpponent.ships.find(s => s.id === shipSunk.id);
       if (ship) {
           if (ship.orientation === 'horizontal') {
               for (let i=0; i < ship.size; i++) newOpponent.viewGrid[ship.startRow][ship.startCol + i] = CellStatus.Sunk;
           } else {
               for (let i=0; i < ship.size; i++) newOpponent.viewGrid[ship.startRow + i][ship.startCol] = CellStatus.Sunk;
           }
           ship.sunk = true;
           
           // Extra logging for human players to know what they sunk
           if (currentPlayer.type === PlayerType.Human) {
             addToLog(`${currentPlayer.name} sunk ${newOpponent.name}'s ${ship.name}!`);
           }
       }
    }

    newCurrentPlayer.shotsFired.push({ row, col });

    const newPlayers = [...players] as [PlayerState, PlayerState];
    newPlayers[turn === 0 ? 1 : 0] = newOpponent;
    newPlayers[turn] = newCurrentPlayer;
    setPlayers(newPlayers);

    // Logging & Sounds
    const coord = `${String.fromCharCode(65 + row)}${col + 1}`;
    
    if (gameOver) {
      if (currentPlayer.type === PlayerType.Human) {
          soundService.playVictory();
          soundService.speak("Target Destroyed. Victory is ours.");
          addToLog(`${currentPlayer.name} fired at ${coord}: CRITICAL HIT! VICTORY!`);
      } else {
          soundService.speak("We have been defeated.");
          addToLog(`${currentPlayer.name} fired at ${coord}: CRITICAL HIT! FLEET LOST.`);
      }
      setPhase(GamePhase.GameOver);
      setTurnProcessing(false);
      return;
    } 
    
    if (shipSunk) {
      soundService.playSunk();
      soundService.speak("Enemy ship neutralized.");
      addToLog(`${currentPlayer.name} fired at ${coord}: HIT! Sunk ${shipSunk.name}!`);
    } else if (isHit) {
      soundService.playExplosion();
      soundService.speak("Direct hit on enemy!");
      addToLog(`${currentPlayer.name} fired at ${coord}: HIT! STREAK ACTIVATED!`);
    } else {
      soundService.playSplash();
      soundService.speak("We missed the target.");
      addToLog(`${currentPlayer.name} fired at ${coord}: Miss.`);
    }

    // Turn Logic with Streak and Delay
    if (isHit) {
      setStreak(true);
      // Short delay after hit before allowing next shot
      setTimeout(() => {
          if (phaseRef.current !== GamePhase.Battle) return;
          setTurnProcessing(false);
      }, 1000);
    } else {
      setStreak(false);
      // Long delay after miss to see the splash
      setTimeout(() => {
        if (phaseRef.current !== GamePhase.Battle) return;
        setTurnProcessing(false);
        if (mode === GameMode.SinglePlayer) {
            setTurn(1); // AI Turn
        } else {
            setPhase(GamePhase.TurnTransition);
        }
      }, 2000);
    }
  };

  // AI Turn Logic (Also handles Online Multiplayer "Bot")
  useEffect(() => {
    // Only run if: SinglePlayer/Online, AI turn, Battle Phase, Not GameOver, Not currently Thinking, Not Processing turn delays
    const isAiGame = mode === GameMode.SinglePlayer;
    // NOTE: For Real Online Multiplayer, we do NOT run AI logic locally. We wait for socket event 'shot_result' from opponent.
    
    if (isAiGame && turn === 1 && phase === GamePhase.Battle && !isGameOver && !aiThinking && !turnProcessing) {
      
      const performAiTurn = async () => {
        setAiThinking(true);
        // Delay depends on streak to make it feel responsive but natural
        await new Promise(r => setTimeout(r, streak ? 1000 : 2000));
        if (phaseRef.current !== GamePhase.Battle) return;

        const aiPlayer = players[1];
        const humanPlayer = players[0];

        const humanShipSizes = humanPlayer.ships.filter(s => !s.sunk).map(s => s.size);

        const { coordinate, thought } = getAlgorithmicMove(
          aiPlayer.shotsFired, 
          humanPlayer.viewGrid, 
          difficulty,
          humanShipSizes
        );
        
        if (Math.random() > 0.7 && thought) {
             addToLog(`AI: "${thought}"`);
        }

        soundService.playLaunch();
        
        const shouldWarn = Math.random() > 0.6;
        if (shouldWarn) {
          soundService.speak("Incoming projectile!");
        }
        
        await new Promise(r => setTimeout(r, shouldWarn ? 2000 : 800));
        if (phaseRef.current !== GamePhase.Battle) return;

        const { isHit, shipSunk, gameOver } = checkHit(humanPlayer, coordinate.row, coordinate.col);
        
        const newHuman = { ...humanPlayer };
        const newAi = { ...aiPlayer };

        newHuman.grid[coordinate.row][coordinate.col] = isHit ? CellStatus.Hit : CellStatus.Miss;
        newHuman.viewGrid[coordinate.row][coordinate.col] = isHit ? CellStatus.Hit : CellStatus.Miss;
        newAi.shotsFired.push(coordinate);

        if (shipSunk) {
           const ship = newHuman.ships.find(s => s.id === shipSunk.id);
           if (ship) {
               if (ship.orientation === 'horizontal') {
                   for (let i=0; i < ship.size; i++) newHuman.viewGrid[ship.startRow][ship.startCol + i] = CellStatus.Sunk;
               } else {
                   for (let i=0; i < ship.size; i++) newHuman.viewGrid[ship.startRow + i][ship.startCol] = CellStatus.Sunk;
               }
               ship.sunk = true;
           }
        }

        const newPlayers = [...players] as [PlayerState, PlayerState];
        newPlayers[0] = newHuman;
        newPlayers[1] = newAi;
        setPlayers(newPlayers);

        const coordStr = `${String.fromCharCode(65 + coordinate.row)}${coordinate.col + 1}`;
        const shooterName = "AI";

        if (gameOver) {
           soundService.speak("Our ship has been destroyed! We are defeated.");
           addToLog(`${shooterName} fired at ${coordStr}: FLEET LOST. DEFEAT.`);
           setPhase(GamePhase.GameOver);
           setAiThinking(false);
        } else {
           if (shipSunk) {
             soundService.playSunk();
             addToLog(`${shooterName} fired at ${coordStr}: Sunk your ${shipSunk.name}!`);
             soundService.speak("Mayday! We lost a ship!");
           }
           else if (isHit) {
             soundService.playExplosion();
             addToLog(`${shooterName} fired at ${coordStr}: HIT! Streak active.`);
             soundService.speak("Warning! We are hit!");
           }
           else {
             soundService.playSplash();
             addToLog(`${shooterName} fired at ${coordStr}: Miss.`);
             soundService.speak("Enemy missed us.");
           }
           
           if (isHit) {
             setStreak(true);
             setTimeout(() => {
                if (phaseRef.current !== GamePhase.Battle) return;
                setAiThinking(false); 
             }, 1500);
           } else {
             setStreak(false);
             setTimeout(() => {
                if (phaseRef.current !== GamePhase.Battle) return;
                setTurn(0);
                setAiThinking(false);
             }, 2500);
           }
        }
      };
      
      performAiTurn();
    }
  }, [turn, phase, mode, players, streak, isGameOver, difficulty, aiThinking, turnProcessing]);


  // -- Render Helpers --

  const renderTurnTransition = () => (
    <div className="fixed inset-0 z-50 bg-slate-900 flex flex-col items-center justify-center p-8 text-center space-y-6">
      <div className="bg-slate-800 p-8 rounded-2xl border border-slate-700 shadow-2xl max-w-md w-full">
        <AlertTriangle className="w-16 h-16 text-yellow-500 mx-auto mb-4" />
        <h2 className="text-3xl font-bold text-white mb-2">Switch Commander</h2>
        <p className="text-slate-400 mb-8">Pass the device to <span className="text-blue-400 font-bold">{turn === 0 ? players[1].name : players[0].name}</span></p>
        <button 
          onClick={() => {
            soundService.playClick();
            setTurn(prev => prev === 0 ? 1 : 0);
            setPhase(GamePhase.Battle);
          }}
          className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-all"
        >
          I am Ready
        </button>
      </div>
    </div>
  );

  const renderInitiativePhase = () => {
    // Determine visibility for mobile: Show P2 only if P1 has rolled
    const showP2Radar = initiativeRolls.p1 !== null;
    const isP1Done = initiativeRolls.p1 !== null;

    return (
      <div className="fixed inset-0 z-40 bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="max-w-4xl w-full bg-slate-900/50 backdrop-blur border border-slate-700 rounded-3xl p-8 flex flex-col items-center relative overflow-hidden min-h-[500px] justify-center">
          {/* Decorative Grid */}
          <div className="absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-20 pointer-events-none" />
          <div className="absolute inset-0 bg-slate-950/50 pointer-events-none" />
          
          <div className="relative z-10 flex flex-col items-center w-full">
              <h2 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
                  <Swords className="text-emerald-500" />
                  INITIATIVE SCAN
                  <Swords className="text-emerald-500" />
              </h2>
              <p className="text-slate-400 mb-12 font-mono text-center max-w-lg">
                  Activate long-range radar. High hostile count determines first strike capability.
              </p>
              
              <div className="flex flex-col md:flex-row gap-8 md:gap-32 items-center justify-center w-full">
                  {/* Player 1 Radar - Hidden on mobile if done */}
                  <div className={`${isP1Done ? 'hidden md:block' : 'block'}`}>
                      <RadarDice 
                          label={players[0].name}
                          value={initiativeRolls.p1}
                          rolling={rollingPlayer === 'p1'}
                          onRoll={() => handleRoll('p1')}
                          disabled={initiativeRolls.p1 !== null || rollingPlayer !== null}
                      />
                  </div>

                  {/* Mobile Only: Text Summary if P1 is done */}
                  {isP1Done && (
                    <div className="md:hidden text-center animate-in fade-in slide-in-from-top-4 mb-4">
                        <div className="text-xs font-mono text-slate-400 uppercase tracking-widest mb-1">
                          Signal Strength
                        </div>
                        <div className="flex items-center justify-center gap-6">
                          <div className="text-center">
                            <div className="text-2xl font-bold text-emerald-400 drop-shadow-[0_0_10px_rgba(52,211,153,0.5)]">
                              {initiativeRolls.p1}
                            </div>
                            <div className="text-xs font-bold text-emerald-600 uppercase">
                              {players[0].name}
                            </div>
                          </div>
                          {initiativeRolls.p2 !== null && (
                            <>
                              <div className="text-slate-500 font-mono">VS</div>
                              <div className="text-center">
                                <div className="text-2xl font-bold text-blue-400 drop-shadow-[0_0_10px_rgba(59,130,246,0.5)]">
                                  {initiativeRolls.p2}
                                </div>
                                <div className="text-xs font-bold text-blue-600 uppercase">
                                  {players[1].name}
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                    </div>
                  )}
                  
                  {/* VS Label - always visible on desktop, hidden on mobile if transitioning */}
                  <div className={`text-2xl font-bold text-slate-700 font-mono ${!showP2Radar ? 'hidden md:block' : 'block'}`}>VS</div>

                  {/* Player 2 Radar - hidden on mobile until P1 rolls */}
                  <div className={`${!showP2Radar ? 'hidden md:block' : 'block animate-in fade-in slide-in-from-bottom-4 duration-500'}`}>
                    <RadarDice 
                        label={players[1].name}
                        value={initiativeRolls.p2}
                        rolling={rollingPlayer === 'p2'}
                        onRoll={() => handleRoll('p2')}
                        // Explicitly disable for AI player so user cannot click
                        disabled={initiativeRolls.p2 !== null || rollingPlayer !== null || players[1].type === PlayerType.Computer || (mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch)}
                        isAi={players[1].type === PlayerType.Computer}
                    />
                  </div>
              </div>

              {/* Winner Announcement Overlay */}
              {initiativeMessage && (
                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-slate-900/90 backdrop-blur-sm animate-in zoom-in duration-300 rounded-3xl">
                    <h2 className="text-3xl md:text-5xl font-bold text-white text-center mb-4 text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-blue-400 px-4">
                        {initiativeMessage}
                    </h2>
                    <div className="text-slate-300 font-mono animate-pulse flex items-center gap-2">
                        <Loader2 className="animate-spin" size={20}/>
                        PREPARING BATTLESPACE...
                    </div>
                </div>
              )}
          </div>
        </div>
      </div>
    );
  };
  
  const renderGameOver = () => {
    if (gameOverReason === 'disconnect') {
        return (
            <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-500">
                <div className="text-center space-y-6 max-w-lg w-full bg-slate-900 border border-slate-700 p-8 rounded-2xl shadow-2xl relative overflow-hidden">
                    <div className="absolute inset-0 opacity-10 bg-emerald-500" />
                    <div className="flex justify-center mb-4 relative z-10">
                        <div className="p-4 bg-yellow-500/10 rounded-full ring-2 ring-yellow-500/50 shadow-[0_0_30px_rgba(234,179,8,0.3)]">
                            <Wifi size={64} className="text-emerald-400" />
                        </div>
                    </div>
                    <div className="space-y-2 relative z-10">
                        <h2 className="text-4xl md:text-5xl font-bold tracking-tight text-emerald-400">
                            VICTORY
                        </h2>
                        <div className="h-px w-full bg-slate-800 my-4" />
                        <p className="text-slate-300 font-mono">
                            Opponent signal lost. Fleet secured.
                        </p>
                    </div>
                    <div className="pt-4 flex flex-col gap-3 relative z-10">
                        <button 
                        onClick={resetGame}
                        className="w-full py-4 bg-slate-800 hover:bg-slate-700 border border-slate-600 hover:border-emerald-500 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-2 group"
                        >
                        <RefreshCw size={18} className="group-hover:rotate-180 transition-transform duration-500 text-emerald-500" />
                        RETURN TO MENU
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const winner = currentPlayer; // The player who made the last move when game over triggered is the winner.
    const isHumanWinner = winner.type === PlayerType.Human;

    return (
      <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-500">
        <div className="text-center space-y-6 max-w-lg w-full bg-slate-900 border border-slate-700 p-8 rounded-2xl shadow-2xl relative overflow-hidden">
          
          {/* Background effect */}
          <div className={`absolute inset-0 opacity-10 ${isHumanWinner ? 'bg-emerald-500' : 'bg-red-500'}`} />

          <div className="flex justify-center mb-4 relative z-10">
            {isHumanWinner ? (
               <div className="p-4 bg-yellow-500/10 rounded-full ring-2 ring-yellow-500/50 shadow-[0_0_30px_rgba(234,179,8,0.3)]">
                 <Trophy size={64} className="text-yellow-400" />
               </div>
            ) : (
               <div className="p-4 bg-red-500/10 rounded-full ring-2 ring-red-500/50 shadow-[0_0_30px_rgba(239,68,68,0.3)]">
                 <Skull size={64} className="text-red-500" />
               </div>
            )}
          </div>
          
          <div className="space-y-2 relative z-10">
            <h2 className={`text-4xl md:text-5xl font-bold tracking-tight ${isHumanWinner ? 'text-emerald-400' : 'text-red-500'}`}>
              {isHumanWinner ? 'VICTORY' : 'DEFEAT'}
            </h2>
            <div className="h-px w-full bg-slate-800 my-4" />
            <p className="text-slate-300 font-mono">
              <span className="text-white font-bold text-xl">{winner.name}</span> has neutralized the enemy fleet.
            </p>
            <p className="text-xs text-slate-500 uppercase tracking-widest mt-2">
              Total Turns: {Math.ceil(roundNumber / 2)}
            </p>
          </div>

          <div className="pt-4 flex flex-col gap-3 relative z-10">
            <button 
              onClick={resetGame}
              className="w-full py-4 bg-slate-800 hover:bg-slate-700 border border-slate-600 hover:border-emerald-500 text-white font-bold rounded-lg transition-all flex items-center justify-center gap-2 group"
            >
              <RefreshCw size={18} className="group-hover:rotate-180 transition-transform duration-500 text-emerald-500" />
              RETURN TO MENU
            </button>
          </div>
        </div>
      </div>
    );
  };

  // -- Main Render --

  if (phase === GamePhase.Menu) return <div className="min-h-screen bg-slate-950 text-white p-4 font-sans"><GameMenu onStart={startGame} onFleetSetup={openFleetSetup} /></div>;
  if (phase === GamePhase.Matchmaking && mode === GameMode.CustomMatch) return <CustomMatchSetup initialCode={roomId} onMatchFound={handleMatchFound} onCancel={resetGame} />;
  if (phase === GamePhase.Matchmaking) return <OnlineMatchmaking onMatchFound={handleMatchFound} onCancel={resetGame} />;
  if (phase === GamePhase.Placement) return <div className="min-h-screen bg-slate-950 text-white p-4 font-sans"><ShipPlacement player={currentPlayer} onPlacementComplete={handlePlacementComplete} onGoBack={resetGame} /></div>;
  if (phase === GamePhase.Initiative) return renderInitiativePhase();
  if (phase === GamePhase.TurnTransition) return renderTurnTransition();

  return (
    <div className="min-h-screen bg-slate-950 text-white font-sans overflow-hidden flex flex-col">
      {isGameOver && renderGameOver()}

      {/* Header / HUD */}
      <header className="bg-slate-900 border-b border-slate-800 p-4 shadow-md z-10 shrink-0">
        <div className="max-w-7xl mx-auto flex justify-between items-center">
          <div className="flex items-center gap-3">
             <button 
               onClick={() => {
                 if (confirmAbort) {
                    resetGame();
                 } else {
                    setConfirmAbort(true);
                    soundService.playClick();
                    setTimeout(() => setConfirmAbort(false), 3000);
                 }
               }} 
               className={`p-2 rounded transition-all mr-2 flex items-center gap-2 ${confirmAbort ? 'bg-red-600 text-white hover:bg-red-700 w-24 justify-center' : 'text-slate-500 hover:text-red-400 hover:bg-slate-800'}`}
               title="Return to Menu"
             >
                {confirmAbort ? <span className="text-xs font-bold uppercase">Confirm?</span> : <LogOut size={18} />}
             </button>

             <div className={`w-3 h-3 rounded-full ${aiThinking || turnProcessing ? 'bg-yellow-500 animate-pulse' : 'bg-emerald-500'}`} />
             <h1 className="font-bold text-xl tracking-wider text-slate-200">
               {phase === GamePhase.Battle ? 'BATTLE STATIONS' : 'SIMULATION ENDED'}
             </h1>
             {streak && <div className="ml-2 flex items-center text-orange-500 font-bold animate-pulse"><Flame size={16} className="mr-1"/> STREAK!</div>}
             {(mode === GameMode.OnlineMultiplayer || mode === GameMode.CustomMatch) && (
                 <div className="ml-2 px-2 py-0.5 bg-violet-900/50 border border-violet-500/50 rounded text-violet-400 text-xs font-mono flex items-center">
                    <Globe size={12} className="mr-1" /> {mode === GameMode.CustomMatch ? 'CUSTOM' : 'RANKED'}
                 </div>
             )}
             {debugMode && <div className="ml-2 px-2 py-0.5 bg-red-900/50 border border-red-500/50 rounded text-red-400 text-xs font-mono flex items-center"><Bug size={12} className="mr-1"/> DEBUG</div>}
          </div>
          {/* Mobile visible info */}
          <div className="flex flex-col items-end text-[10px] sm:text-sm text-slate-400 font-mono leading-tight">
            <span>TURN: <span className="text-white font-bold">{roundNumber}</span></span>
            <span>CMDR: <span className="text-white font-bold">{currentPlayer.name}</span></span>
          </div>
        </div>
      </header>

      {/* Main Battle Area */}
      <main className="flex-1 overflow-y-auto p-4 lg:p-8 flex flex-col lg:flex-row items-center justify-center gap-8 lg:gap-16">
        
        {/* Mission Log (Top on Mobile, Center on Desktop) */}
        <div className={`w-full max-w-md lg:w-80 bg-slate-900/80 border border-slate-700 rounded-lg flex flex-col shadow-inner overflow-hidden order-1 lg:order-2 shrink-0 transition-all duration-300 ${isLogCollapsed ? 'h-24 lg:h-[400px]' : 'h-64 lg:h-[400px]'}`}>
          <div className="text-xs font-bold text-slate-500 uppercase tracking-widest p-2 border-b border-slate-700 flex justify-between items-center bg-slate-900">
            <span>Mission Log</span>
            <div className="flex items-center gap-2">
                <span className="text-emerald-500 animate-pulse hidden lg:block">LIVE FEED</span>
                {/* Mobile Toggle */}
                <button onClick={() => setIsLogCollapsed(!isLogCollapsed)} className="lg:hidden p-1 hover:bg-slate-800 rounded text-slate-400">
                    {isLogCollapsed ? <ChevronDown size={14}/> : <ChevronUp size={14}/>}
                </button>
            </div>
          </div>
          <div 
             className="flex-1 overflow-y-auto space-y-2 p-2 font-mono text-xs md:text-sm"
             ref={logContainerRef}
          >
            {gameLog.map((log, i) => (
              <div key={i} className={`p-2 rounded border-l-2 ${log.message.includes('HIT') ? 'border-red-500 bg-red-500/5 text-red-200' : log.message.includes('AI') || log.message.includes('Chat') ? 'border-yellow-500 bg-yellow-500/5 text-yellow-200' : 'border-blue-500 bg-blue-500/5 text-blue-200'}`}>
                <span className="opacity-50 mr-2">{log.timestamp}</span>
                {log.message}
              </div>
            ))}
          </div>
        </div>

        {/* Boards Container */}
        
        {/* Opponent's Board (Target) - The enemy grid from viewer's perspective */}
        <div className={`flex flex-col items-center space-y-4 order-2 lg:order-1 ${!showStatusOnMobile ? 'flex' : 'hidden lg:flex'}`}>
           <Board 
             title="RADAR (TARGET)"
             grid={enemyPlayer.viewGrid} 
             onCellClick={handleFire}
             interactive={isBoardInteractive}
             ships={targetShips} 
             fleetStatus={enemyPlayer.ships} // Show enemy ships in footer (Status)
             activeBorder={turn === 0 ? 'green' : undefined} // Green blink if Player's Turn
           />
           <div className="text-center h-6">
             {aiThinking && (
               <div className="flex items-center justify-center space-x-2 text-yellow-500 font-mono text-sm animate-pulse">
                 <Loader2 size={16} className="animate-spin" />
                 <span>ENEMY COMPUTING...</span>
               </div>
             )}
             {turnProcessing && !aiThinking && (
               <div className="flex items-center justify-center space-x-2 text-blue-500 font-mono text-sm animate-pulse">
                 <span>ASSESSING DAMAGE...</span>
               </div>
             )}
           </div>
        </div>

        {/* Player's Board (Status) - The viewer's grid OR Enemy Intel if Debug+AI Turn */}
        <div className={`flex flex-col items-center space-y-4 order-3 lg:order-3 ${showStatusOnMobile ? 'flex' : 'hidden lg:flex'} opacity-100 lg:opacity-90 lg:scale-100`}>
           <Board 
             title="FLEET STATUS"
             grid={viewingPlayer.grid} 
             onCellClick={() => {}}
             interactive={false}
             ships={viewingPlayer.ships} 
             fleetStatus={viewingPlayer.ships} // Show relevant ships in footer
             activeBorder={turn === 1 ? 'red' : undefined} // Red blink if AI Turn
           />
        </div>

      </main>
    </div>
  );
};

export default App;