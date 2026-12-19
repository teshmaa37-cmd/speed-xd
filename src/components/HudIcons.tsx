import React from 'react';
import { PICKAXE_TIERS } from '../game/types';

export function SpeedXdLogo() {
  return (
    <svg
      viewBox="0 0 420 112"
      className="w-[320px] sm:w-[400px] md:w-[440px] h-auto select-none drop-shadow-[0_6px_0_rgba(12,15,18,0.85)]"
      role="img"
      aria-label="speed-xd"
    >
      {/* Carved voxel backing bar */}
      <polygon
        points="16,24 388,24 402,38 402,88 388,100 16,100 6,88 6,38"
        fill="#1b1f26"
        stroke="#0b0d10"
        strokeWidth="5"
      />
      <polygon points="18,28 386,28 396,38 396,46 12,46 12,38" fill="#282f3a" />

      {/* Decorative embedded voxel pickaxe icon on left */}
      <g transform="translate(22, 34)">
        {/* Handle */}
        <rect x="10" y="34" width="8" height="8" fill="#704a26" stroke="#0d1014" strokeWidth="2" />
        <rect x="16" y="28" width="8" height="8" fill="#8c5f32" stroke="#0d1014" strokeWidth="2" />
        <rect x="22" y="22" width="8" height="8" fill="#a8743e" stroke="#0d1014" strokeWidth="2" />
        <rect x="28" y="16" width="8" height="8" fill="#c2894c" stroke="#0d1014" strokeWidth="2" />
        {/* Diamond/Emerald curved head */}
        <rect x="16" y="6" width="16" height="8" fill="#38d9f5" stroke="#0d1014" strokeWidth="2" />
        <rect x="28" y="10" width="10" height="10" fill="#2ee07d" stroke="#0d1014" strokeWidth="2" />
        <rect x="34" y="18" width="8" height="14" fill="#1eb864" stroke="#0d1014" strokeWidth="2" />
        <rect x="18" y="8" width="8" height="3" fill="#c9fbff" />
      </g>

      {/* SPEED-XD chunky display wordmark */}
      <text
        x="82"
        y="79"
        fill="#f6f2e9"
        stroke="#0c0e12"
        strokeWidth="7"
        paintOrder="stroke fill"
        style={{
          fontFamily: '"Pixelify Sans", sans-serif',
          fontSize: '58px',
          fontWeight: 700,
          letterSpacing: '0.03em',
        }}
      >
        speed
      </text>
      <text
        x="262"
        y="79"
        fill="#3de083"
        stroke="#0c0e12"
        strokeWidth="7"
        paintOrder="stroke fill"
        style={{
          fontFamily: '"Pixelify Sans", sans-serif',
          fontSize: '58px',
          fontWeight: 700,
          letterSpacing: '0.02em',
        }}
      >
        -xd
      </text>

      {/* Subtle emerald top bevel accent line */}
      <rect x="20" y="92" width="364" height="4" fill="#2fb86e" />
      <rect x="262" y="92" width="122" height="4" fill="#38d9f5" />
    </svg>
  );
}

export function HeartIcon({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
      <path
        d="M12 20.5l-1.3-1.2C5.2 14.5 2 11.6 2 8a5 5 0 0 1 5-5c1.8 0 3.5.9 5 2.4C13.5 3.9 15.2 3 17 3a5 5 0 0 1 5 5c0 3.6-3.2 6.5-8.7 11.3L12 20.5z"
        fill={filled ? '#e53935' : '#242730'}
        stroke="#0b0d10"
        strokeWidth="2.4"
        strokeLinejoin="miter"
      />
      {filled && <rect x="6" y="6" width="3" height="3" fill="#ff9e9b" />}
    </svg>
  );
}

export function PickaxeIcon({ tier }: { tier: number }) {
  const t = PICKAXE_TIERS[Math.min(tier, PICKAXE_TIERS.length - 1)];
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
      <path d="M5 19L15 9" stroke="#0b0d10" strokeWidth="5" strokeLinecap="square" />
      <path d="M5 19L15 9" stroke="#9e6d3f" strokeWidth="2.6" strokeLinecap="square" />
      <path
        d="M8 4h8l4 4v8h-4V9l-2-2H8V4z"
        fill={t.color}
        stroke="#0b0d10"
        strokeWidth="2"
        strokeLinejoin="miter"
      />
      <rect x="9" y="5" width="5" height="2" fill={t.highlight} />
    </svg>
  );
}

export function BlockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" fill="#707680" stroke="#0b0d10" strokeWidth="2.4" />
      <rect x="5" y="5" width="6" height="4" fill="#9aa1ad" />
      <rect x="13" y="5" width="6" height="4" fill="#5e636d" />
      <rect x="5" y="11" width="8" height="4" fill="#575c66" />
      <rect x="15" y="11" width="4" height="4" fill="#89909c" />
      <rect x="5" y="16" width="14" height="3" fill="#464b54" />
    </svg>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M11 5L6 9H3v6h3l5 4V5z" fill="currentColor" stroke="#0b0d10" strokeWidth="1.2" />
      {muted ? (
        <>
          <line x1="16" y1="9" x2="21" y2="15" strokeLinecap="square" />
          <line x1="21" y1="9" x2="16" y2="15" strokeLinecap="square" />
        </>
      ) : (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="square" />
          <path d="M18.5 5.5a9 9 0 0 1 0 13" strokeLinecap="square" />
        </>
      )}
    </svg>
  );
}

export function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" stroke="#0b0d10" strokeWidth="1.2" />
      <rect x="14" y="5" width="4" height="14" stroke="#0b0d10" strokeWidth="1.2" />
    </svg>
  );
}

export function RestartIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <path d="M4 12a8 8 0 1 0 2.6-5.9L4 9" strokeLinecap="square" />
      <path d="M4 4v5h5" strokeLinecap="square" />
    </svg>
  );
}

export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" fill="currentColor" opacity="0.25" />
      <rect x="5" y="11" width="14" height="10" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
