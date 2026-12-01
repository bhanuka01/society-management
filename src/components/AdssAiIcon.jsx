import React from "react";

/**
 * AdssAiIcon
 *
 * Flat geometric mark for ADSS Portal Intelligence:
 * a crisp 2x2 ledger/data grid with a single highlighted anchor node.
 * Renders in solid currentColor or the portal Cobalt accent with zero glow.
 */
export default function AdssAiIcon({
  size = 18,
  className = "",
  variant = "brand", // 'brand' | 'monochrome'
  style = {},
}) {
  const strokeColor = "currentColor";
  const accentFill = variant === "monochrome" ? "currentColor" : "var(--sb-accent, #5b8def)";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`adss-ai-icon ${className}`}
      style={{ flexShrink: 0, ...style }}
      aria-hidden="true"
    >
      {/* Crisp outer ledger frame */}
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="4"
        stroke={strokeColor}
        strokeWidth="1.5"
        strokeOpacity="0.85"
      />
      {/* Internal axis lines */}
      <line x1="12" y1="3" x2="12" y2="21" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.3" />
      <line x1="3" y1="12" x2="21" y2="12" stroke={strokeColor} strokeWidth="1.5" strokeOpacity="0.3" />
      {/* Data anchor node in upper-right quadrant */}
      <rect x="14.5" y="6.5" width="3" height="3" rx="0.75" fill={accentFill} />
      {/* Quiet reference dot in lower-left quadrant */}
      <circle cx="7.5" cy="16.5" r="1.25" fill={strokeColor} fillOpacity="0.55" />
    </svg>
  );
}
