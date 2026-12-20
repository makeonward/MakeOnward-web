import React, { useMemo } from "react";

// A wire hung in even swags with bulbs along it. `lit` bulbs glow and the rest are out, so in the offer
// popup the string is the count: one bulb per spot.
const LightString = ({ bulbs, lit = bulbs, swags = 2, width = 1000, drop = 46, size = 1, className = "" }) => {
  const { wire, points } = useMemo(() => {
    const span = width / swags;
    let d = "M0 4";
    for (let s = 0; s < swags; s += 1) d += ` Q${s * span + span / 2} ${4 + drop * 2} ${(s + 1) * span} 4`;
    const list = Array.from({ length: bulbs }, (_, i) => {
      const x = ((i + 0.5) / bulbs) * width;
      const u = (x % span) / span;
      return { x, y: 4 + drop * 4 * u * (1 - u), tilt: (0.5 - u) * 26 };
    });
    return { wire: d, points: list };
  }, [bulbs, swags, width, drop]);

  return (
    <svg className={`xm-string ${className}`} viewBox={`0 0 ${width} ${drop + 34 * size}`} aria-hidden="true" focusable="false">
      <path className="xm-string__wire" d={wire} />
      {points.map((p, i) => (
        <g key={p.x} transform={`translate(${p.x} ${p.y}) rotate(${p.tilt}) scale(${size})`}>
          <g className={`xm-bulb ${i < lit ? "is-lit" : ""} xm-bulb--${i % 3}`} style={{ "--i": i }}>
            <circle className="xm-bulb__glow" cy="13" r="14" />
            <rect className="xm-bulb__cap" x="-2.6" y="-1" width="5.2" height="6" rx="1.2" />
            <path className="xm-bulb__glass" d="M-3 5 C-7.5 10 -6 18 0 22 C6 18 7.5 10 3 5 Z" />
          </g>
        </g>
      ))}
    </svg>
  );
};

export default LightString;
