import { useCallback, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { GameCanvas, type GameCanvasHandle } from './components/GameCanvas';
import {
  BASE_OBSTACLE_SPEED,
  MILESTONE_SCORE_STEP,
  SPEED_INCREMENT_PER_MILESTONE,
} from './game/constants';
import { soundManager } from './game/sound';
import type { HudSnapshot } from './game/types';

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

const INITIAL_HUD: HudSnapshot = {
  gameState: 'TITLE_MENU',
  score: 0,
  bestScore: 0,
  isNewBest: false,
  elapsedSeconds: 0,
  level: 1,
  obstacleSpeed: BASE_OBSTACLE_SPEED,
  nextMilestoneScore: MILESTONE_SCORE_STEP,
  milestoneProgress: 0,
  obstaclesDodged: 0,
};

export default function App() {
  const gameRef = useRef<GameCanvasHandle | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const handleHudUpdate = useCallback((snapshot: HudSnapshot) => {
    setHud(snapshot);
  }, []);

  const handleToggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundManager.setEnabled(next);
  };

  const handlePrimaryAction = () => {
    if (hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED') {
      gameRef.current?.togglePause();
    } else {
      gameRef.current?.startGame();
    }
  };

  const handleRestart = () => {
    gameRef.current?.restartGame();
  };

  const pointsRemaining = Math.max(0, hud.nextMilestoneScore - hud.score);
  const speedMultiplier = (hud.obstacleSpeed / BASE_OBSTACLE_SPEED).toFixed(2);

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#F1F5F9] flex flex-col">
      {/* Clean single-row compact top bar */}
      <header className="w-full border-b border-[#1E232C] bg-[#0F1115]">
        <div className="mx-auto flex max-w-[1040px] items-center justify-between gap-8 px-6 py-3.5">
          <span className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            APEX LANE
          </span>

          <div className="hidden sm:flex items-center gap-3 text-xs text-[#94A3B8] whitespace-nowrap">
            <span>Score</span>
            <span className="font-mono font-semibold text-white tabular-nums">
              {hud.score}
            </span>
            <span aria-hidden="true">·</span>
            <span>Level {hud.level}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {Math.round(hud.obstacleSpeed)} px/s
            </span>
          </div>

          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            className="inline-flex items-center gap-2 rounded-lg border border-[#2A303A] bg-[#171A21] px-3.5 py-2 text-xs font-medium text-[#E2E8F0] transition-colors duration-150 hover:bg-[#1F242E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#94A3B8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {soundEnabled ? (
              <>
                <Volume2 className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
                <span>Sound On</span>
              </>
            ) : (
              <>
                <VolumeX className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
                <span>Sound Off</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main focal game arena + adjacent unobtrusive HUD */}
      <main className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col lg:flex-row items-center lg:items-start justify-center gap-8 px-4 sm:px-6 py-6 lg:py-8">
        {/* Left / Center Dominant Anchor: HTML5 Canvas Highway */}
        <section className="w-full max-w-[480px] shrink-0" aria-label="Game playfield">
          <GameCanvas ref={gameRef} hud={hud} onHudUpdate={handleHudUpdate} />

          {/* Touch-friendly horizontal steering controls for mobile & tablet */}
          <div className="mt-4 grid grid-cols-2 gap-3 lg:hidden">
            <button
              type="button"
              onPointerDown={() => gameRef.current?.setTouchSteer('left', true)}
              onPointerUp={() => gameRef.current?.setTouchSteer('left', false)}
              onPointerLeave={() => gameRef.current?.setTouchSteer('left', false)}
              onPointerCancel={() => gameRef.current?.setTouchSteer('left', false)}
              className="flex h-12 items-center justify-center gap-2 rounded-lg border border-[#2A303A] bg-[#171A21] text-sm font-semibold text-[#F1F5F9] active:bg-[#252B36] select-none touch-none"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Steer Left</span>
            </button>
            <button
              type="button"
              onPointerDown={() => gameRef.current?.setTouchSteer('right', true)}
              onPointerUp={() => gameRef.current?.setTouchSteer('right', false)}
              onPointerLeave={() => gameRef.current?.setTouchSteer('right', false)}
              onPointerCancel={() => gameRef.current?.setTouchSteer('right', false)}
              className="flex h-12 items-center justify-center gap-2 rounded-lg border border-[#2A303A] bg-[#171A21] text-sm font-semibold text-[#F1F5F9] active:bg-[#252B36] select-none touch-none"
            >
              <span>Steer Right</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>

        {/* Right Side Instrument HUD (single elevation, never overlaps canvas) */}
        <aside
          aria-label="Game scoreboard and controls"
          className="w-full max-w-[480px] lg:max-w-[340px] rounded-xl border border-[#242A34] bg-[#161920] p-6 flex flex-col gap-6"
        >
          {/* Live Score & Time */}
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-[#94A3B8]">Score</span>
              <span className="text-xs text-[#94A3B8] tabular-nums">
                Best {hud.bestScore}
              </span>
            </div>
            <div className="mt-1 font-mono text-5xl font-bold tracking-tight text-white tabular-nums">
              {hud.score}
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-[#94A3B8] tabular-nums">
              <span>Time {formatTimer(hud.elapsedSeconds)}</span>
              <span aria-hidden="true">·</span>
              <span>Cleared {hud.obstaclesDodged}</span>
            </div>
          </div>

          <hr className="border-[#242A34]" />

          {/* Difficulty & Milestone Speed Progression */}
          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-[#94A3B8]">Difficulty Level</span>
              <span className="font-mono text-sm font-semibold text-[#F59E0B] tabular-nums">
                Level {hud.level}
              </span>
            </div>

            <div className="mt-3 flex items-baseline justify-between text-xs">
              <span className="text-[#CBD5E1]">Obstacle Speed</span>
              <span className="font-mono font-semibold text-white tabular-nums">
                {Math.round(hud.obstacleSpeed)} px/s ({speedMultiplier}x)
              </span>
            </div>

            {/* Milestone Progress Bar */}
            <div className="mt-4">
              <div className="flex items-baseline justify-between text-xs text-[#94A3B8] tabular-nums">
                <span>Next milestone at {hud.nextMilestoneScore} pts</span>
                <span>{pointsRemaining} left</span>
              </div>
              <div
                className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#242A34]"
                role="progressbar"
                aria-valuenow={Math.round(hud.milestoneProgress * 100)}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progress toward next speed milestone"
              >
                <svg
                  className="block h-full w-full"
                  viewBox="0 0 100 8"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  <rect
                    x="0"
                    y="0"
                    width={Math.max(0, Math.min(100, hud.milestoneProgress * 100))}
                    height="8"
                    rx="4"
                    fill="#F59E0B"
                  />
                </svg>
              </div>
              <p className="mt-2 text-xs text-[#94A3B8]">
                Every {MILESTONE_SCORE_STEP} points adds +{SPEED_INCREMENT_PER_MILESTONE} px/s to
                obstacle speed.
              </p>
            </div>
          </div>

          <hr className="border-[#242A34]" />

          {/* Action Controls */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#E63946] px-4 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#DC2626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946] whitespace-nowrap cursor-pointer"
            >
              {hud.gameState === 'PLAYING' ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : hud.gameState === 'PAUSED' ? (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Resume</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>Start Game</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleRestart}
              aria-label="Restart game"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#2A303A] bg-[#1D222B] px-4 py-2.5 text-sm font-medium text-[#E2E8F0] transition-colors duration-150 hover:bg-[#262C37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#94A3B8] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>

          <hr className="border-[#242A34]" />

          {/* Clean Controls Reference */}
          <div className="space-y-2.5 text-xs">
            <h2 className="font-semibold text-[#E2E8F0]">Controls</h2>
            <div className="flex items-center justify-between text-[#94A3B8]">
              <span>Steer horizontally</span>
              <span className="font-mono text-[#E2E8F0]">← / → or A / D</span>
            </div>
            <div className="flex items-center justify-between text-[#94A3B8]">
              <span>Pause or resume</span>
              <span className="font-mono text-[#E2E8F0]">Space / P</span>
            </div>
            <div className="flex items-center justify-between text-[#94A3B8]">
              <span>Start or play again</span>
              <span className="font-mono text-[#E2E8F0]">Enter</span>
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
