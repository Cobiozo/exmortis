import React, { forwardRef } from "react";

// Ikony EXMORTIS spoza zestawu lucide (16.12.2026), narysowane w tej samej konwencji:
// siatka 24×24, obrys currentColor, zaokrąglone końce, grubość z propsa strokeWidth (domyślnie 2 jak w lucide).
// Świeca z płomieniem — CISZA; złożone dłonie — Coram Deo.
const base = (strokeWidth) => ({
  xmlns: "http://www.w3.org/2000/svg", width: 24, height: 24, viewBox: "0 0 24 24", fill: "none",
  stroke: "currentColor", strokeWidth, strokeLinecap: "round", strokeLinejoin: "round",
});

export const CandleFlame = forwardRef(function CandleFlame({ strokeWidth = 2, className, ...rest }, ref) {
  return (
    <svg ref={ref} {...base(strokeWidth)} className={className} {...rest}>
      {/* płomień */}
      <path d="M12 2.5c1.6 1.7 2.4 3 2.4 4.2A2.4 2.4 0 0 1 12 9.1a2.4 2.4 0 0 1-2.4-2.4c0-1.2.8-2.5 2.4-4.2Z" />
      {/* knot */}
      <path d="M12 9.1v1.4" />
      {/* świeca */}
      <rect x="7.5" y="10.5" width="9" height="10" rx="1" />
      {/* podstawka */}
      <path d="M5 21.5h14" />
    </svg>
  );
});

export const PrayingHands = forwardRef(function PrayingHands({ strokeWidth = 2, className, ...rest }, ref) {
  return (
    <svg ref={ref} {...base(strokeWidth)} className={className} {...rest}>
      {/* lewa dłoń: palce ku górze, nadgarstek w dół */}
      <path d="M11.6 3.2c-.9.4-1.6 1.4-2 2.7L7.7 12.4l-2.2 2.3a1.5 1.5 0 0 0-.1 2l2.4 3a1.5 1.5 0 0 0 2.2.1l1.9-2V4" />
      {/* prawa dłoń (odbicie) */}
      <path d="M12.4 3.2c.9.4 1.6 1.4 2 2.7l1.9 6.5 2.2 2.3a1.5 1.5 0 0 1 .1 2l-2.4 3a1.5 1.5 0 0 1-2.2.1l-1.9-2V4" />
      {/* kciuki */}
      <path d="M10.2 9.6 12 12M13.8 9.6 12 12" />
    </svg>
  );
});
