import React from 'react';
import { formatDelta, formatTime } from '../game/rules';
import { HudSnapshot, PICKAXE_TIERS } from '../game/types';
import {
  BlockIcon,
  HeartIcon,
  PauseIcon,
  PickaxeIcon,
  RestartIcon,
  SoundIcon,
} from './HudIcons';

interface GameHudProps {
  hud: HudSnapshot;
  timerRef: React.RefObject<HTMLSpanElement | null>;
  hasteBarRef: React.RefObject<HTMLDivElement | null>;
  hasteGhostRef: React.RefObject<HTMLDivElement | null>;
  progressMarkerRef: React.RefObject<HTMLDivElement | null>;
  ghostMarkerRef: React.RefObject<HTMLDivElement | null>;
  onToggleMute: () => void;
  onRestart: () => void;
  onPause: () => void;
  onVirtualControl: (action: 'left' | 'right' | 'jump' | 'mine' | 'place' | 'dash', pressed: boolean) => void;
}

export function GameHud({
  hud,
  timerRef,
  hasteBarRef,
  hasteGhostRef,
  progressMarkerRef,
  ghostMarkerRef,
  onToggleMute,
  onRestart,
  onPause,
  onVirtualControl,
}: GameHudProps) {
  const tier = PICKAXE_TIERS[Math.min(hud.pickaxeTier, PICKAXE_TIERS.length - 1)];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top 3 perimeter clusters — zero blur, >= 85% clear viewport */}
      <div className="flex items-start justify-between gap-2">
        {/* Top-Left: Hearts + Pickaxe + Blocks + Haste Bar */}
        <div className="voxel-panel flex flex-col gap-1.5 px-3 py-2 min-w-[164px]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-0.5" aria-label={`HP ${hud.hp} of ${hud.maxHp}`}>
              {Array.from({ length: hud.maxHp }).map((_, i) => (
                <HeartIcon key={i} filled={i < hud.hp} />
              ))}
            </div>
            <div className="flex items-center gap-1.5" aria-label={`Blocks ${hud.blocks}`}>
              <BlockIcon />
              <span className="font-mono text-base font-bold tabular-nums text-[#f4f1ea] hud-text-shadow">
                {hud.blocks}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PickaxeIcon tier={hud.pickaxeTier} />
            <div className="flex-1 flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-[10px] font-bold tracking-wider uppercase text-[#c8cdd6]">
                <span>{tier.name}</span>
                <span>Haste</span>
              </div>
              <div className="relative h-2.5 w-full bg-[#101216] border border-[#07080a] overflow-hidden">
                {/* Delayed trailing drain ghost bar */}
                <div
                  ref={hasteGhostRef}
                  className="absolute inset-0 origin-left bg-[#f4f1ea]/45"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.haste / 100))})` }}
                />
                <div
                  ref={hasteBarRef}
                  className="absolute inset-0 origin-left bg-[#2ee07d]"
                  style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.haste / 100))})` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Top-Center: Speedrun Split Timer */}
        <div className="flex flex-col items-center gap-1">
          <div className="voxel-panel px-4 py-1.5 flex items-baseline gap-2.5">
            <span
              ref={timerRef}
              className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight text-[#f6f2e9] hud-text-shadow"
              aria-label="Run Timer"
            >
              {formatTime(hud.endTime)}
            </span>
            {hud.bestTime !== null && (
              <span className="hidden sm:inline font-mono text-[11px] font-medium tabular-nums text-[#9aa3b2]">
                PB {formatTime(hud.bestTime)}
              </span>
            )}
          </div>
          {hud.lastSplitLabel && (
            <div
              key={hud.lastSplitKey}
              className="font-mono text-xs font-bold tabular-nums px-2 py-0.5 bg-[#12151a]/90 border border-[#0b0d10] hud-text-shadow"
              style={{
                color:
                  hud.lastSplitDelta === null
                    ? '#ffd452'
                    : hud.lastSplitDelta <= 0
                    ? '#3ef08e'
                    : '#ff9659',
              }}
            >
              {hud.lastSplitLabel}
              {hud.lastSplitDelta !== null ? ` ${formatDelta(hud.lastSplitDelta)}` : ''}
            </div>
          )}
        </div>

        {/* Top-Right: Compact square utility controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="voxel-button-secondary w-10 h-10 flex items-center justify-center cursor-pointer"
            aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            title="Mute (M)"
          >
            <SoundIcon muted={hud.muted} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="voxel-button-secondary w-10 h-10 flex items-center justify-center cursor-pointer"
            aria-label="Restart run"
            title="Restart (R)"
          >
            <RestartIcon />
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="voxel-button-secondary w-10 h-10 flex items-center justify-center cursor-pointer"
            aria-label="Pause game"
            title="Pause (P / Esc)"
          >
            <PauseIcon />
          </button>
        </div>
      </div>

      {/* Bottom Area: Course Progress Ribbon + Touch Controls (mobile only) */}
      <div className="flex flex-col items-center gap-2.5">
        {/* Mobile Touch Controls */}
        <div className="pointer-events-auto flex sm:hidden w-full items-end justify-between px-1 pb-1">
          <div className="flex gap-2">
            <button
              type="button"
              onPointerDown={() => onVirtualControl('left', true)}
              onPointerUp={() => onVirtualControl('left', false)}
              onPointerLeave={() => onVirtualControl('left', false)}
              onPointerCancel={() => onVirtualControl('left', false)}
              className="voxel-button-secondary w-12 h-12 flex items-center justify-center font-mono font-bold text-lg"
              aria-label="Move Left"
            >
              ←
            </button>
            <button
              type="button"
              onPointerDown={() => onVirtualControl('right', true)}
              onPointerUp={() => onVirtualControl('right', false)}
              onPointerLeave={() => onVirtualControl('right', false)}
              onPointerCancel={() => onVirtualControl('right', false)}
              className="voxel-button-secondary w-12 h-12 flex items-center justify-center font-mono font-bold text-lg"
              aria-label="Move Right"
            >
              →
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onPointerDown={() => onVirtualControl('mine', true)}
              onPointerUp={() => onVirtualControl('mine', false)}
              onPointerLeave={() => onVirtualControl('mine', false)}
              className="voxel-button-secondary h-11 px-3 font-mono text-xs font-bold"
              aria-label="Mine Block"
            >
              Mine
            </button>
            <button
              type="button"
              onPointerDown={() => onVirtualControl('place', true)}
              onPointerUp={() => onVirtualControl('place', false)}
              className="voxel-button-secondary h-11 px-3 font-mono text-xs font-bold"
              aria-label="Place Block"
            >
              Place
            </button>
            <button
              type="button"
              onPointerDown={() => onVirtualControl('dash', true)}
              onPointerUp={() => onVirtualControl('dash', false)}
              className="voxel-button-secondary h-11 px-3 font-mono text-xs font-bold"
              aria-label="Dash"
            >
              Dash
            </button>
            <button
              type="button"
              onPointerDown={() => onVirtualControl('jump', true)}
              onPointerUp={() => onVirtualControl('jump', false)}
              onPointerLeave={() => onVirtualControl('jump', false)}
              className="voxel-button-primary h-11 px-3 font-mono text-xs font-bold"
              aria-label="Jump"
            >
              Jump
            </button>
          </div>
        </div>

        {/* Thin horizontal course progress ribbon */}
        <div className="w-full max-w-[360px] flex items-center gap-2">
          <span className="hidden sm:inline font-mono text-[10px] font-bold uppercase tracking-wider text-[#d4d8df] hud-text-shadow">
            {hud.stageName}
          </span>
          <div className="relative flex-1 h-2 bg-[#14171d]/90 border border-[#0b0d10]">
            {/* Checkpoint pips at 33 / 64 / 90 approximate course spacing */}
            {[0.32, 0.64, 0.9].map((pos, i) => (
              <div
                key={i}
                className="absolute top-[-3px] w-1.5 h-3 border border-[#0b0d10]"
                style={{
                  left: `${pos * 100}%`,
                  backgroundColor: hud.checkpoints[i] ? '#3ef08e' : '#586070',
                }}
              />
            ))}
            {/* Portal marker at right end */}
            <div className="absolute right-[-3px] top-[-4px] w-2 h-3.5 bg-[#a855f7] border border-[#0b0d10]" />
            {/* Ghost marker */}
            <div
              ref={ghostMarkerRef}
              className="absolute top-[-3px] w-2 h-3 bg-[#48e5ff] border border-[#0b0d10] -translate-x-1/2 opacity-0 transition-opacity"
            />
            {/* Player marker */}
            <div
              ref={progressMarkerRef}
              className="absolute top-[-4px] w-2.5 h-3.5 bg-[#3de083] border border-[#0b0d10] -translate-x-1/2"
              style={{ left: `${(hud.progress * 100).toFixed(2)}%` }}
            />
          </div>
          <span className="font-mono text-[10px] font-bold tabular-nums text-[#f4f1ea] hud-text-shadow w-8 text-right">
            {hud.distancePercent}%
          </span>
        </div>
      </div>
    </div>
  );
}
