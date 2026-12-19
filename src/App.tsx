/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { EndModal, PauseModal, TitleOverlay } from './components/Overlays';
import { GameEngine } from './game/engine';
import { GameMode, HudSnapshot, MAX_HP } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  mode: GameMode.TITLE,
  stageIndex: 0,
  stageName: 'Overworld Gorge',
  biome: 'overworld',
  hp: MAX_HP,
  maxHp: MAX_HP,
  blocks: 12,
  oresBroken: 0,
  blocksMined: 0,
  pickaxeTier: 0,
  haste: 0,
  dashReady: 1,
  muted: false,
  progress: 0,
  ghostProgress: null,
  checkpoints: [false, false, false],
  bestTime: null,
  lastSplitDelta: null,
  lastSplitLabel: null,
  lastSplitKey: 0,
  damageTaken: 0,
  timerRunning: false,
  isNewBest: false,
  highestUnlockedStage: 0,
  endTime: 0,
  endSplits: [null, null, null],
  distancePercent: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const timerRef = useRef<HTMLSpanElement | null>(null);
  const hasteBarRef = useRef<HTMLDivElement | null>(null);
  const hasteGhostRef = useRef<HTMLDivElement | null>(null);
  const progressMarkerRef = useRef<HTMLDivElement | null>(null);
  const ghostMarkerRef = useRef<HTMLDivElement | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setDomRefs({
      timerEl: timerRef.current,
      hasteBarEl: hasteBarRef.current,
      hasteGhostEl: hasteGhostRef.current,
      progressMarkerEl: progressMarkerRef.current,
      ghostMarkerEl: ghostMarkerRef.current,
    });
  }, [hud.mode]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#16181d]">
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        tabIndex={0}
        className="pixel-crisp block w-full h-full outline-none cursor-crosshair"
        aria-label="speed-xd game canvas"
      />

      {hud.mode === GameMode.TITLE && (
        <TitleOverlay
          hud={hud}
          onStart={() => engineRef.current?.startRun()}
          onSelectStage={(idx) => engineRef.current?.selectStagePreview(idx)}
        />
      )}

      {(hud.mode === GameMode.PLAYING || hud.mode === GameMode.PAUSED) && (
        <GameHud
          hud={hud}
          timerRef={timerRef}
          hasteBarRef={hasteBarRef}
          hasteGhostRef={hasteGhostRef}
          progressMarkerRef={progressMarkerRef}
          ghostMarkerRef={ghostMarkerRef}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onRestart={() => engineRef.current?.startRun()}
          onPause={() => engineRef.current?.pause()}
          onVirtualControl={(action, pressed) => engineRef.current?.setVirtualControl(action, pressed)}
        />
      )}

      {hud.mode === GameMode.PAUSED && (
        <PauseModal
          hud={hud}
          onResume={() => engineRef.current?.resume()}
          onRestart={() => engineRef.current?.startRun()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}

      {(hud.mode === GameMode.VICTORY || hud.mode === GameMode.DEFEAT) && (
        <EndModal
          hud={hud}
          onRestart={() => engineRef.current?.startRun()}
          onNextStage={() => engineRef.current?.nextStage()}
          onTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
