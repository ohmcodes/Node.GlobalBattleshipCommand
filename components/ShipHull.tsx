import React from 'react';
import { ShipInstance } from '../types';

interface ShipHullProps {
  type: string;
  size: number;
  orientation: 'horizontal' | 'vertical';
  style?: React.CSSProperties;
  className?: string;
  onMouseDown?: (e: React.MouseEvent) => void;
  sunk?: boolean;
}

const ShipHull: React.FC<ShipHullProps> = ({ type, size, orientation, style, className, onMouseDown, sunk }) => {
  // Calculate SVG dimensions
  // Assuming each cell is 100x100 units in viewBox for simplicity
  const width = orientation === 'horizontal' ? size * 100 : 100;
  const height = orientation === 'vertical' ? size * 100 : 100;
  
  const baseColor = sunk ? "#ef4444" : "#10b981";
  const detailColor = sunk ? "#7f1d1d" : "#047857";
  const glow = sunk ? "drop-shadow(0 0 5px rgba(239, 68, 68, 0.5))" : "drop-shadow(0 0 5px rgba(16, 185, 129, 0.5))";

  const renderSeparators = () => {
    const lines = [];
    for (let i = 1; i < size; i++) {
        if (orientation === 'horizontal') {
            lines.push(
                <line 
                    key={i} 
                    x1={i * 100} 
                    y1="10" 
                    x2={i * 100} 
                    y2="90" 
                    stroke="rgba(0,0,0,0.3)" 
                    strokeWidth="4" 
                    strokeDasharray="10,5"
                />
            );
        } else {
            lines.push(
                <line 
                    key={i} 
                    x1="10" 
                    y1={i * 100} 
                    x2="90" 
                    y2={i * 100} 
                    stroke="rgba(0,0,0,0.3)" 
                    strokeWidth="4" 
                    strokeDasharray="10,5"
                />
            );
        }
    }
    return lines;
  };

  const renderShipBody = () => {
    // Generic body path generator
    if (orientation === 'horizontal') {
        return (
            <g>
                {/* Main Hull */}
                <path 
                    d={`M 10,20 L ${width - 20},20 L ${width},50 L ${width - 20},80 L 10,80 L 0,50 Z`} 
                    fill={baseColor} 
                    fillOpacity="0.8"
                    stroke={detailColor}
                    strokeWidth="2"
                />
                {/* Separators */}
                {renderSeparators()}
                {/* Details */}
                <rect x="20" y="35" width={width - 60} height="30" rx="5" fill={detailColor} fillOpacity="0.5" />
                {size > 3 && <circle cx={width * 0.7} cy="50" r="10" fill={detailColor} />}
                {size > 4 && <circle cx={width * 0.3} cy="50" r="10" fill={detailColor} />}
                <path d={`M ${width-15} 50 L ${width-5} 50`} stroke={detailColor} strokeWidth="4" />
            </g>
        );
    } else {
        return (
            <g>
                <path 
                    d={`M 20,10 L 80,10 L 80,${height - 20} L 50,${height} L 20,${height - 20} Z`} 
                    fill={baseColor} 
                    fillOpacity="0.8"
                    stroke={detailColor}
                    strokeWidth="2"
                />
                {/* Separators */}
                {renderSeparators()}
                <rect x="35" y="20" width="30" height={height - 60} rx="5" fill={detailColor} fillOpacity="0.5" />
                {size > 3 && <circle cx="50" cy={height * 0.7} r="10" fill={detailColor} />}
                {size > 4 && <circle cx="50" cy={height * 0.3} r="10" fill={detailColor} />}
                <path d={`M 50 ${height-15} L 50 ${height-5}`} stroke={detailColor} strokeWidth="4" />
            </g>
        );
    }
  };

  return (
    <div 
      className={`pointer-events-auto transition-transform ${className}`} 
      style={{
        ...style,
        filter: glow,
      }}
      onMouseDown={onMouseDown}
    >
      <svg 
        viewBox={`0 0 ${width} ${height}`} 
        className="w-full h-full"
        preserveAspectRatio="none"
      >
        {renderShipBody()}
      </svg>
    </div>
  );
};

export default React.memo(ShipHull);