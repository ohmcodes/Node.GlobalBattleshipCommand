
import React, { useState, useEffect } from 'react';
import { Wifi, Search, XCircle, User, Globe, ShieldAlert, AlertTriangle, RefreshCw, Lock } from 'lucide-react';
import { soundService } from '../services/soundService';
import { socketService } from '../services/socketService';

interface OnlineMatchmakingProps {
  onMatchFound: (opponentName: string, rank: string, roomId: string) => void;
  onCancel: () => void;
}

const OnlineMatchmaking: React.FC<OnlineMatchmakingProps> = ({ onMatchFound, onCancel }) => {
  const [logs, setLogs] = useState<string[]>([]);
  const [status, setStatus] = useState<'searching' | 'found' | 'error'>('searching');
  const [foundOpponent, setFoundOpponent] = useState<{name: string, rank: string} | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const randomId = Math.floor(Math.random() * 9000) + 1000;
    const localPlayerName = `Cmdr_${randomId}`;
    
    // Connect
    socketService.connect();

    const addLog = (msg: string) => setLogs(prev => [...prev, msg]);

    if (retryCount === 0) {
        addLog(`Initializing secure connection...`);
        addLog(`Target: https://bsc.ohmcodes.com`); 
        addLog(`Transport: WebSocket (Forced)`);
    } else {
        addLog(`Retrying connection (Attempt ${retryCount + 1})...`);
    }
    
    socketService.on('connect', () => {
        setStatus('searching');
        addLog("SECURE CONNECTION ESTABLISHED.");
        addLog("Sending matchmaking request...");
        socketService.findMatch(localPlayerName, "Cadet"); 
    });

    socketService.on('connect_error', (err: any) => {
        console.error("Socket Connection Error:", err);
        const msg = err.message || "Unknown Error";
        
        addLog(`CONNECTION FAILED: ${msg}`);
        
        // Diagnostic Logging for common issues
        if (msg === 'websocket error' || msg === 'xhr poll error') {
            addLog("DIAGNOSTIC: CORS or Network Block");
            addLog("Check backend 'cors' config allows this origin.");
        }
        
        setStatus('error');
    });

    socketService.on('match_found', (data: { roomId: string, opponentName: string }) => {
        addLog("MATCH FOUND!");
        setStatus('found');
        setFoundOpponent({ name: data.opponentName, rank: "Unknown" }); 
        soundService.playPlacement();
        
        setTimeout(() => {
            onMatchFound(data.opponentName, "Unknown", data.roomId);
        }, 2000);
    });

    const radarInterval = setInterval(() => {
        if (status === 'searching') {
            soundService.playRotate();
        }
    }, 2000);

    return () => {
      clearInterval(radarInterval);
      socketService.off('connect');
      socketService.off('connect_error');
      socketService.off('match_found');
    };
  }, [onMatchFound, retryCount]);

  const handleRetry = () => {
      setStatus('searching');
      setRetryCount(prev => prev + 1);
      socketService.disconnect();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(15,23,42,0.9)_1px,transparent_1px),linear-gradient(90deg,rgba(15,23,42,0.9)_1px,transparent_1px)] bg-[size:40px_40px] opacity-20 pointer-events-none" />
      
      <div className="relative z-10 w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-8 shadow-2xl flex flex-col items-center overflow-hidden">
        
        <h2 className="text-2xl font-bold text-white mb-6 flex items-center gap-2">
          {status === 'searching' ? 'SEARCHING FOR OPPONENT' : status === 'error' ? 'CONNECTION FAILED' : 'OPPONENT FOUND'}
        </h2>

        <div className="relative w-48 h-48 mb-8 rounded-full overflow-hidden shadow-[0_0_30px_rgba(16,185,129,0.05)] bg-slate-950/50">
           {/* Borders */}
           <div className={`absolute inset-0 rounded-full border-4 z-20 pointer-events-none ${status === 'error' ? 'border-red-500/30' : 'border-emerald-500/30'} ${status === 'searching' ? 'animate-pulse' : ''}`} />
           <div className={`absolute inset-4 rounded-full border z-20 pointer-events-none ${status === 'error' ? 'border-red-500/20' : 'border-emerald-500/20'}`} />
           
           {/* Icon (Centered) */}
           <div className="absolute inset-0 flex items-center justify-center z-30">
              {status === 'searching' ? (
                  <Wifi size={48} className="text-emerald-500 animate-pulse" />
              ) : status === 'error' ? (
                  <AlertTriangle size={48} className="text-red-500" />
              ) : (
                  <Globe size={48} className="text-emerald-400 animate-bounce" />
              )}
           </div>
           
           {/* Radar Sweep Animation (Masked by parent overflow-hidden) */}
           {status === 'searching' && (
             <div className="absolute inset-0 animate-[spin_2s_linear_infinite] z-10 origin-center">
                <div className="w-full h-1/2 bg-gradient-to-t from-emerald-500/40 to-transparent border-b border-emerald-500/60" />
             </div>
           )}
           
           {/* Grid/Background details */}
           <div className="absolute inset-0 z-0">
               <div className="absolute top-1/2 left-0 right-0 h-px bg-emerald-500/10" />
               <div className="absolute left-1/2 top-0 bottom-0 w-px bg-emerald-500/10" />
               <div className="absolute inset-[25%] rounded-full border border-emerald-500/10" />
           </div>
        </div>

        <div className="w-full text-center min-h-[100px] mb-6">
           {status === 'searching' ? (
             <div className="space-y-2">
                <p className="text-emerald-400 font-mono text-sm animate-pulse">Scanning Region: ONLINE...</p>
             </div>
           ) : status === 'error' ? (
             <div className="space-y-2 animate-in slide-in-from-bottom-2">
                <p className="text-red-400 font-mono text-sm font-bold">SERVER UNREACHABLE</p>
                <div className="text-slate-500 text-xs text-left bg-slate-950 p-2 rounded border border-slate-800">
                    <p className="mb-1 font-bold text-slate-400 flex items-center gap-1"><Lock size={10} /> NETWORK STATUS:</p>
                    <p>Could not connect to bsc.ohmcodes.com</p>
                    <ul className="list-disc pl-4 mt-1 space-y-1">
                        <li>Check internet connection</li>
                        <li>Verify server CORS settings</li>
                    </ul>
                </div>
                <button 
                  onClick={handleRetry}
                  className="mt-2 text-emerald-400 hover:text-emerald-300 flex items-center justify-center gap-1 mx-auto text-xs font-bold uppercase"
                >
                    <RefreshCw size={12} /> Retry Connection
                </button>
             </div>
           ) : foundOpponent ? (
             <div className="animate-in zoom-in duration-300 bg-slate-800/50 p-4 rounded-lg border border-emerald-500/30">
                <p className="text-slate-400 text-xs font-bold uppercase tracking-widest mb-1">Target Acquired</p>
                <div className="text-2xl font-bold text-white mb-1">{foundOpponent.name}</div>
                <div className="flex items-center justify-center gap-2 text-yellow-400 text-sm font-mono">
                    <ShieldAlert size={14} />
                    {foundOpponent.rank}
                </div>
             </div>
           ) : null}
        </div>

        <div className="w-full bg-slate-950 rounded p-3 h-32 overflow-hidden border border-slate-800 font-mono text-xs text-emerald-500/80 mb-6 flex flex-col justify-end">
            {logs.map((log, i) => (
                <div key={i} className={`animate-in slide-in-from-left-2 fade-in duration-300 whitespace-nowrap overflow-hidden text-ellipsis ${log.includes('FAIL') || log.includes('Error') ? 'text-red-400' : ''}`}>
                    {`> ${log}`}
                </div>
            ))}
        </div>

        <button 
          onClick={() => {
              soundService.playClick();
              socketService.disconnect();
              onCancel();
          }}
          className="text-red-400 hover:text-red-300 hover:bg-red-900/20 px-6 py-2 rounded-full transition-colors flex items-center gap-2 text-sm font-bold uppercase tracking-wider"
        >
          <XCircle size={16} /> Cancel
        </button>

      </div>
    </div>
  );
};

export default OnlineMatchmaking;
