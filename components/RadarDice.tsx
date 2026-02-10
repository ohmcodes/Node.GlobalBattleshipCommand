
import React, { useState, useEffect } from 'react';
import { Radar, Scan } from 'lucide-react';

interface RadarDiceProps {
  label: string;
  value: number | null;
  rolling: boolean;
  onRoll: () => void;
  disabled: boolean;
  isAi?: boolean;
}

const RadarDice: React.FC<RadarDiceProps> = ({ label, value, rolling, onRoll, disabled, isAi }) => {
  // Generate random positions for the "blips" when value changes
  const [blips, setBlips] = useState<{x: number, y: number}[]>([]);

  useEffect(() => {
    if (value !== null) {
      const newBlips = [];
      for (let i = 0; i < value; i++) {
        // Random polar coordinates to keep inside circle
        const r = Math.sqrt(Math.random()) * 40; // max radius 40%
        const theta = Math.random() * 2 * Math.PI;
        
        newBlips.push({
          x: 50 + r * Math.cos(theta),
          y: 50 + r * Math.sin(theta)
        });
      }
      setBlips(newBlips);
    } else {
      setBlips([]);
    }
  }, [value]);

  return (
    <div className="flex flex-col items-center space-y-4">
      <div className="text-emerald-400 font-bold tracking-widest uppercase text-sm drop-shadow-md">
        {label}
      </div>

      <div className="relative w-48 h-48 rounded-full border-4 border-slate-700 bg-slate-900 shadow-[0_0_30px_rgba(16,185,129,0.1)] overflow-hidden">
        {/* Grid Lines */}
        <div className="absolute inset-0 border-emerald-500/20 border rounded-full scale-50" />
        <div className="absolute inset-0 border-emerald-500/20 border rounded-full scale-75" />
        <div className="absolute top-0 bottom-0 left-1/2 w-px bg-emerald-500/20" />
        <div className="absolute left-0 right-0 top-1/2 h-px bg-emerald-500/20" />

        {/* Scan Animation */}
        {(rolling || (!value && !disabled)) && (
          <div className="absolute inset-0 animate-[spin_2s_linear_infinite]">
             <div className="w-full h-1/2 bg-gradient-to-t from-emerald-500/40 to-transparent border-b border-emerald-400/80" />
          </div>
        )}

        {/* Blips (The Dice Result) */}
        {!rolling && value !== null && blips.map((pos, i) => (
          <div 
            key={i}
            className="absolute w-3 h-3 bg-emerald-400 rounded-full shadow-[0_0_10px_#34d399] animate-pulse"
            style={{ left: `${pos.x}%`, top: `${pos.y}%`, transform: 'translate(-50%, -50%)' }}
          />
        ))}

        {/* Static decorative center */}
        <div className="absolute top-1/2 left-1/2 w-2 h-2 bg-emerald-600 rounded-full -translate-x-1/2 -translate-y-1/2" />
      </div>

      <div className="h-12 flex items-center justify-center">
        {rolling ? (
          <span className="text-emerald-500 font-mono animate-pulse">DETECTING SIGNALS...</span>
        ) : value !== null ? (
          <div className="text-2xl font-bold text-white font-mono flex items-center gap-2">
            <span className="text-emerald-400">{value}</span>
            <span className="text-xs text-slate-500">HOSTILES</span>
          </div>
        ) : (
          <button
            onClick={onRoll}
            disabled={disabled}
            className={`
              flex items-center gap-2 px-6 py-2 rounded-full font-bold text-sm tracking-wider transition-all
              ${disabled 
                ? 'opacity-50 cursor-not-allowed bg-slate-800 text-slate-500' 
                : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg hover:shadow-emerald-500/30 active:scale-95'}
            `}
          >
            <Scan size={16} />
            {isAi ? 'WAITING FOR AI...' : 'INITIATE SCAN'}
          </button>
        )}
      </div>
    </div>
  );
};

export default RadarDice;
