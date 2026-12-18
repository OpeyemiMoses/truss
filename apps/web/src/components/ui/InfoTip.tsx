"use client";

import React, { useState } from "react";
import { Info } from "lucide-react";

interface InfoTipProps {
  text: string;
  align?: "left" | "center" | "right";
  surface?: "light" | "dark";
  className?: string;
}

/**
 * Compact hover/focus info icon that keeps screens uncluttered while
 * revealing plain-English explanations on demand.
 */
export function InfoTip({
  text,
  align = "center",
  surface = "light",
  className = "",
}: InfoTipProps) {
  const [open, setOpen] = useState(false);

  const alignClass =
    align === "left"
      ? "left-0"
      : align === "right"
        ? "right-0"
        : "left-1/2 -translate-x-1/2";

  const iconColor =
    surface === "dark"
      ? "text-white/45 hover:text-white/85"
      : "text-[#9CA1B0] hover:text-[#090A0D]";

  return (
    <span
      className={`relative inline-flex items-center align-middle ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        aria-label={text}
        className={`inline-flex items-center justify-center p-0.5 transition-colors cursor-help focus:outline-none ${iconColor}`}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && (
        <span
          role="tooltip"
          className={`pointer-events-none absolute bottom-full mb-2 z-50 w-56 rounded-[10px] px-3 py-2 text-[11.5px] font-normal font-sans normal-case tracking-normal leading-relaxed shadow-[0_12px_28px_-8px_rgba(9,10,13,0.45)] ${alignClass} ${
            surface === "dark"
              ? "bg-white text-[#090A0D] border border-black/10"
              : "bg-[#090A0D] text-white border border-white/10"
          }`}
        >
          {text}
        </span>
      )}
    </span>
  );
}
