import React from 'react';
import { computeMedal, formatTime } from '../game/rules';
import { STAGE_CONFIGS } from '../game/stages';
import { GameMode, HudSnapshot } from '../game/types';
import { LockIcon, SpeedXdLogo } from './HudIcons';

interface TitleOverlayProps {
  hud: HudSnapshot;
  onStart: () => void;
  onSelectStage: (idx: number) => void;
}

export function TitleOverlay({ hud, onStart, onSelectStage }: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-9">
      {/* Upper calm negative-space region holds Title Lockup + Primary CTA */}
      <div className="flex flex-col items-center sm:items-start gap-4 pt-1 sm:pt-3 max-w-xl">
        <SpeedXdLogo />

        <div className="pointer-events-auto flex flex-col sm:flex-row items-center sm:items-center gap-3 w-full sm:w-auto">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="voxel-button-primary px-9 py-3.5 font-display text-2xl font-bold tracking-wide cursor-pointer whitespace-nowrap shrink-0"
          >
            Play Run
          </button>
          {hud.bestTime !== null && (
            <div className="font-mono text-sm font-bold tabular-nums text-[#f6f2e9] hud-text-shadow px-2">
              Best {formatTime(hud.bestTime)}
            </div>
          )}
        </div>

        {/* Compact Stage Selector */}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center sm:justify-start gap-2">
          {STAGE_CONFIGS.map((stage) => {
            const locked = stage.index > hud.highestUnlockedStage;
            const active = stage.index === hud.stageIndex;
            return (
              <button
                key={stage.id}
                type="button"
                disabled={locked}
                onClick={() => onSelectStage(stage.index)}
                className={`px-3.5 py-2 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                  active ? 'voxel-button-primary' : 'voxel-button-secondary'
                }`}
              >
                {locked && <LockIcon />}
                <span>{stage.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Single flat borderless control hint anchored in bottom safe margin */}
      <div className="flex justify-center">
        <p className="font-mono text-[11px] sm:text-xs font-medium tracking-wide text-[#f6f2e9] hud-text-shadow text-center">
          A/D Move · Space Jump · Click/F Mine · R-Click/E Place · Shift Dash · R Reset
        </p>
      </div>
    </div>
  );
}

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function PauseModal({ hud, onResume, onRestart, onTitle }: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div className="voxel-panel w-full max-w-sm p-6 flex flex-col gap-5" role="dialog" aria-modal="true" aria-label="Game Paused">
        <div className="text-center">
          <h2 className="font-display text-3xl font-bold text-[#f6f2e9] hud-text-shadow">Paused</h2>
          <p className="text-xs text-[#b0b7c3] mt-1">
            {hud.stageName} · {hud.distancePercent}% complete
          </p>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="voxel-button-primary py-3 font-display text-lg font-bold cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="voxel-button-secondary py-2.5 text-sm font-bold cursor-pointer"
          >
            Restart Stage
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="voxel-button-secondary py-2.5 text-sm font-bold cursor-pointer"
          >
            Title Screen
          </button>
        </div>
      </div>
    </div>
  );
}

interface EndModalProps {
  hud: HudSnapshot;
  onRestart: () => void;
  onNextStage: () => void;
  onTitle: () => void;
}

export function EndModal({ hud, onRestart, onNextStage, onTitle }: EndModalProps) {
  const isVictory = hud.mode === GameMode.VICTORY;
  const stageConfig = STAGE_CONFIGS[hud.stageIndex];
  const medal = isVictory ? computeMedal(hud.endTime, stageConfig.parTime) : null;
  const hasNextStage = hud.stageIndex < STAGE_CONFIGS.length - 1;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
      <div
        className="voxel-panel w-full max-w-md p-6 flex flex-col gap-5"
        role="dialog"
        aria-modal="true"
        aria-label={isVictory ? 'Stage Clear' : 'Game Over'}
      >
        <div className="text-center">
          <h2
            className="font-display text-3xl sm:text-4xl font-bold hud-text-shadow"
            style={{ color: isVictory ? '#3de083' : '#ff6b6b' }}
          >
            {isVictory ? 'Portal Reached' : 'Run Ended'}
          </h2>
          <p className="text-xs text-[#b8bfcc] mt-1">
            {hud.stageName}
            {isVictory && hud.isNewBest ? ' · New Personal Best' : ''}
            {isVictory && medal ? ` · ${medal}` : ''}
          </p>
        </div>

        {/* 3 outcome-matched tabular stat tiles */}
        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="bg-[#12151a] border border-[#0a0c0f] px-2.5 py-3">
            <div className="text-[10px] uppercase tracking-wider text-[#9099a8] font-bold">
              {isVictory ? 'Clear Time' : 'Distance'}
            </div>
            <div className="font-mono text-lg sm:text-xl font-bold tabular-nums text-[#f6f2e9] mt-0.5">
              {isVictory ? formatTime(hud.endTime) : `${hud.distancePercent}%`}
            </div>
          </div>
          <div className="bg-[#12151a] border border-[#0a0c0f] px-2.5 py-3">
            <div className="text-[10px] uppercase tracking-wider text-[#9099a8] font-bold">
              {isVictory ? 'Best' : 'Blocks'}
            </div>
            <div className="font-mono text-lg sm:text-xl font-bold tabular-nums text-[#f6f2e9] mt-0.5">
              {isVictory ? (hud.bestTime !== null ? formatTime(hud.bestTime) : '--') : hud.blocksMined}
            </div>
          </div>
          <div className="bg-[#12151a] border border-[#0a0c0f] px-2.5 py-3">
            <div className="text-[10px] uppercase tracking-wider text-[#9099a8] font-bold">
              {isVictory ? 'Ores' : 'Time'}
            </div>
            <div className="font-mono text-lg sm:text-xl font-bold tabular-nums text-[#f6f2e9] mt-0.5">
              {isVictory ? hud.oresBroken : formatTime(hud.endTime)}
            </div>
          </div>
        </div>

        {/* Checkpoint split breakdown on Victory */}
        {isVictory && (
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#c4cbd6] px-1">
            {hud.endSplits.map((t, i) => (
              <span key={i}>
                CP{i + 1}: {t !== null ? formatTime(t) : '--'}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          {isVictory && hasNextStage ? (
            <>
              <button
                type="button"
                data-start="true"
                onClick={onNextStage}
                className="voxel-button-primary flex-1 py-3 font-display text-lg font-bold cursor-pointer"
              >
                Next Stage
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="voxel-button-secondary py-3 px-4 text-sm font-bold cursor-pointer"
              >
                Retry
              </button>
            </>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="voxel-button-primary flex-1 py-3 font-display text-lg font-bold cursor-pointer"
            >
              {isVictory ? 'Play Again' : 'Try Again'}
            </button>
          )}
          <button
            type="button"
            onClick={onTitle}
            className="voxel-button-secondary py-3 px-4 text-sm font-bold cursor-pointer"
          >
            Title
          </button>
        </div>
      </div>
    </div>
  );
}
