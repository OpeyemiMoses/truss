import React from "react";

export type BrandSurface = "light" | "dark";

interface TrussMarkProps {
  size?: number;
  surface?: BrandSurface;
  className?: string;
}

/**
 * Official TRUSS Isometric Truss geometric emblem.
 * Strictly monochrome black and white contrast with 30-degree corner-to-corner chevron bracing.
 */
export function TrussMark({ size = 32, surface = "light", className }: TrussMarkProps) {
  const fg = surface === "dark" ? "#FFFFFF" : "#090A0D";
  const bg = surface === "dark" ? "#090A0D" : "#FFFFFF";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="TRUSS Isometric Mark"
    >
      <polygon
        points="48,6 84,27 84,69 48,90 12,69 12,27"
        fill={bg}
        stroke={fg}
        strokeWidth="5.5"
        strokeLinejoin="miter"
      />
      <polygon points="48,6 84,27 48,48" fill={fg} />
      <polygon
        points="48,6 12,27 48,48"
        fill={bg}
        stroke={fg}
        strokeWidth="4.5"
        strokeLinejoin="miter"
      />
      <polygon points="12,27 48,48 48,90 12,69" fill={fg} />
      <line x1="15" y1="67.2" x2="48" y2="48" stroke={bg} strokeWidth="6" strokeLinecap="butt" />
      <polygon
        points="48,48 84,27 84,69 48,90"
        fill={bg}
        stroke={fg}
        strokeWidth="5"
        strokeLinejoin="miter"
      />
      <line x1="48" y1="48" x2="81" y2="67.2" stroke={fg} strokeWidth="6" strokeLinecap="butt" />
      <line x1="48" y1="48" x2="48" y2="90" stroke={fg} strokeWidth="4.5" />
    </svg>
  );
}

interface TrussWordmarkProps {
  height?: number;
  surface?: BrandSurface;
  cutColor?: string;
  className?: string;
}

/**
 * Official TRUSS Tension Slash stylized vector wordmark.
 * Precision 30-degree diagonal incisions echo the Isometric Truss cross-bracing.
 */
export function TrussWordmark({
  height = 20,
  surface = "light",
  cutColor,
  className,
}: TrussWordmarkProps) {
  const fg = surface === "dark" ? "#FFFFFF" : "#090A0D";
  const cut = cutColor ?? (surface === "dark" ? "#090A0D" : "#FFFFFF");
  const width = Math.round(height * 4.75);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 342 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="TRUSS"
    >
      <path d="M4 8 H58 V19 H36.5 V64 H25.5 V19 H4 Z" fill={fg} />
      <line x1="21" y1="26" x2="41" y2="14.5" stroke={cut} strokeWidth="4.5" />

      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M70 8 H104 C115 8 122 14.5 122 24.5 C122 33 116.5 39 107.5 40.5 L124 64 H110.5 L95.5 41.5 H81.5 V64 H70 V8 Z M81.5 18 V32 H102 C107.5 32 110.5 29 110.5 25 C110.5 21 107.5 18 102 18 H81.5 Z"
        fill={fg}
      />
      <line x1="91" y1="45" x2="112" y2="33" stroke={cut} strokeWidth="4.5" />

      <path
        d="M137 8 H148.5 V45 C148.5 51 153 54.5 162 54.5 C171 54.5 175.5 51 175.5 45 V8 H187 V45 C187 57 177.5 64.5 162 64.5 C146.5 64.5 137 57 137 45 V8 Z"
        fill={fg}
      />
      <line x1="169" y1="62" x2="191" y2="49.5" stroke={cut} strokeWidth="4.5" />

      <path
        d="M225 7.5 C242 7.5 253 14.5 255 24 H243 C241.5 19.5 235.5 17 225.5 17 C216.5 17 212 20 212 24 C212 28 216 29.5 229 31.5 C247 34.5 257 39.5 257 49.5 C257 59 246 65 228 65 C210 65 199 58 197.5 47 H209.5 C211 52.5 217 55.5 228 55.5 C239 55.5 245 52.5 245 48.5 C245 44.5 240.5 42.5 226.5 40.5 C209.5 38 200 33 200 23.5 C200 13.5 210 7.5 225 7.5 Z"
        fill={fg}
      />
      <line x1="212" y1="43" x2="245" y2="24" stroke={cut} strokeWidth="4.5" />

      <path
        d="M294 7.5 C311 7.5 322 14.5 324 24 H312 C310.5 19.5 304.5 17 294.5 17 C285.5 17 281 20 281 24 C281 28 285 29.5 298 31.5 C316 34.5 326 39.5 326 49.5 C326 59 315 65 297 65 C279 65 268 58 266.5 47 H278.5 C280 52.5 286 55.5 297 55.5 C308 55.5 314 52.5 314 48.5 C314 44.5 309.5 42.5 295.5 40.5 C278.5 38 269 33 269 23.5 C269 13.5 279 7.5 294 7.5 Z"
        fill={fg}
      />
      <line x1="281" y1="43" x2="314" y2="24" stroke={cut} strokeWidth="4.5" />
    </svg>
  );
}

interface TrussLockupProps {
  markSize?: number;
  wordmarkHeight?: number;
  surface?: BrandSurface;
  cutColor?: string;
  className?: string;
}

export function TrussLockup({
  markSize = 26,
  wordmarkHeight = 18,
  surface = "light",
  cutColor,
  className = "",
}: TrussLockupProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <TrussMark size={markSize} surface={surface} />
      <TrussWordmark height={wordmarkHeight} surface={surface} cutColor={cutColor} />
    </span>
  );
}
