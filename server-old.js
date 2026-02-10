

const { Server } = require("socket.io");

// Allow configuration via environment variable, default to 3021
const PORT = process.env.PORT || 3021;

const io = new Server(PORT, {
    cors: {
        // Allow connections from your deployed app and local development
        origin: ["https://ohmcodes.com", "https://gemini-battleship-command-779476164321.us-west1.run.app", "http://localhost:3000", "http://localhost:3021"],
        methods: ["GET", "POST"],
        credentials: true
    }
});

let waitingPlayer = null;
const games = {};

console.log(`Battleship Server active on port ${PORT}`);

io.on("connection", (socket) => {
    console.log("User connected", socket.id);

    // 1. Matchmaking
    socket.on("find_match", ({ name, rank }) => {
        if (waitingPlayer && waitingPlayer.id !== socket.id) {
            // Match found!
            const roomId = `game_${waitingPlayer.id}_${socket.id}`;
            const p1 = waitingPlayer;
            const p2 = socket;

            p1.join(roomId);
            p2.join(roomId);

            // Associate room ID with sockets for disconnect handling
            p1.data.roomId = roomId;
            p2.data.roomId = roomId;
            p2.data.name = name; // Ensure p2 name is set

            // Initialize Server Game State
            // IMPORTANT: We store ships here. 'hits' tracks how many times a specific ship has been hit.
            games[roomId] = {
                p1: { id: p1.id, name: p1.data.name, ships: [], ready: false },
                p2: { id: p2.id, name: p2.data.name, ships: [], ready: false },
                turn: null // Set after initiative
            };

            // Send explicit match found events with correct opponent names
            io.to(p1.id).emit("match_found", { roomId, opponentName: p2.data.name });
            io.to(p2.id).emit("match_found", { roomId, opponentName: p1.data.name });
            
            waitingPlayer = null;
            console.log(`Match started: ${roomId}`);
        } else {
            // Queue player
            socket.data = { name, rank };
            waitingPlayer = socket;
            console.log(`Player queued: ${name}`);
        }
    });

    // 1.5 Custom Match Logic
    socket.on("join_custom_room", ({ roomId, name }) => {
        const internalRoomId = `custom_${roomId}`;
        const room = io.sockets.adapter.rooms.get(internalRoomId);
        const size = room ? room.size : 0;

        if (size === 0) {
            // Host logic
            socket.join(internalRoomId);
            socket.data.name = name;
            socket.data.roomId = internalRoomId;
            
            // Initialize game container
            games[internalRoomId] = {
                p1: { id: socket.id, name: name, ships: [], ready: false },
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
                game.p2 = { id: socket.id, name: name, ships: [], ready: false };
                
                // Start Match
                io.to(game.p1.id).emit("match_found", { roomId: internalRoomId, opponentName: game.p2.name });
                io.to(game.p2.id).emit("match_found", { roomId: internalRoomId, opponentName: game.p1.name });
                console.log(`Custom match started: ${internalRoomId}`);
            }
        } else {
            socket.emit("room_full");
        }
    });

    // 2. Handle Ship Placement
    socket.on("submit_fleet", ({ roomId, ships }) => {
        const game = games[roomId];
        if (!game) return;

        const playerKey = game.p1.id === socket.id ? 'p1' : 'p2';
        
        // Store ships with hit counters initialized
        game[playerKey].ships = ships.map(s => ({
            ...s,
            hits: 0 // Server-side authority on damage
        }));
        game[playerKey].ready = true;

        console.log(`Fleet submitted for ${playerKey} in ${roomId}. Ships: ${ships.length}`);

        // Notify client to wait
        socket.emit("waiting_for_opponent");

        if (game.p1.ready && game.p2.ready) {
            io.to(roomId).emit("phase_change", { phase: "INITIATIVE" });
            console.log(`Both ready in ${roomId}. Moving to Initiative.`);
        }
    });

    // 3. Handle Initiative
    socket.on("roll_initiative", ({ roomId }) => {
        const game = games[roomId];
        if (!game) return;

        const playerKey = game.p1.id === socket.id ? 'p1' : 'p2';
        
        // Simple D6 roll
        const roll = Math.floor(Math.random() * 6) + 1;
        game[playerKey].roll = roll;

        io.to(roomId).emit("initiative_result", { playerId: socket.id, roll });

        // Check if both rolled
        if (game.p1.roll && game.p2.roll) {
            // Determine winner (Higher roll wins, P1 wins ties for simplicity or re-roll)
            // Logic: P1 wins ties here to prevent stuck state, or implement re-roll logic on client
            const startPlayerId = game.p1.roll >= game.p2.roll ? game.p1.id : game.p2.id;
            
            game.turn = startPlayerId;

            // Delay slightly for dramatic effect on client
            setTimeout(() => {
                io.to(roomId).emit("battle_start", { startPlayerId });
            }, 2000);
        }
    });

    // 4. Handle Shooting - CRITICAL FIX
    socket.on("fire_shot", ({ roomId, row, col }) => {
        const game = games[roomId];
        if (!game) return;
        
        // Verify it is this socket's turn
        if (game.turn !== socket.id) {
            console.log(`Out of turn fire attempt by ${socket.id} in ${roomId}`);
            return;
        }

        const opponentKey = game.p1.id === socket.id ? 'p2' : 'p1';
        const opponent = game[opponentKey];

        let isHit = false;
        let shipSunk = null;

        // GEOMETRY CHECK: Iterate opponent ships to see if (row, col) hits any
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
                    shipSunk = ship; // Pass the whole ship object so client knows which one sunk
                }
                break; // Stop checking other ships (no overlap allowed)
            }
        }

        // Check Game Over condition
        const allSunk = opponent.ships.every(s => s.hits >= s.size);

        // Turn Logic:
        // Rule: Hit = Streak (keep turn). Miss = Switch turn.
        if (!isHit) {
            game.turn = opponent.id;
        } 
        // If isHit, game.turn remains socket.id

        io.to(roomId).emit("shot_result", {
            shooterId: socket.id,
            row, 
            col,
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
        if (waitingPlayer && waitingPlayer.id === socket.id) {
            waitingPlayer = null;
        }
        
        const roomId = socket.data.roomId;
        if (roomId && games[roomId]) {
            io.to(roomId).emit("opponent_disconnected");
            delete games[roomId];
            console.log(`Game ${roomId} terminated: Player disconnected`);
        }
    });
});