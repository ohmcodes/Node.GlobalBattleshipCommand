

import { io, Socket } from 'socket.io-client';
import { ShipInstance } from '../types';

// Updated to new secure domain
const SERVER_URL = 'https://bsc.ohmcodes.com';

class SocketService {
  public socket: Socket | null = null;

  connect() {
    if (this.socket && !this.socket.connected) {
        this.socket.close();
        this.socket = null;
    }

    if (!this.socket) {
      console.log('[SocketService] Establishing new socket connection to', SERVER_URL);
      this.socket = io(SERVER_URL, {
        autoConnect: false,
        reconnection: true,
        // Force WebSocket transport.
        // This bypasses the default HTTP polling which is failing due to CORS.
        transports: ['websocket'] 
      });
    }

    if (!this.socket.connected) {
      this.socket.connect();
    }
    return this.socket;
  }

  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }

  findMatch(name: string, rank: string) {
    this.socket?.emit('find_match', { name, rank });
  }

  joinCustomRoom(roomId: string, name: string) {
    this.socket?.emit('join_custom_room', { roomId, name });
  }

  submitFleet(roomId: string, ships: ShipInstance[]) {
    // Sanitize payload: Backend likely expects a strict DTO without client-side state like 'hits' or 'sunk'
    // or checks for exact property matches.
    const cleanShips = ships.map(s => ({
        id: s.id,
        name: s.name,
        size: s.size,
        startRow: s.startRow,
        startCol: s.startCol,
        orientation: s.orientation
    }));
    
    console.log('[Socket] Submitting fleet:', { roomId, shipCount: cleanShips.length });
    this.socket?.emit('submit_fleet', { roomId, ships: cleanShips });
  }

  rollInitiative(roomId: string) {
    this.socket?.emit('roll_initiative', { roomId });
  }

  fireShot(roomId: string, row: number, col: number) {
    this.socket?.emit('fire_shot', { roomId, row, col });
  }

  on(event: string, callback: (data: any) => void) {
    this.socket?.on(event, callback);
  }

  off(event: string) {
    this.socket?.off(event);
  }
}

export const socketService = new SocketService();