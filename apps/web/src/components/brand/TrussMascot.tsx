import React, { useId } from "react";

export type MascotState = "idle" | "celebrate" | "curious" | "sleeping" | "locked" | "alert";
export type MascotTone = "obsidian" | "titanium" | "silver";

interface TrussMascotProps {
  state?: MascotState;
  tone?: MascotTone;
  size?: number;
  onDarkBg?: boolean;
  animated?: boolean;
  className?: string;
}

const TONE_MAP: Record<
  MascotTone,
  {
    hi: string;
    mid: string;
    dark: string;
    rim: string;
    armHi: string;
    armMid: string;
    armDark: string;
    visorTop: string;
    visorMid: string;
    visorBot: string;
    eye: string;
    tick: string;
    tickDark: string;
  }
> = {
  obsidian: {
    hi: "#4A4D57",
    mid: "#1E2026",
    dark: "#0B0C0F",
    rim: "rgba(255,255,255,0.34)",
    armHi: "#545864",
    armMid: "#24262E",
    armDark: "#0D0E12",
    visorTop: "#FFFFFF",
    visorMid: "#F6F6F7",
    visorBot: "#E2E4E9",
    eye: "#101114",
    tick: "#3F3F46",
    tickDark: "#D4D4D8",
  },
  titanium: {
    hi: "#8E929E",
    mid: "#585B66",
    dark: "#2D2F36",
    rim: "rgba(255,255,255,0.38)",
    armHi: "#9BA0AD",
    armMid: "#626673",
    armDark: "#343740",
    visorTop: "#FFFFFF",
    visorMid: "#F8F8FA",
    visorBot: "#E5E7EB",
    eye: "#121316",
    tick: "#52525B",
    tickDark: "#E4E4E7",
  },
  silver: {
    hi: "#D4D7DF",
    mid: "#9FA4B0",
    dark: "#686C78",
    rim: "rgba(255,255,255,0.6)",
    armHi: "#E2E5EC",
    armMid: "#AEB3BF",
    armDark: "#757A87",
    visorTop: "#FFFFFF",
    visorMid: "#FAFAFB",
    visorBot: "#EAECEF",
    eye: "#121316",
    tick: "#71717A",
    tickDark: "#F4F4F5",
  },
};

/**
 * Official TRUSS soft-3D matte monochrome Companion Mascot.
 * Renders six reactive protocol states used across the landing page and application flows.
 */
