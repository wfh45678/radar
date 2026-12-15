import React from 'react';

// A projected radar dial. Keeping it vector-based lets the beam and glass
// pick up the current palette without fetching a different illustration.
export default React.memo(function RadarArt() {
  return (
    <svg className="radar-art" viewBox="0 0 800 524" fill="none" aria-hidden="true">
      <defs>
        <radialGradient id="halo">
          <stop stopColor="var(--beam)" stopOpacity=".7" />
          <stop offset=".46" stopColor="var(--glow)" stopOpacity=".65" />
          <stop offset="1" stopColor="var(--glow)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="glass" x2="0" y2="1">
          <stop stopColor="var(--hero)" stopOpacity=".15" />
          <stop offset=".78" stopColor="var(--glow)" stopOpacity=".65" />
          <stop offset="1" stopColor="var(--beam)" stopOpacity=".38" />
        </linearGradient>
        <linearGradient id="rim">
          <stop stopColor="var(--beam)" />
          <stop offset=".28" stopColor="var(--glow)" />
          <stop offset=".64" stopColor="var(--beam)" />
          <stop offset=".96" stopColor="var(--glow)" />
          <stop offset="1" stopColor="var(--beam)" />
        </linearGradient>
        <linearGradient id="ray" x1=".3" y1="1" x2=".75" y2=".16">
          <stop stopColor="var(--beam)" stopOpacity="0" />
          <stop offset=".65" stopColor="var(--beam)" stopOpacity=".24" />
          <stop offset="1" stopColor="var(--beam)" stopOpacity=".95" />
        </linearGradient>
        <radialGradient id="spark">
          <stop stopColor="white" /><stop offset=".18" stopColor="var(--beam)" />
          <stop offset="1" stopColor="var(--beam)" stopOpacity="0" />
        </radialGradient>
        <pattern id="grid" width="52" height="52" patternUnits="userSpaceOnUse">
          <path d="M0 52V0H52" stroke="var(--beam)" strokeOpacity=".25" />
          <circle r="2" fill="white" fillOpacity=".55" />
        </pattern>
      </defs>
      <g transform="translate(400 250)">
        <ellipse rx="530" ry="300" fill="url(#halo)" />
        <g transform="translate(0 54) scale(1 .52)" stroke="var(--beam)">
          <rect x="-640" y="-640" width="1280" height="1280" stroke="none" fill="url(#grid)" transform="rotate(45)" />
          <circle r="372" strokeOpacity=".38" strokeDasharray="6 10" />
          <circle r="320" strokeOpacity=".32" />
          <circle r="272" strokeOpacity=".5" strokeWidth="2" fill="var(--hero)" fillOpacity=".48" />
          <circle r="238" strokeOpacity=".52" strokeDasharray="2 6" strokeWidth="8" />
        </g>
        <path d="M-272 0v24a272 141.44 0 0 0 544 0V0a272 141.44 0 0 1-544 0" fill="url(#rim)" fillOpacity=".36" stroke="url(#rim)" strokeWidth="1.5" />
        <g transform="scale(1 .52)" stroke="var(--beam)">
          <circle r="272" fill="url(#glass)" strokeWidth="3" />
          <circle r="260" strokeWidth="11" strokeDasharray="1.5 6.67" />
          <circle r="258" strokeWidth="15" strokeDasharray="3 51.03" stroke="white" />
          {[62, 122, 182, 242].map(r => <circle key={r} r={r} strokeWidth="1.5" strokeOpacity=".72" />)}
          <circle r="211" strokeDasharray="2 8" strokeOpacity=".7" strokeWidth="3" />
          {[0,45,90,135].map(a => <path key={a} transform={`rotate(${a})`} d="M-292 0H292" strokeOpacity=".5" />)}
          <g transform="rotate(-41)">
            <path d="M0 0H242A242 242 0 0 1 94 223Z" fill="url(#ray)" stroke="none" />
            <path d="M0 0H268" strokeWidth="12" strokeOpacity=".27" />
            <path d="M0 0H268" strokeWidth="4" stroke="white" />
          </g>
          <circle r="29" strokeWidth="2" fill="var(--beam)" fillOpacity=".28" />
          <circle r="13" stroke="white" strokeWidth="3" fill="white" />
        </g>
        <circle r="42" fill="url(#spark)" />
        {[[158,-70,75],[-127,-55,42],[-78,83,78],[101,41,32]].map(([x,y,h]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <ellipse rx="17" ry="9" stroke="var(--beam)" />
            <ellipse rx="8" ry="4" fill="var(--beam)" />
            <path d={`M0 0V-${h}`} stroke="var(--beam)" strokeWidth="1.7" />
            <circle cy={-h} r="24" fill="url(#spark)" />
            <circle cy={-h} r="5" fill="white" />
          </g>
        ))}
        {[[315,14],[-347,70],[232,168],[-240,-94],[64,216],[-196,176],[3,-139]].map(([x,y]) => (
          <circle key={x} cx={x} cy={y} r="3" fill="var(--beam)" />
        ))}
      </g>
    </svg>
  );
});
