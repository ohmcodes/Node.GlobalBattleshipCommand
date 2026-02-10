
import React, { useState, useEffect } from 'react';
import { GameMode, Difficulty } from '../types';
import { Users, Cpu, Shield, Skull, Zap, Anchor, Globe, Signal, Play, ChevronRight, HelpCircle, X, Target, Share2, QrCode, Copy, Check, Radio } from 'lucide-react';

interface GameMenuProps {
  onStart: (mode: GameMode, difficulty: Difficulty, debugMode: boolean) => void;
  onFleetSetup: () => void;
}

const SHARE_URL = "https://gemini-battleship-command-779476164321.us-west1.run.app/";

const GameMenu: React.FC<GameMenuProps> = ({ onStart, onFleetSetup }) => {
  const [difficulty, setDifficulty] = useState<Difficulty>(Difficulty.Medium);
  const [debugMode, setDebugMode] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [copied, setCopied] = useState(false);

  // Background Animation State
  const [explosions, setExplosions] = useState<{id: number, top: number, left: number, delay: number}[]>([]);
  const [splashes, setSplashes] = useState<{id: number, top: number, left: number, delay: number}[]>([]);

  useEffect(() => {
    const generateEvents = (count: number) => {
        return Array.from({ length: count }).map((_, i) => ({
            id: i,
            top: Math.random() * 100,
            left: Math.random() * 100,
            delay: Math.random() * 5
        }));
    };
    setExplosions(generateEvents(8));
    setSplashes(generateEvents(12));
  }, []);

  const handleCopyLink = () => {
    navigator.clipboard.writeText(SHARE_URL);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="relative flex flex-col items-center justify-center min-h-[100vh] w-full space-y-8 animate-in fade-in zoom-in duration-500 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/40 backdrop-blur-sm p-8">
      
      {/* --- Battle Simulation Background --- */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none select-none opacity-40">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(16,185,129,0.1)_1px,transparent_1px),linear-gradient(90deg,rgba(16,185,129,0.1)_1px,transparent_1px)] bg-[size:40px_40px] animate-[pan_20s_linear_infinite]" />
        {explosions.map(ex => (
            <div 
                key={`ex-${ex.id}`}
                className="absolute w-12 h-12 bg-red-500/0 rounded-full animate-[explosion_4s_ease-out_infinite]"
                style={{ top: `${ex.top}%`, left: `${ex.left}%`, animationDelay: `${ex.delay}s` }}
            >
                <div className="absolute inset-0 border-2 border-red-500 rounded-full opacity-50 scale-0 animate-[ping_4s_ease-out_infinite]" style={{ animationDelay: `${ex.delay}s` }} />
            </div>
        ))}
        {splashes.map(sp => (
            <div 
                key={`sp-${sp.id}`}
                className="absolute w-8 h-8 border border-slate-500/50 rounded-full animate-[splash_3s_ease-out_infinite]"
                style={{ top: `${sp.top}%`, left: `${sp.left}%`, animationDelay: `${sp.delay}s` }}
            />
        ))}
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-500/5 to-transparent h-[10%] animate-[scan_5s_linear_infinite]" />
      </div>

      {/* --- Header --- */}
      <div className="relative z-10 text-center space-y-2">
        <h1 className="text-5xl md:text-7xl font-bold font-sans text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-emerald-400 tracking-tighter drop-shadow-lg">
          BATTLESHIP
        </h1>
        <p className="text-slate-300 font-mono tracking-widest text-sm md:text-base bg-slate-900/60 px-4 py-1 rounded inline-block border border-slate-700">
          TACTICAL NAVAL WARFARE SIMULATION
        </p>
      </div>

      {/* --- Game Modes Grid --- */}
      <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-3xl px-4">
        
        {/* Single Player Card with Integrated Difficulty */}
        <div 
            onClick={() => onStart(GameMode.SinglePlayer, difficulty, debugMode)}
            className="group relative overflow-hidden p-5 bg-slate-900/80 border border-slate-700 hover:border-emerald-500 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(16,185,129,0.2)] text-left backdrop-blur-md cursor-pointer flex flex-col justify-between h-full"
        >
          <div className="absolute inset-0 bg-gradient-to-r from-emerald-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
          
          <div className="flex items-start space-x-4 relative z-10 mb-4">
            <div className="p-3 rounded-lg bg-emerald-500/20 text-emerald-400 group-hover:scale-110 transition-transform">
              <Cpu size={32} />
            </div>
            <div className="flex-1">
              <h3 className="text-xl font-bold text-white flex items-center justify-between">
                Single Player
                <ChevronRight className="opacity-0 group-hover:opacity-100 transition-opacity text-emerald-500" />
              </h3>
              <p className="text-sm text-slate-400 mt-1">Engage Tactical AI</p>
            </div>
          </div>

          {/* Compact Difficulty Selector Inside Card */}
          <div className="relative z-20 bg-slate-950/50 p-1.5 rounded-lg border border-slate-700/50 flex gap-1" onClick={e => e.stopPropagation()}>
             <button 
                onClick={() => setDifficulty(Difficulty.Easy)}
                className={`flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-all flex items-center justify-center gap-1 ${difficulty === Difficulty.Easy ? 'bg-emerald-600 text-white shadow' : 'text-slate-500 hover:bg-slate-800'}`}
             >
                <Shield size={12} /> Recruit
             </button>
             <button 
                onClick={() => setDifficulty(Difficulty.Medium)}
                className={`flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-all flex items-center justify-center gap-1 ${difficulty === Difficulty.Medium ? 'bg-yellow-600 text-white shadow' : 'text-slate-500 hover:bg-slate-800'}`}
             >
                <Zap size={12} /> Veteran
             </button>
             <button 
                onClick={() => setDifficulty(Difficulty.Hard)}
                className={`flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition-all flex items-center justify-center gap-1 ${difficulty === Difficulty.Hard ? 'bg-red-600 text-white shadow' : 'text-slate-500 hover:bg-slate-800'}`}
             >
                <Skull size={12} /> Admiral
             </button>
          </div>
        </div>

        <div className="flex flex-col gap-4">
            {/* Online Multiplayer */}
            <div className="grid grid-cols-2 gap-4">
                <button
                onClick={() => onStart(GameMode.OnlineMultiplayer, difficulty, debugMode)}
                className="group relative overflow-hidden p-4 bg-slate-900/80 border border-slate-700 hover:border-violet-500 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(139,92,246,0.2)] text-left backdrop-blur-md"
                >
                    <div className="absolute inset-0 bg-gradient-to-r from-violet-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="flex flex-col items-center justify-center space-y-2 relative z-10 text-center">
                        <Globe size={24} className="text-violet-400 group-hover:scale-110 transition-transform" />
                        <div>
                            <h3 className="text-sm font-bold text-white">Ranked Match</h3>
                            <p className="text-[10px] text-slate-400">Random Opponent</p>
                        </div>
                    </div>
                </button>

                <button
                onClick={() => onStart(GameMode.CustomMatch, difficulty, debugMode)}
                className="group relative overflow-hidden p-4 bg-slate-900/80 border border-slate-700 hover:border-blue-500 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(59,130,246,0.2)] text-left backdrop-blur-md"
                >
                    <div className="absolute inset-0 bg-gradient-to-r from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="flex flex-col items-center justify-center space-y-2 relative z-10 text-center">
                        <Radio size={24} className="text-blue-400 group-hover:scale-110 transition-transform" />
                        <div>
                            <h3 className="text-sm font-bold text-white">Custom Match</h3>
                            <p className="text-[10px] text-slate-400">Play with Friend</p>
                        </div>
                    </div>
                </button>
            </div>

            {/* Local MP */}
            <button
            onClick={() => onStart(GameMode.LocalMultiplayer, difficulty, debugMode)}
            className="group relative overflow-hidden p-4 bg-slate-900/80 border border-slate-700 hover:border-blue-500 rounded-xl transition-all duration-300 hover:shadow-[0_0_20px_rgba(59,130,246,0.2)] text-left backdrop-blur-md flex items-center space-x-4"
            >
            <div className="absolute inset-0 bg-gradient-to-r from-blue-500/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="p-2 rounded-lg bg-blue-500/20 text-blue-400 group-hover:scale-110 transition-transform">
                <Users size={24} />
                </div>
                <div>
                <h3 className="text-base font-bold text-white">Local Multiplayer</h3>
                <p className="text-xs text-slate-400">Pass & Play (Hotseat)</p>
                </div>
            </button>
        </div>

      </div>

      {/* Utilities */}
      <div className="relative z-10 flex flex-wrap gap-4 justify-center">
          <button 
             onClick={onFleetSetup}
             className="px-6 py-2 rounded-lg bg-slate-900/80 border border-slate-700 hover:border-slate-500 hover:bg-slate-800 transition-all flex items-center gap-2 text-slate-300 font-bold text-sm backdrop-blur-md"
          >
              <Anchor size={16} />
              Fleet Command
          </button>
          
          <button 
             onClick={() => setShowShare(true)}
             className="px-6 py-2 rounded-lg bg-slate-900/80 border border-slate-700 hover:border-blue-500 hover:text-blue-400 hover:bg-slate-800 transition-all flex items-center gap-2 text-slate-300 font-bold text-sm backdrop-blur-md"
          >
              <QrCode size={16} />
              Deploy Uplink
          </button>

          <button 
             onClick={() => setShowTutorial(true)}
             className="px-6 py-2 rounded-lg bg-slate-900/80 border border-slate-700 hover:border-emerald-500 hover:text-emerald-400 hover:bg-slate-800 transition-all flex items-center gap-2 text-slate-300 font-bold text-sm backdrop-blur-md"
          >
              <HelpCircle size={16} />
              How to Play
          </button>
      </div>

      <div className="relative z-10 mt-12 flex items-center space-x-2 text-xs text-slate-500 font-mono bg-slate-950/50 px-3 py-1 rounded-full border border-slate-800">
        <Signal size={14} className="animate-pulse text-emerald-500" />
        <span>SERVER STATUS: ONLINE // REGION: NA-EAST</span>
      </div>

      {/* Share / QR Modal */}
      {showShare && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setShowShare(false)}>
           <div className="relative w-full max-w-sm bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
              <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950/50">
                  <h2 className="text-xl font-bold text-blue-400 flex items-center gap-2 font-mono">
                      <Share2 size={20} /> UPLINK ESTABLISHED
                  </h2>
                  <button onClick={() => setShowShare(false)} className="text-slate-400 hover:text-white transition-colors">
                      <X size={24} />
                  </button>
              </div>

              <div className="p-8 flex flex-col items-center space-y-6">
                 {/* QR Code */}
                 <div className="relative p-2 bg-white rounded-lg shadow-[0_0_30px_rgba(59,130,246,0.3)]">
                    <img 
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(SHARE_URL)}&color=000000&bgcolor=FFFFFF`} 
                      alt="Game QR Code" 
                      className="w-48 h-48"
                    />
                    <div className="absolute -inset-2 border-2 border-blue-500/30 rounded-xl pointer-events-none animate-pulse"></div>
                 </div>

                 <p className="text-slate-400 text-sm text-center">
                    Scan to deploy fleet on mobile device.
                 </p>

                 {/* Copy Link Input */}
                 <div className="w-full flex gap-2">
                    <input 
                      readOnly 
                      value={SHARE_URL}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs text-slate-300 font-mono focus:outline-none focus:border-blue-500"
                    />
                    <button 
                      onClick={handleCopyLink}
                      className={`px-3 py-2 rounded flex items-center justify-center transition-all ${copied ? 'bg-green-600 text-white' : 'bg-blue-600 hover:bg-blue-500 text-white'}`}
                    >
                      {copied ? <Check size={16} /> : <Copy size={16} />}
                    </button>
                 </div>
              </div>
           </div>
        </div>
      )}

      {/* Tutorial Modal */}
      {showTutorial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setShowTutorial(false)}>
            <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
                
                <div className="p-6 border-b border-slate-800 flex justify-between items-center bg-slate-950/50">
                    <h2 className="text-2xl font-bold text-emerald-400 flex items-center gap-2 font-mono">
                        <HelpCircle /> MISSION BRIEFING
                    </h2>
                    <button onClick={() => setShowTutorial(false)} className="text-slate-400 hover:text-white transition-colors">
                        <X size={24} />
                    </button>
                </div>
                
                <div className="p-6 overflow-y-auto space-y-6 text-slate-300">
                    
                    <section>
                        <h3 className="text-white font-bold mb-2 flex items-center gap-2 text-lg">
                            <Target className="text-emerald-500" size={20} /> 1. Objective
                        </h3>
                        <p className="text-sm leading-relaxed">
                            Locate and destroy the enemy fleet before they destroy yours. The first commander to sink all 5 enemy ships wins the engagement.
                        </p>
                    </section>

                    <section>
                        <h3 className="text-white font-bold mb-2 flex items-center gap-2 text-lg">
                            <Anchor className="text-blue-500" size={20} /> 2. Deployment
                        </h3>
                        <p className="text-sm leading-relaxed mb-2">
                            Arrange your fleet on the grid. Drag and drop ships to position them.
                        </p>
                        <ul className="list-disc pl-5 text-sm space-y-1 text-slate-400 font-mono">
                            <li><span className="text-white font-bold">CLICK</span> a ship to rotate it.</li>
                            <li><span className="text-white font-bold">DOUBLE CLICK</span> to remove it from the board.</li>
                            <li>Strategic placement is key to survival.</li>
                        </ul>
                    </section>

                    <section>
                        <h3 className="text-white font-bold mb-2 flex items-center gap-2 text-lg">
                            <Zap className="text-yellow-500" size={20} /> 3. Combat
                        </h3>
                        <p className="text-sm leading-relaxed mb-2">
                            Combat is turn-based. Click on the Enemy Radar grid to fire.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                            <div className="bg-slate-950 p-3 rounded border border-slate-800">
                                <span className="text-red-400 font-bold block mb-1">HIT</span>
                                <p className="text-xs text-slate-400">Damages an enemy ship. You gain a <span className="text-orange-400">STREAK</span> bonus and fire again immediately.</p>
                            </div>
                            <div className="bg-slate-950 p-3 rounded border border-slate-800">
                                <span className="text-blue-400 font-bold block mb-1">MISS</span>
                                <p className="text-xs text-slate-400">Shot lands in open water. Turn passes to the enemy.</p>
                            </div>
                        </div>
                    </section>

                    <section>
                         <h3 className="text-white font-bold mb-2 flex items-center gap-2 text-lg">
                            <Globe className="text-violet-500" size={20} /> 4. Online Ranked
                        </h3>
                        <p className="text-sm leading-relaxed">
                            Compete against human commanders in real-time. Matches are tracked by the central server. Disconnecting results in an automatic forfeit.
                        </p>
                    </section>

                </div>

                <div className="p-4 border-t border-slate-800 bg-slate-950/50 text-center">
                    <button 
                        onClick={() => setShowTutorial(false)}
                        className="px-8 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg transition-all w-full sm:w-auto"
                    >
                        ACKNOWLEDGE
                    </button>
                </div>

            </div>
        </div>
      )}

      <style>{`
        @keyframes pan {
            0% { background-position: 0 0; }
            100% { background-position: 40px 40px; }
        }
        @keyframes explosion {
            0% { transform: scale(0); opacity: 0; }
            10% { transform: scale(1); opacity: 1; background-color: rgba(239, 68, 68, 0.5); }
            50% { opacity: 0; }
            100% { transform: scale(2); opacity: 0; }
        }
        @keyframes splash {
            0% { transform: scale(0); opacity: 0; }
            20% { transform: scale(1); opacity: 0.5; border-color: rgba(255,255,255,0.5); }
            100% { transform: scale(1.5); opacity: 0; }
        }
        @keyframes scan {
            0% { top: -10%; }
            100% { top: 110%; }
        }
      `}</style>
    </div>
  );
};

export default GameMenu;