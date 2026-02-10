
import { Server, Socket } from "socket.io";

// Allow configuration via environment variable, default to 3021
const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3021;

interface PlayerData {
  name: string;
  rank: string;
  roomId?: string;
}

interface Ship {
  id: string;
  name: string;
  size: number;
  startRow: number;
  startCol: number;
  orientation: 'horizontal' | 'vertical';
  hits: number;
  sunk: boolean;
}

interface Player {
  id: string;
  name: string;
  ships: Ship[]; 
  grid: any[]; // Not strictly needed on server if we use ship geometry, but kept for interface compat
  ready: boolean;
  socket: Socket;
  data?: PlayerData;
  roll?: number; // For initiative
}

interface GameState {
  p1: Player;
  p2: Player | null;
  turn: string | null;
}

const io = new Server(PORT, {
  cors: {
    origin: ["https://ohmcodes.com", "https://gemini-battleship-command-779476164321.us-west1.run.app", "http://localhost:3000", "http://localhost:3021"], 
    methods: ["GET", "POST"],
    credentials: true
  }
});

let waitingPlayer: Socket | null = null;
const games: { [roomId: string]: GameState } = {};

console.log(`Battleship Server active on port ${PORT}`);

io.on("connection", (socket: Socket) => {
  console.log("User connected", socket.id);

  // 1. Matchmaking
  socket.on("find_match", ({ name, rank }: PlayerData) => {
    // Avoid matching with self if user opens two tabs and disconnects weirdly
    if (waitingPlayer && waitingPlayer.id !== socket.id) {
      // Match found!
      const roomId = `game_${waitingPlayer.id}_${socket.id}`;
      const p1 = waitingPlayer;
      const p2 = socket;

      p1.join(roomId);
      p2.join(roomId);

      // Store room ID for disconnect handling
      if (p1.data) p1.data.roomId = roomId;
      socket.data.roomId = roomId;

      // Initialize Server Game State
      games[roomId] = {
        p1: { 
            id: p1.id, 
            name: (p1.data as PlayerData).name, 
            ships: [], 
            grid: [], 
            ready: false, 
            socket: p1 
        },
        p2: { 
            id: p2.id, 
            name: name, 
            ships: [], 
            grid: [], 
            ready: false, 
            socket: p2 
        },
        turn: null 
      };

      // Notify P1 with P2's name
      io.to(p1.id).emit("match_found", {
        roomId,
        opponentName: name 
      });

      // Notify P2 with P1's name
      io.to(p2.id).emit("match_found", {
        roomId,
        opponentName: (p1.data as PlayerData).name
      });
      
      waitingPlayer = null;   
      console.log(`Match started: ${roomId}`);
    } else {
      socket.data = { name, rank };
      waitingPlayer = socket;
      console.log(`Player queued: ${name}`);
    }
  });

  // 1.5 Custom Match Logic
  socket.on("join_custom_room", ({ roomId, name }: { roomId: string, name: string }) => {
    const internalRoomId = `custom_${roomId}`;
    const room = io.sockets.adapter.rooms.get(internalRoomId);
    const size = room ? room.size : 0;

    if (size === 0) {
        // Host logic
        socket.join(internalRoomId);
        socket.data.name = name;
        socket.data.roomId = internalRoomId;
        
        // Initialize game container with null P2
        games[internalRoomId] = {
            p1: { 
                id: socket.id, 
                name: name, 
                ships: [], 
                grid: [], 
                ready: false, 
                socket: socket 
            },
            p2: null,
            turn: null
        };
        
        socket.emit("room_created", { roomId });
        console.log(`Custom room created: ${internalRoomId} by ${name}`);
    } else if (size === 1) {
        // Join logic
        socket.join(internalRoomId);
        socket.data.name = name;
        socket.data.roomId = internalRoomId;
        
        const game = games[internalRoomId];
        if (game) {
            game.p2 = { 
                id: socket.id, 
                name: name, 
                ships: [], 
                grid: [], 
                ready: false, 
                socket: socket 
            };
            
            // Start Match - Sync names explicitly
            io.to(game.p1.id).emit("match_found", { roomId: internalRoomId, opponentName: game.p2.name });
            io.to(game.p2.id).emit("match_found", { roomId: internalRoomId, opponentName: game.p1.name });
            console.log(`Custom match started: ${internalRoomId}`);
        }
    } else {
        socket.emit("room_full");
    }
  });

  // 2. Handle Ship Placement
  socket.on("submit_fleet", ({ roomId, ships }: { roomId: string; ships: any[] }) => {
    const game = games[roomId];
    if (!game) return;

    const playerKey = game.p1.id === socket.id ? 'p1' : 'p2';
    const player = game[playerKey];

    if (!player) return;
    
    // Validate and Store Ships with 0 hits
    const cleanShips: Ship[] = ships.map(s => ({
        id: s.id,
        name: s.name,
        size: s.size,
        startRow: s.startRow,
        startCol: s.startCol,
        orientation: s.orientation,
        hits: 0,
        sunk: false
    }));

    player.ships = cleanShips;
    player.ready = true;

    console.log(`Fleet submitted for ${playerKey} in ${roomId}. Ships: ${cleanShips.length}`);

    // Notify client to wait
    socket.emit("waiting_for_opponent");

    // Check if both are ready (handle potential nullable p2)
    if (game.p1.ready && game.p2?.ready) {
      io.to(roomId).emit("phase_change", { phase: "INITIATIVE" });
      console.log(`Both ready in ${roomId}. Moving to Initiative.`);
    }
  });

  // 3. Handle Initiative
  socket.on("roll_initiative", ({ roomId }: { roomId: string }) => {
    const game = games[roomId];
    if (!game) return;

    const playerKey = game.p1.id === socket.id ? 'p1' : 'p2';
    const player = game[playerKey];
    if (!player) return;

    const roll = Math.floor(Math.random() * 6) + 1;
    player.roll = roll;


    io.to(roomId).emit("initiative_result", { playerId: socket.id, roll });

    // Check if both rolled
    if (game.p1.roll && game.p2?.roll) {
      // Determine winner
      const startPlayerId = game.p1.roll >= game.p2.roll ? game.p1.id : game.p2.id;
      game.turn = startPlayerId;

      // Delay slightly for dramatic effect
      setTimeout(() => {
        io.to(roomId).emit("battle_start", { startPlayerId });
      }, 2000);
    }
  });

  // 4. Handle Shooting
  socket.on("fire_shot", ({ roomId, row, col }: { roomId: string; row: number; col: number }) => {
    const game = games[roomId];
    if (!game) return;
    
    // Verify it is this socket's turn
    if (game.turn !== socket.id) {
        console.log(`Out of turn fire attempt by ${socket.id} in ${roomId}`);
        return;
    }

    const opponentKey = game.p1.id === socket.id ? 'p2' : 'p1';
    const opponent = game[opponentKey];

    // Safety check if p2 dropped or null
    if (!opponent) return;

    let isHit = false;
    let shipSunk: Ship | null = null;

    // Check against opponent ships
    for (const ship of opponent.ships) {
        const { startRow, startCol, size, orientation } = ship;
        let hitThisShip = false;

        if (orientation === 'horizontal') {
            // Horizontal: row matches, col is within [start, start + size)
            if (row === startRow && col >= startCol && col < startCol + size) {
                hitThisShip = true;
            }
        } else {
            // Vertical: col matches, row is within [start, start + size)
            if (col === startCol && row >= startRow && row < startRow + size) {
                hitThisShip = true;
            }
        }

        if (hitThisShip) {
            isHit = true;
            ship.hits = (ship.hits || 0) + 1;
            console.log(`Hit on ${ship.name}! Damage: ${ship.hits}/${size}`);

            if (ship.hits >= size) {
                ship.sunk = true;
                shipSunk = ship;
            }
            break; // No overlapping ships allowed
        }
    }

    // Check Game Over condition
    const allSunk = opponent.ships.every(s => s.hits >= s.size);

    // Switch turn logic: Miss = Switch. Hit = Keep turn (Streak).
    if (!isHit) {
        game.turn = opponent.id;
    }

    io.to(roomId).emit("shot_result", {
      shooterId: socket.id,
      row, col,
      isHit,
      shipSunk,
      gameOver: allSunk
    });
    
    if (allSunk) {
        console.log(`Game Over in ${roomId}. Winner: ${socket.id}`);
    }
  });
  
  socket.on("disconnect", () => {
      console.log("User disconnected", socket.id);
      if (waitingPlayer && waitingPlayer.id === socket.id) waitingPlayer = null;
      
      const roomId = socket.data?.roomId;
      if (roomId && games[roomId]) {
          io.to(roomId).emit("opponent_disconnected");
          delete games[roomId];
          console.log(`Game ${roomId} terminated: Player disconnected`);
      }
      /*
      if (waitingPlayer && waitingPlayer.id === socket.id) {
          waitingPlayer = null;
          console.log("Waiting player disconnected");
      }

      // Handle active game disconnects
      for (const [roomId, game] of Object.entries(games)) {
          if (game.p1.id === socket.id || game.p2.id === socket.id) {
              const opponent = game.p1.id === socket.id ? game.p2 : game.p1;
              console.log(`Player ${socket.id} disconnected from game ${roomId}. Notifying opponent ${opponent.id}`);

              // Notify the remaining player
              opponent.socket.emit("opponent_disconnected", {
                  message: "Your opponent has disconnected. Game ended."
              });

              // Clean up the game
              delete games[roomId];
              break; // Assuming a player is only in one game
          }
      }
      */
  });
});