export function TrussMascot({
  state = "idle",
  tone = "obsidian",
  size = 140,
  onDarkBg = false,
  animated = true,
  className = "",
}: TrussMascotProps) {
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const t = TONE_MAP[tone];
  const animClass = animated ? `truss-mascot-${state}` : "";
  const shadowColor = onDarkBg ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.13)";
  const tickColor = onDarkBg ? t.tickDark : t.tick;

  const renderAntenna = (ax: number, ay: number, rotDeg: number, pulse = false) => (
    <g transform={`translate(${ax},${ay}) rotate(${rotDeg})`}>
      <ellipse cx="0" cy="4" rx="13" ry="6" fill={t.dark} opacity="0.45" />
      <ellipse cx="0" cy="2" rx="11.5" ry="5.2" fill={`url(#${uid}-arm)`} />
      <path d="M-5.5 1 L-4 -20 L4 -20 L5.5 1 Z" fill={`url(#${uid}-arm)`} />
      <circle cx="0" cy="-31" r="16.5" fill={`url(#${uid}-bobble)`} stroke={t.rim} strokeWidth="0.9" />
      <ellipse
        cx="-5"
        cy="-37"
        rx="5.5"
        ry="3.2"
        transform="rotate(-25 -5 -37)"
        fill="#FFFFFF"
        opacity="0.24"
      />
      {pulse && (
        <circle
          cx="0"
          cy="-31"
          r="23"
          fill="none"
          stroke={tickColor}
          strokeWidth="2.2"
          strokeDasharray="5 5"
          opacity="0.75"
        />
      )}
    </g>
  );

  const renderEye = (ex: number, ey: number, rx: number, ry: number, rot = 0) => (
    <g transform={`translate(${ex},${ey}) rotate(${rot})`}>
      <ellipse cx="0" cy="0" rx={rx} ry={ry} fill={t.eye} />
      <ellipse
        cx={rx * 0.28}
        cy={-ry * 0.34}
        rx={rx * 0.34}
        ry={ry * 0.24}
        transform={`rotate(-20 ${rx * 0.28} ${-ry * 0.34})`}
        fill="#FFFFFF"
        opacity="0.95"
      />
      <circle cx={-rx * 0.24} cy={ry * 0.34} r={rx * 0.14} fill="#FFFFFF" opacity="0.45" />
    </g>
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 284 276"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={`TRUSS companion mascot (${state})`}
    >
      <defs>
        <radialGradient id={`${uid}-body`} cx="34%" cy="24%" r="74%" fx="28%" fy="20%">
          <stop offset="0%" stopColor={t.hi} />
          <stop offset="52%" stopColor={t.mid} />
          <stop offset="100%" stopColor={t.dark} />
        </radialGradient>
        <radialGradient id={`${uid}-arm`} cx="32%" cy="24%" r="72%">
          <stop offset="0%" stopColor={t.armHi} />
          <stop offset="56%" stopColor={t.armMid} />
          <stop offset="100%" stopColor={t.armDark} />
        </radialGradient>
        <radialGradient id={`${uid}-bobble`} cx="32%" cy="26%" r="70%">
          <stop offset="0%" stopColor={t.armHi} />
          <stop offset="55%" stopColor={t.mid} />
          <stop offset="100%" stopColor={t.dark} />
        </radialGradient>
        <linearGradient id={`${uid}-visor`} x1="30%" y1="0%" x2="70%" y2="100%">
          <stop offset="0%" stopColor={t.visorTop} />
          <stop offset="58%" stopColor={t.visorMid} />
          <stop offset="100%" stopColor={t.visorBot} />
        </linearGradient>
        <filter id={`${uid}-visor-inset`} x="-10%" y="-10%" width="120%" height="120%">
          <feDropShadow dx="0" dy="3" stdDeviation="3.5" floodColor="#000000" floodOpacity="0.22" />
        </filter>
        <filter id={`${uid}-arm-shadow`} x="-25%" y="-25%" width="150%" height="150%">
          <feDropShadow dx="0" dy="5" stdDeviation="4.5" floodColor="#000000" floodOpacity="0.28" />
        </filter>
        <radialGradient id={`${uid}-ground`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={shadowColor} />
          <stop offset="70%" stopColor={shadowColor} stopOpacity="0.35" />
          <stop offset="100%" stopColor={shadowColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      {state === "idle" && (
        <>
          <ellipse cx="140" cy="248" rx="76" ry="15" fill={`url(#${uid}-ground)`} />
          <g className={animClass}>
            {renderAntenna(96, 62, -24)}
            <path
              d="M66 138 C66 76, 98 48, 146 52 C194 56, 224 92, 222 154 C221 190, 212 224, 200 236 C192 244, 168 245, 160 234 C154 225, 148 214, 136 214 C124 214, 118 225, 112 235 C103 245, 80 244, 72 234 C62 220, 66 178, 66 138 Z"
              fill={`url(#${uid}-body)`}
              stroke={t.rim}
              strokeWidth="1.2"
            />
            <path
              d="M77 124 C78 82, 102 60, 142 61"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="3"
              strokeLinecap="round"
              opacity="0.16"
            />
            <g transform="translate(152, 128) rotate(-8)">
              <path
                d="M-54 -8 C-56 -42, -32 -60, 2 -58 C38 -56, 58 -34, 56 2 C54 34, 34 50, -2 52 C-38 54, -52 28, -54 -8 Z"
                fill={`url(#${uid}-visor)`}
                filter={`url(#${uid}-visor-inset)`}
              />
              <path
                d="M-50 -10 C-51 -38, -29 -55, 2 -53 C34 -51, 52 -32, 51 -2"
                fill="none"
                stroke="#000000"
                strokeWidth="2.5"
                opacity="0.12"
              />
              {renderEye(-20, 4, 12.5, 17.5, -5)}
              {renderEye(24, -2, 12.5, 17.5, -5)}
            </g>
            <g filter={`url(#${uid}-arm-shadow)`}>
              <ellipse
                cx="100"
                cy="186"
                rx="26"
                ry="18"
                transform="rotate(28 100 186)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
              <ellipse
                cx="195"
                cy="176"
                rx="24"
                ry="17"
                transform="rotate(-32 195 176)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
            </g>
          </g>
        </>
      )}

      {state === "celebrate" && (
        <>
          <ellipse cx="136" cy="252" rx="60" ry="12" fill={`url(#${uid}-ground)`} />
          <g className={animClass}>
            {renderAntenna(88, 66, -28)}
            <g stroke={tickColor} strokeWidth="5.5" strokeLinecap="round">
              <line x1="214" y1="84" x2="220" y2="66" />
              <line x1="230" y1="98" x2="244" y2="86" />
            </g>
            <g filter={`url(#${uid}-arm-shadow)`}>
              <ellipse
                cx="212"
                cy="134"
                rx="24"
                ry="17"
                transform="rotate(-48 212 134)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
            </g>
            <path
              d="M68 134 C68 78, 98 54, 144 56 C188 58, 214 90, 214 146 C214 180, 206 208, 194 220 C186 228, 166 230, 158 218 C152 208, 146 202, 134 202 C122 202, 116 214, 108 224 C99 233, 78 232, 72 220 C64 204, 68 172, 68 134 Z"
              fill={`url(#${uid}-body)`}
              stroke={t.rim}
              strokeWidth="1.2"
            />
            <g transform="translate(148, 122) rotate(-12)">
              <path
                d="M-50 -8 C-52 -38, -28 -54, 2 -52 C34 -50, 52 -30, 50 2 C48 30, 30 46, -2 48 C-34 50, -48 26, -50 -8 Z"
                fill={`url(#${uid}-visor)`}
                filter={`url(#${uid}-visor-inset)`}
              />
              <path
                d="M-32 8 C-28 -8, -12 -10, -8 6"
                fill="none"
                stroke={t.eye}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              <path
                d="M12 4 C16 -12, 32 -14, 36 2"
                fill="none"
                stroke={t.eye}
                strokeWidth="7.5"
                strokeLinecap="round"
              />
            </g>
            <g filter={`url(#${uid}-arm-shadow)`}>
              <ellipse
                cx="76"
                cy="176"
                rx="22"
                ry="16"
                transform="rotate(-40 76 176)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
            </g>
          </g>
        </>
      )}

      {state === "curious" && (
        <>
          <ellipse cx="142" cy="248" rx="68" ry="13" fill={`url(#${uid}-ground)`} />
          <g className={animClass}>
            {renderAntenna(102, 68, -30)}
            <ellipse
              cx="218"
              cy="172"
              rx="18"
              ry="14"
              transform="rotate(-24 218 172)"
              fill={`url(#${uid}-arm)`}
              stroke={t.rim}
              strokeWidth="0.8"
            />
            <path
              d="M72 140 C72 82, 102 58, 148 60 C194 62, 220 96, 218 156 C217 190, 208 220, 196 232 C188 240, 166 241, 158 230 C152 222, 146 212, 136 212 C126 212, 120 222, 114 231 C106 240, 84 240, 77 229 C68 214, 72 178, 72 140 Z"
              fill={`url(#${uid}-body)`}
              stroke={t.rim}
              strokeWidth="1.2"
            />
            <g transform="translate(154, 130) rotate(-18)">
              <path
                d="M-50 -8 C-52 -38, -28 -54, 2 -52 C34 -50, 52 -30, 50 2 C48 30, 30 46, -2 48 C-34 50, -48 26, -50 -8 Z"
                fill={`url(#${uid}-visor)`}
                filter={`url(#${uid}-visor-inset)`}
              />
              {renderEye(-18, 6, 12, 16, -2)}
              {renderEye(24, 0, 11.5, 15.5, -2)}
            </g>
            <g filter={`url(#${uid}-arm-shadow)`}>
              <ellipse
                cx="82"
                cy="184"
                rx="22"
                ry="16"
                transform="rotate(-48 82 184)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
            </g>
          </g>
        </>
      )}

      {state === "sleeping" && (
        <>
          <ellipse cx="142" cy="242" rx="108" ry="15" fill={`url(#${uid}-ground)`} />
          <g className={animClass}>
            {renderAntenna(168, 134, 16)}
            <path
              d="M46 220 C46 164, 86 128, 138 128 C186 128, 224 162, 238 206 C244 224, 236 236, 214 238 L68 238 C50 238, 46 230, 46 220 Z"
              fill={`url(#${uid}-body)`}
              stroke={t.rim}
              strokeWidth="1.2"
            />
            <g transform="translate(128, 198) rotate(3)">
              <path
                d="M-58 8 C-56 -26, -32 -44, 2 -44 C36 -44, 58 -24, 56 10 C54 28, 32 34, 0 34 C-34 34, -56 26, -58 8 Z"
                fill={`url(#${uid}-visor)`}
                filter={`url(#${uid}-visor-inset)`}
              />
              <path
                d="M-36 0 C-30 12, -14 12, -8 0"
                fill="none"
                stroke={t.eye}
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              <path
                d="M12 2 C18 14, 34 14, 40 2"
                fill="none"
                stroke={t.eye}
                strokeWidth="6.5"
                strokeLinecap="round"
              />
            </g>
            <g filter={`url(#${uid}-arm-shadow)`}>
              <ellipse
                cx="64"
                cy="224"
                rx="25"
                ry="15"
                transform="rotate(8 64 224)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
              <ellipse
                cx="186"
                cy="224"
                rx="27"
                ry="15"
                transform="rotate(-6 186 224)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
            </g>
          </g>
        </>
      )}

      {state === "locked" && (
        <>
          <ellipse cx="140" cy="248" rx="76" ry="15" fill={`url(#${uid}-ground)`} />
          <g className={animClass}>
            {renderAntenna(100, 60, -18)}
            <path
              d="M66 138 C66 76, 98 48, 144 50 C192 52, 222 88, 220 152 C219 188, 210 222, 198 235 C190 244, 166 244, 158 234 C152 225, 146 214, 136 214 C126 214, 120 225, 114 235 C106 244, 82 244, 74 234 C64 220, 66 178, 66 138 Z"
              fill={`url(#${uid}-body)`}
              stroke={t.rim}
              strokeWidth="1.2"
            />
            <g transform="translate(146, 124) rotate(-4)">
              <path
                d="M-54 -8 C-56 -42, -32 -58, 2 -56 C36 -54, 56 -32, 54 2 C52 32, 32 48, -2 50 C-36 52, -52 28, -54 -8 Z"
                fill={`url(#${uid}-visor)`}
                filter={`url(#${uid}-visor-inset)`}
              />
              <g transform="translate(-20, 4)">
                <ellipse cx="0" cy="0" rx="12" ry="15" fill={t.eye} />
                <rect x="-15" y="-18" width="30" height="8" fill={t.visorMid} />
                <circle cx="3.5" cy="-2" r="3.5" fill="#FFFFFF" />
              </g>
              <g transform="translate(22, 2)">
                <ellipse cx="0" cy="0" rx="12" ry="15" fill={t.eye} />
                <rect x="-15" y="-18" width="30" height="8" fill={t.visorMid} />
                <circle cx="3.5" cy="-2" r="3.5" fill="#FFFFFF" />
              </g>
            </g>
            <g transform="translate(116, 172) scale(0.60)" filter={`url(#${uid}-arm-shadow)`}>
              <polygon
                points="48,6 84,27 84,69 48,90 12,69 12,27"
                fill="#FFFFFF"
                stroke="#090A0D"
                strokeWidth="6"
                strokeLinejoin="miter"
              />
              <polygon points="48,6 84,27 48,48" fill="#090A0D" />
              <polygon
                points="48,6 12,27 48,48"
                fill="#FFFFFF"
                stroke="#090A0D"
                strokeWidth="5"
                strokeLinejoin="miter"
              />
              <polygon points="12,27 48,48 48,90 12,69" fill="#090A0D" />
              <line x1="15" y1="67.2" x2="48" y2="48" stroke="#FFFFFF" strokeWidth="6.5" />
              <polygon
                points="48,48 84,27 84,69 48,90"
                fill="#FFFFFF"
                stroke="#090A0D"
                strokeWidth="5.5"
                strokeLinejoin="miter"
              />
              <line x1="48" y1="48" x2="81" y2="67.2" stroke="#090A0D" strokeWidth="6.5" />
              <line x1="48" y1="48" x2="48" y2="90" stroke="#090A0D" strokeWidth="5" />
            </g>
            <g filter={`url(#${uid}-arm-shadow)`}>
              <ellipse
                cx="106"
                cy="186"
                rx="22"
                ry="16"
                transform="rotate(24 106 186)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
              <ellipse
                cx="186"
                cy="186"
                rx="22"
                ry="16"
                transform="rotate(-24 186 186)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
            </g>
          </g>
        </>
      )}

      {state === "alert" && (
        <>
          <ellipse cx="142" cy="248" rx="72" ry="14" fill={`url(#${uid}-ground)`} />
          <g className={animClass}>
            {renderAntenna(142, 54, 0, true)}
            <g transform="translate(194, 48)">
              <rect x="-4" y="-14" width="8" height="22" rx="4" fill={tickColor} />
              <circle cx="0" cy="16" r="4.5" fill={tickColor} />
            </g>
            <path
              d="M68 140 C68 78, 98 52, 142 52 C186 52, 216 78, 216 140 C216 184, 208 220, 196 234 C188 242, 166 243, 158 232 C152 224, 148 214, 142 214 C136 214, 132 224, 126 232 C118 243, 96 242, 88 234 C76 220, 68 184, 68 140 Z"
              fill={`url(#${uid}-body)`}
              stroke={t.rim}
              strokeWidth="1.2"
            />
            <g transform="translate(142, 128)">
              <path
                d="M-54 -8 C-56 -40, -32 -56, 0 -56 C32 -56, 56 -40, 54 -8 C52 28, 32 46, 0 46 C-32 46, -52 28, -54 -8 Z"
                fill={`url(#${uid}-visor)`}
                filter={`url(#${uid}-visor-inset)`}
              />
              {renderEye(-21, 0, 13, 16, 0)}
              {renderEye(21, 0, 13, 16, 0)}
              <line
                x1="-30"
                y1="-22"
                x2="-14"
                y2="-26"
                stroke={t.eye}
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.7"
              />
              <line
                x1="30"
                y1="-22"
                x2="14"
                y2="-26"
                stroke={t.eye}
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.7"
              />
            </g>
            <g filter={`url(#${uid}-arm-shadow)`}>
              <ellipse
                cx="64"
                cy="158"
                rx="22"
                ry="15"
                transform="rotate(38 64 158)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
              <ellipse
                cx="220"
                cy="158"
                rx="22"
                ry="15"
                transform="rotate(-38 220 158)"
                fill={`url(#${uid}-arm)`}
                stroke={t.rim}
                strokeWidth="0.8"
              />
            </g>
          </g>
        </>
      )}
    </svg>
  );
}
