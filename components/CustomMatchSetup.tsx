
import React, { useState, useEffect, useRef } from 'react';
import { Wifi, Copy, XCircle, RefreshCw, Check, ArrowRight, Smartphone, Link, Camera, Shuffle } from 'lucide-react';
import { soundService } from '../services/soundService';
import { socketService } from '../services/socketService';

// Declare Html5QrcodeScanner as it is loaded via script tag
declare const Html5QrcodeScanner: any;

interface CustomMatchSetupProps {
  initialCode?: string | null;
  onMatchFound: (opponentName: string, localName: string, rank: string, roomId: string) => void;
  onCancel: () => void;
}

const CustomMatchSetup: React.FC<CustomMatchSetupProps> = ({ initialCode, onMatchFound, onCancel }) => {
  const [mode, setMode] = useState<'HOST' | 'JOIN'>(initialCode ? 'JOIN' : 'HOST');
  const [roomCode, setRoomCode] = useState<string>(initialCode || '');
  const [status, setStatus] = useState<'idle' | 'connecting' | 'waiting' | 'found' | 'error'>(initialCode ? 'connecting' : 'idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  
  const [inputWidth, setInputWidth] = useState('150px');
  const hiddenSpanRef = useRef<HTMLSpanElement>(null);
  const connectionInProgress = useRef<boolean>(false);

  // Update input width based on placeholder
  useEffect(() => {
    if (hiddenSpanRef.current) {
      const width = hiddenSpanRef.current.offsetWidth;
      setInputWidth(`${width + 32}px`); // Add padding (p-4 = 16px each side)
    }
  }, []);

  // Generate a random code helper
  const generateCode = () => Math.random().toString(36).substring(2, 6).toUpperCase();

  // Generate a random code on mount if hosting and no code exists
  useEffect(() => {
    if (mode === 'HOST' && !roomCode) {
        setRoomCode(generateCode());
    }
  }, [mode]);

  const initiateConnection = async () => {
      if (connectionInProgress.current) return;
      connectionInProgress.current = true;
      setStatus('connecting');
      setLogs(prev => [...prev, "Initializing Secure Uplink..."]);

      const randomId = Math.floor(Math.random() * 9000) + 1000;
      const name = mode === 'HOST' ? `Host_${randomId}` : `Guest_${randomId}`;
      
      try {
          const socket = await socketService.connect();

          const onConnect = () => {
              setLogs(prev => [...prev, "Connected to Server. Authenticating..."]);
              socketService.joinCustomRoom(roomCode, name);
              
              if (mode === 'JOIN') {
                 setLogs(prev => [...prev, `Attempting to join Channel: ${roomCode}`]);
              } else {
                 setLogs(prev => [...prev, `Creating Channel: ${roomCode}`]);
              }
              connectionInProgress.current = false;
          };

          // Since we awaited connect, socket should be connected
          onConnect();
      } catch (error) {
          setStatus('error');
          setLogs(prev => [...prev, "Network Error: Uplink Failed."]);
          connectionInProgress.current = false;
      }
  };

  // Handle Join on Mount if code exists (Deep Link)
  useEffect(() => {
    if (initialCode && mode === 'JOIN' && status === 'connecting') {
        initiateConnection();
    }
  }, [initialCode]);

  // Main Socket Event Listeners
  useEffect(() => {
    const handleRoomCreated = ({ roomId }: { roomId: string }) => {
        setStatus('waiting');
        setLogs(prev => [...prev, `Channel ${roomId} secured. Waiting for opponent...`]);
        soundService.playPlacement();
        connectionInProgress.current = false;
    };

    const handleRoomFull = () => {
        setStatus('error');
        setLogs(prev => [...prev, `ERROR: Channel ${roomCode} is full or invalid.`]);
        soundService.playSplash(); 
        connectionInProgress.current = false;
    };

    const handleMatchFound = (data: { roomId: string, opponentName: string }) => {
        setLogs(prev => [...prev, `Uplink Established: ${data.opponentName}`]);
        setStatus('found');
        soundService.playVictory();
        connectionInProgress.current = false;
        
        // Generate local player name based on host/guest status
        const randomId = Math.floor(Math.random() * 9000) + 1000;
        const localName = mode === 'HOST' ? `HOST_${randomId}` : `GUEST_${randomId}`;
        
        setTimeout(() => {
            onMatchFound(data.opponentName, localName, "Custom", data.roomId);
        }, 1500);
    };

    const handleConnectError = () => {
        setStatus('error');
        setLogs(prev => [...prev, "Network Error: Uplink Failed."]);
        connectionInProgress.current = false;
    };
    
    const handleDisconnect = () => {
         // Only treat as error if we were connecting or waiting. 
         // If we found a match, the app logic takes over in onMatchFound timeout.
         if (status === 'connecting' || status === 'waiting') {
             setStatus('error');
             setLogs(prev => [...prev, "Disconnected from server."]);
             connectionInProgress.current = false;
         }
    };

    socketService.on('room_created', handleRoomCreated);
    socketService.on('room_full', handleRoomFull);
    socketService.on('match_found', handleMatchFound);
    socketService.on('connect_error', handleConnectError);
    socketService.on('disconnect', handleDisconnect);

    return () => {
        socketService.off('room_created');
        socketService.off('room_full');
        socketService.off('match_found');
        socketService.off('connect_error');
        socketService.off('disconnect');
        // Also ensure we remove the connect listener if it was added manually in initiateConnection
        // Since we can't easily reference the specific anonymous function, we rely on socketService.off which might be generic
        socketService.off('connect'); 
    };
  }, [onMatchFound, status, roomCode]); // Added roomCode/status to dependencies for safety

  // Scanner Logic
  useEffect(() => {
      if (showScanner) {
          const scanner = new Html5QrcodeScanner(
              "qr-reader",
              { fps: 10, qrbox: { width: 250, height: 250 } },
              false
          );
          
          scanner.render((decodedText: string) => {
               let code = decodedText;
               try {
                   const url = new URL(decodedText);
                   const p = url.searchParams.get('room');
                   if (p) code = p;
               } catch(e) {}
               
               setRoomCode(code.toUpperCase().slice(0, 4));
               setShowScanner(false);
               scanner.clear().catch(console.error);
               soundService.playPlacement();
               
               // Optional: Auto-connect after scan
               // initiateConnection(); // Can't call directly inside effect easily without refactoring or adding dependency
          }, (error: any) => {
              // ignore scan errors
          });

          return () => {
              scanner.clear().catch((err: any) => console.error("Failed to clear scanner", err));
          };
      }
  }, [showScanner]);

  const handleHost = () => {
      initiateConnection();
  };

  const handleJoin = () => {
      if (!roomCode) return;
      initiateConnection();
  };

  const handleRandomize = () => {
      setRoomCode(generateCode());
      soundService.playClick();
  };

  const shareUrl = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;

  const copyToClipboard = () => {
      navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      soundService.playClick();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-center p-4">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-slate-900 via-slate-950 to-black opacity-80" />
        
        <div className="relative z-10 w-full max-w-lg bg-slate-900 border border-slate-700 rounded-2xl p-6 shadow-2xl flex flex-col items-center overflow-hidden min-h-[500px]">
            
            {/* Header */}
            <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2 tracking-widest uppercase">
                <Link size={24} className="text-blue-500" />
                Custom Uplink
            </h2>

            {/* Mode Switcher */}
            {status === 'idle' && (
                <div className="flex w-full bg-slate-950 p-1 rounded-lg mb-6 border border-slate-800">
                    <button 
                        onClick={() => { setMode('HOST'); soundService.playClick(); }}
                        className={`flex-1 py-2 text-sm font-bold uppercase rounded transition-all ${mode === 'HOST' ? 'bg-slate-800 text-blue-400 shadow' : 'text-slate-500 hover:text-white'}`}
                    >
                        Host
                    </button>
                    <button 
                         onClick={() => { setMode('JOIN'); soundService.playClick(); setRoomCode(''); }}
                         className={`flex-1 py-2 text-sm font-bold uppercase rounded transition-all ${mode === 'JOIN' ? 'bg-slate-800 text-emerald-400 shadow' : 'text-slate-500 hover:text-white'}`}
                    >
                        Join
                    </button>
                </div>
            )}

            {/* Content Area */}
            <div className="w-full mb-6 flex-1 flex flex-col">
                
                {/* HOST MODE */}
                {mode === 'HOST' && (
                    <div className="flex flex-col items-center space-y-6 w-full">
                         {status === 'idle' ? (
                             <div className="text-center space-y-6 w-full">
                                 <p className="text-slate-400 text-sm">Generate a secure frequency for your match.</p>
                                 
                                 <div className="flex items-center justify-center gap-2">
                                     <div className="text-4xl font-mono font-bold text-blue-400 tracking-[0.5em] bg-slate-950 px-6 py-4 rounded border border-blue-500/30">
                                         {roomCode}
                                     </div>
                                     <button 
                                        onClick={handleRandomize}
                                        className="p-4 bg-slate-800 hover:bg-slate-700 rounded border border-slate-600 text-slate-400 hover:text-white transition-colors"
                                        title="Randomize Code"
                                     >
                                         <RefreshCw size={24} />
                                     </button>
                                 </div>

                                 <button 
                                    onClick={handleHost}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg transition-all"
                                 >
                                     INITIALIZE CHANNEL
                                 </button>
                             </div>
                         ) : (
                             <div className="flex flex-col items-center space-y-6 w-full">
                                 {/* Retained Code Display */}
                                 <div className="flex flex-col items-center">
                                     <span className="text-[10px] uppercase text-slate-500 font-bold tracking-widest mb-1">Channel ID</span>
                                     <div className="text-3xl font-mono font-bold text-white tracking-[0.3em] bg-slate-950 px-4 py-2 rounded border border-slate-800">
                                         {roomCode}
                                     </div>
                                 </div>

                                 <div className="relative p-2 bg-white rounded-lg shadow-[0_0_20px_rgba(59,130,246,0.2)]">
                                    <img 
                                        src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(shareUrl)}&color=000000&bgcolor=FFFFFF`} 
                                        alt="Room QR" 
                                        className="w-40 h-40"
                                    />
                                    <div className="absolute inset-0 border-2 border-blue-500/30 rounded-lg animate-pulse pointer-events-none" />
                                 </div>
                                 
                                 <div className="w-full flex gap-2">
                                    <input 
                                        readOnly 
                                        value={shareUrl} 
                                        className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs text-slate-300 font-mono"
                                    />
                                    <button onClick={copyToClipboard} className="px-3 bg-slate-800 hover:bg-slate-700 rounded border border-slate-600 text-white">
                                        {copied ? <Check size={16} className="text-green-500"/> : <Copy size={16}/>}
                                    </button>
                                 </div>

                                 <div className="flex items-center gap-2 text-blue-400 font-mono text-sm animate-pulse">
                                     <Wifi size={16} /> WAITING FOR OPPONENT...
                                 </div>
                             </div>
                         )}
                    </div>
                )}

                {/* JOIN MODE */}
                {mode === 'JOIN' && (
                    <div className="flex flex-col items-center space-y-6 w-full">
                        {status === 'connecting' ? (
                             <div className="flex flex-col items-center justify-center py-8 space-y-4 flex-1">
                                 <RefreshCw size={48} className="text-emerald-500 animate-spin" />
                                 <p className="text-emerald-400 font-mono">ESTABLISHING CONNECTION...</p>
                             </div>
                        ) : showScanner ? (
                             <div className="w-full flex flex-col items-center space-y-4">
                                 <div id="qr-reader" className="w-full h-64 bg-slate-950 border border-slate-700 rounded overflow-hidden"></div>
                                 <button 
                                    onClick={() => setShowScanner(false)}
                                    className="text-slate-400 hover:text-white text-sm underline"
                                 >
                                     Cancel Scan
                                 </button>
                             </div>
                        ) : (
                          
                             <div className="w-full space-y-6">
                                 <p className="text-slate-400 text-sm text-center">Enter the commander's channel code.</p>
                                 
                                 <div className="flex gap-2 items-center justify-center">
                                     <input 
                                         value={roomCode}
                                         onChange={(e) => setRoomCode(e.target.value.toUpperCase().slice(0, 4))}
                                         placeholder="CODE"
                                         className="flex-none text-center text-3xl font-mono font-bold bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded p-4 text-white uppercase tracking-[0.5em] focus:outline-none transition-colors"
                                         style={{ width: inputWidth }}
                                     />
                                     <span
                                       ref={hiddenSpanRef}
                                       className="absolute opacity-0 -top-full text-3xl font-mono font-bold uppercase tracking-[0.5em]"
                                       style={{ whiteSpace: 'pre' }}
                                     >
                                       CODE
                                     </span>
                                     <button 
                                        onClick={() => setShowScanner(true)}
                                        className="px-4 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-slate-400 hover:text-white transition-colors flex flex-col items-center justify-center gap-1"
                                        title="Scan QR Code"
                                     >
                                         <Camera size={24} />
                                         <span className="text-[10px] font-bold">SCAN</span>
                                     </button>
                                 </div>

                                 <button 
                                    onClick={handleJoin}
                                    disabled={roomCode.length < 4}
                                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-lg transition-all flex items-center justify-center gap-2"
                                 >
                                     CONNECT <ArrowRight size={18} />
                                 </button>
                             </div>
                        )}
                    </div>
                )}

            </div>

            {/* Status Log */}
            <div className="w-full bg-slate-950 rounded p-2 h-24 overflow-hidden border border-slate-800 font-mono text-[10px] text-slate-500 flex flex-col justify-end shrink-0">
                {logs.map((log, i) => (
                    <div key={i} className="whitespace-nowrap overflow-hidden text-ellipsis">
                        {`> ${log}`}
                    </div>
                ))}
            </div>

            <button 
                onClick={() => { socketService.disconnect(); onCancel(); }}
                className="mt-4 text-slate-500 hover:text-white text-sm font-bold flex items-center gap-2 uppercase tracking-wider"
            >
                <XCircle size={16} /> Abort
            </button>

        </div>
    </div>
  );
};

export default CustomMatchSetup;
