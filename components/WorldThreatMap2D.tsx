import React, { useState } from 'react';
import { motion } from 'framer-motion';

export interface ThreatPoint {
  source_ip: string;
  region: string;
  lat: number;
  lon: number;
  alerts: number;
  severity: string;
}

interface WorldThreatMap2DProps {
  sources: ThreatPoint[];
  heightClass?: string;
}

function project(lat: number, lon: number, width: number, height: number): { x: number; y: number } {
  const x = ((lon + 180) / 360) * width;
  const y = ((90 - lat) / 180) * height;
  return { x, y };
}

// Simplified stylized continent polygon blocks so the dark map silhouette looks sharp offline
const CONTINENTS: string[] = [
  // North America
  'M 42,40 L 106,36 L 138,58 L 122,82 L 96,96 L 82,116 L 68,108 L 54,84 Z',
  // South America
  'M 102,126 L 128,128 L 146,154 L 132,190 L 116,204 L 104,174 Z',
  // Europe
  'M 214,44 L 256,40 L 270,60 L 254,76 L 222,74 L 210,60 Z',
  // Africa
  'M 216,84 L 258,84 L 284,116 L 272,164 L 246,184 L 224,148 L 210,112 Z',
  // Asia
  'M 268,38 L 382,36 L 414,62 L 404,96 L 372,114 L 332,112 L 298,122 L 274,98 L 266,68 Z',
  // Australia
  'M 368,144 L 414,146 L 424,176 L 392,188 L 368,170 Z',
  // Japan / Indonesia accent
  'M 412,72 L 424,78 L 420,90 L 410,84 Z',
];

export const WorldThreatMap2D: React.FC<WorldThreatMap2DProps> = ({ sources, heightClass = 'h-[195px]' }) => {
  const [hovered, setHovered] = useState<ThreatPoint | null>(null);
  const W = 460;
  const H = 220;

  // Protected gateway beacon (India)
  const hub = project(17.7, 83.3, W, H);

  return (
    <div
      className={`relative w-full ${heightClass} rounded-xl bg-[#111c33] border border-slate-700/60 overflow-hidden select-none`}
    >
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full" preserveAspectRatio="xMidYMid meet">
        <defs>
          <radialGradient id="dotRed" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ff4d6d" stopOpacity="1" />
            <stop offset="100%" stopColor="#ef4444" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="dotOrange" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fb923c" stopOpacity="1" />
            <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="dotAmber" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#facc15" stopOpacity="1" />
            <stop offset="100%" stopColor="#eab308" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="hubGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#34d399" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle lat/lon grid */}
        {[55, 110, 165].map((y) => (
          <line key={`h-${y}`} x1={0} y1={y} x2={W} y2={y} stroke="rgba(148,163,184,0.06)" strokeDasharray="3 5" />
        ))}
        {[92, 184, 276, 368].map((x) => (
          <line key={`v-${x}`} x1={x} y1={0} x2={x} y2={H} stroke="rgba(148,163,184,0.06)" strokeDasharray="3 5" />
        ))}

        {/* Stylized world continents */}
        {CONTINENTS.map((d, i) => (
          <path
            key={i}
            d={d}
            fill="rgba(30, 48, 82, 0.55)"
            stroke="rgba(71, 105, 158, 0.28)"
            strokeWidth={0.9}
          />
        ))}

        {/* Curved attack trajectories toward campus gateway */}
        {sources.map((src, idx) => {
          const p = project(src.lat, src.lon, W, H);
          const dist = Math.hypot(p.x - hub.x, p.y - hub.y);
          if (dist < 14) return null;
          const cx = (p.x + hub.x) / 2;
          const cy = Math.min(p.y, hub.y) - Math.min(44, dist * 0.22);
          const stroke = src.severity === 'high' ? 'rgba(244,63,94,0.42)' : src.severity === 'medium' ? 'rgba(251,146,60,0.38)' : 'rgba(250,204,21,0.35)';
          return (
            <motion.path
              key={`arc-${src.source_ip}-${idx}`}
              d={`M ${p.x},${p.y} Q ${cx},${cy} ${hub.x},${hub.y}`}
              fill="none"
              stroke={stroke}
              strokeWidth={1.15}
              strokeDasharray="4 4"
              initial={{ opacity: 0.15 }}
              animate={{ opacity: [0.35, 0.95, 0.35], strokeDashoffset: [0, -16] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'linear', delay: idx * 0.2 }}
            />
          );
        })}

        {/* Campus Protected Gateway Marker */}
        <circle cx={hub.x} cy={hub.y} r={10} fill="url(#hubGlow)" opacity={0.55} />
        <circle cx={hub.x} cy={hub.y} r={3.2} fill="#34d399" />

        {/* Attack Source Glowing Dots */}
        {sources.map((src, idx) => {
          const p = project(src.lat, src.lon, W, H);
          // slight jitter so multiple IPs from same region remain individually visible
          const jx = p.x + ((idx % 3) - 1) * 9;
          const jy = p.y + (Math.floor(idx / 3) - 0.5) * 8;
          const fill = idx === 0 || src.severity === 'high' ? '#ef4444' : idx === 1 ? '#f97316' : '#facc15';
          const glow = idx === 0 || src.severity === 'high' ? 'url(#dotRed)' : idx === 1 ? 'url(#dotOrange)' : 'url(#dotAmber)';
          return (
            <g
              key={`${src.source_ip}-${idx}`}
              className="cursor-pointer"
              onMouseEnter={() => setHovered(src)}
              onMouseLeave={() => setHovered(null)}
            >
              <motion.circle
                cx={jx}
                cy={jy}
                r={11}
                fill={glow}
                animate={{ scale: [0.85, 1.45, 0.85], opacity: [0.5, 0.95, 0.5] }}
                transition={{ duration: 2.2, repeat: Infinity, delay: idx * 0.35 }}
                style={{ transformOrigin: `${jx}px ${jy}px` }}
              />
              <circle cx={jx} cy={jy} r={4.2} fill={fill} stroke="#0f172a" strokeWidth={1.2} />
            </g>
          );
        })}
      </svg>

      {hovered && (
        <div className="pointer-events-none absolute top-2.5 left-2.5 rounded-lg bg-[#0b1120]/95 border border-slate-600/80 px-2.5 py-1.5 text-[10px] font-mono text-slate-100 shadow-lg">
          <p className="font-semibold text-white">{hovered.region}</p>
          <p className="text-rose-300">{hovered.source_ip} • {hovered.alerts} alert(s)</p>
        </div>
      )}
    </div>
  );
};
