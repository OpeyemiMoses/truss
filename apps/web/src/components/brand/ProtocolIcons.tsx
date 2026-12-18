"use client";

import React from "react";

export type ProtocolKey = "blend" | "defindex" | "soroswap" | "stellar";

interface ProtocolLogoProps {
  protocol: ProtocolKey;
  size?: number;
  className?: string;
}

/**
 * Recognizable protocol emblems for live Stellar yield and liquidity venues.
 * Uses softly squared containers (no circular pills) matching TRUSS geometry.
 */
export function ProtocolLogo({ protocol, size = 28, className = "" }: ProtocolLogoProps) {
  if (protocol === "blend") {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 rounded-[8px] bg-[#0B0F12] border border-black/15 shadow-xs ${className}`}
        style={{ width: size, height: size }}
        title="Blend V2 Lending Protocol"
        aria-label="Blend Protocol"
      >
        <svg
          width={Math.round(size * 0.68)}
          height={Math.round(size * 0.68)}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Blend interlocking liquidity waves / faceted B emblem */}
          <path
            d="M5.5 5H13.2C15.9 5 17.8 6.5 17.8 8.8C17.8 10.3 16.9 11.4 15.5 11.9C17.4 12.4 18.6 13.8 18.6 15.7C18.6 18.2 16.5 19.8 13.5 19.8H5.5V5Z"
            stroke="#00D395"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M8.8 12H14.6"
            stroke="#FFFFFF"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <circle cx="13.2" cy="8.7" r="1.4" fill="#00D395" />
          <circle cx="13.8" cy="15.7" r="1.5" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (protocol === "defindex") {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 rounded-[8px] bg-[#1A1333] border border-black/15 shadow-xs ${className}`}
        style={{ width: size, height: size }}
        title="DeFindex Auto-Compounding Vaults"
        aria-label="DeFindex Protocol"
      >
        <svg
          width={Math.round(size * 0.68)}
          height={Math.round(size * 0.68)}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* DeFindex layered compounding vault prism */}
          <path
            d="M12 3.2L20 7.8L12 12.4L4 7.8L12 3.2Z"
            fill="#A78BFA"
          />
          <path
            d="M4.5 12.2L12 16.5L19.5 12.2"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6 16.4L12 19.9L18 16.4"
            stroke="#C4B5FD"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  if (protocol === "soroswap") {
    return (
      <span
        className={`inline-flex items-center justify-center shrink-0 rounded-[8px] bg-[#1B1024] border border-black/15 shadow-xs ${className}`}
        style={{ width: size, height: size }}
        title="Soroswap Decentralized Exchange"
        aria-label="Soroswap Protocol"
      >
        <svg
          width={Math.round(size * 0.68)}
          height={Math.round(size * 0.68)}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          {/* Soroswap dual opposing routing blades */}
          <path
            d="M5 9H17.5L14 5.5"
            stroke="#F472B6"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M19 15H6.5L10 18.5"
            stroke="#C084FC"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="1.4" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  // Stellar network emblem
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 rounded-[8px] bg-[#090A0D] border border-black/15 shadow-xs ${className}`}
      style={{ width: size, height: size }}
      title="Stellar Network"
      aria-label="Stellar"
    >
      <svg
        width={Math.round(size * 0.68)}
        height={Math.round(size * 0.68)}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <circle cx="12" cy="12" r="5.2" stroke="#FFFFFF" strokeWidth="1.9" />
        <path
          d="M4 15.8L20 7.6"
          stroke="#FFFFFF"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <path
          d="M4 18.9L20 10.7"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
      </svg>
    </span>
  );
}
