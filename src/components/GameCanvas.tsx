import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react';
import {
  BEST_SCORE_STORAGE_KEY,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CAR_BASE_STEER_SPEED,
  CAR_HEIGHT,
  CAR_HITBOX_INSET_X,
  CAR_HITBOX_INSET_Y,
  CAR_WIDTH,
  CAR_Y,
  MILESTONE_SCORE_STEP,
  POINTS_PER_SECOND,
  ROAD_LEFT,
  ROAD_RIGHT,
  ROAD_WIDTH,
  getLevelForScore,
  getObstacleSpeedForLevel,
  getSpawnIntervalForLevel,
} from '../game/constants';
import { renderGameFrame } from '../game/renderer';
import { soundManager } from '../game/sound';
import type {
  Car,
  GameState,
  HudSnapshot,
  MilestoneBanner,
  Obstacle,
  ObstacleVariant,
  Particle,
} from '../game/types';

export interface GameCanvasHandle {
  startGame: () => void;
  togglePause: () => void;
  restartGame: () => void;
  setTouchSteer: (direction: 'left' | 'right', active: boolean) => void;
}

interface GameCanvasProps {
  hud: HudSnapshot;
  onHudUpdate: (snapshot: HudSnapshot) => void;
}

function readStoredBestScore(): number {
  try {
    const raw = window.localStorage.getItem(BEST_SCORE_STORAGE_KEY);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeStoredBestScore(score: number): void {
  try {
    window.localStorage.setItem(BEST_SCORE_STORAGE_KEY, String(score));
  } catch {
    // Ignore storage failures in restricted contexts
  }
}

function createInitialCar(): Car {
  return {
    x: (CANVAS_WIDTH - CAR_WIDTH) / 2,
    y: CAR_Y,
    width: CAR_WIDTH,
    height: CAR_HEIGHT,
    vx: 0,
    tilt: 0,
  };
}

function hasCarObstacleCollision(car: Car, obs: Obstacle): boolean {
  const carLeft = car.x + CAR_HITBOX_INSET_X;
  const carRight = car.x + car.width - CAR_HITBOX_INSET_X;
  const carTop = car.y + CAR_HITBOX_INSET_Y;
  const carBottom = car.y + car.height - CAR_HITBOX_INSET_Y;

  return (
    carLeft < obs.x + obs.width &&
    carRight > obs.x &&
    carTop < obs.y + obs.height &&
    carBottom > obs.y
  );
}

export const GameCanvas = forwardRef<GameCanvasHandle, GameCanvasProps>(function GameCanvas(
  { hud, onHudUpdate },
  ref
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onHudUpdateRef = useRef(onHudUpdate);
  onHudUpdateRef.current = onHudUpdate;

  // Mutable simulation state kept in a single ref for crisp 60fps Canvas performance
  const simRef = useRef<{
    gameState: GameState;
    car: Car;
    obstacles: Obstacle[];
    particles: Particle[];
    nextObstacleId: number;
    roadOffset: number;
    elapsedSeconds: number;
    score: number;
    bestScore: number;
    isNewBest: boolean;
    level: number;
    obstacleSpeed: number;
    obstaclesDodged: number;
    spawnTimer: number;
    shakeIntensity: number;
    hitFlashAlpha: number;
    milestoneBanner: MilestoneBanner | null;
    lastHudSyncMs: number;
    keys: {
      left: boolean;
      right: boolean;
      touchLeft: boolean;
      touchRight: boolean;
    };
  }>({
    gameState: 'TITLE_MENU',
    car: createInitialCar(),
    obstacles: [],
    particles: [],
    nextObstacleId: 1,
    roadOffset: 0,
    elapsedSeconds: 0,
    score: 0,
    bestScore: readStoredBestScore(),
    isNewBest: false,
    level: 1,
    obstacleSpeed: getObstacleSpeedForLevel(1),
    obstaclesDodged: 0,
    spawnTimer: 0.45,
    shakeIntensity: 0,
    hitFlashAlpha: 0,
    milestoneBanner: null,
    lastHudSyncMs: 0,
    keys: {
      left: false,
      right: false,
      touchLeft: false,
      touchRight: false,
    },
  });

  const emitHudSnapshot = useCallback((force = false) => {
    const sim = simRef.current;
    const now = performance.now();
    if (!force && now - sim.lastHudSyncMs < 50) return;
    sim.lastHudSyncMs = now;

    const currentMilestoneBase = (sim.level - 1) * MILESTONE_SCORE_STEP;
    const nextMilestoneScore = sim.level * MILESTONE_SCORE_STEP;
    const milestoneProgress = Math.max(
      0,
      Math.min(1, (sim.score - currentMilestoneBase) / MILESTONE_SCORE_STEP)
    );

    onHudUpdateRef.current({
      gameState: sim.gameState,
      score: sim.score,
      bestScore: sim.bestScore,
      isNewBest: sim.isNewBest,
      elapsedSeconds: sim.elapsedSeconds,
      level: sim.level,
      obstacleSpeed: sim.obstacleSpeed,
      nextMilestoneScore,
      milestoneProgress,
      obstaclesDodged: sim.obstaclesDodged,
    });
  }, []);

  const resetAndStart = useCallback(() => {
    const sim = simRef.current;
    sim.gameState = 'PLAYING';
    sim.car = createInitialCar();
    sim.obstacles = [];
    sim.particles = [];
    sim.elapsedSeconds = 0;
    sim.score = 0;
    sim.isNewBest = false;
    sim.level = 1;
    sim.obstacleSpeed = getObstacleSpeedForLevel(1);
    sim.obstaclesDodged = 0;
    sim.spawnTimer = 0.4;
    sim.shakeIntensity = 0;
    sim.hitFlashAlpha = 0;
    sim.milestoneBanner = null;
    soundManager.playStart();
    emitHudSnapshot(true);
  }, [emitHudSnapshot]);

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (sim.gameState === 'PLAYING') {
      sim.gameState = 'PAUSED';
      sim.keys.left = false;
      sim.keys.right = false;
      sim.keys.touchLeft = false;
      sim.keys.touchRight = false;
      emitHudSnapshot(true);
    } else if (sim.gameState === 'PAUSED') {
      sim.gameState = 'PLAYING';
      emitHudSnapshot(true);
    }
  }, [emitHudSnapshot]);

  useImperativeHandle(
    ref,
    () => ({
      startGame: resetAndStart,
      togglePause,
      restartGame: resetAndStart,
      setTouchSteer: (direction, active) => {
        if (direction === 'left') {
          simRef.current.keys.touchLeft = active;
        } else {
          simRef.current.keys.touchRight = active;
        }
      },
    }),
    [resetAndStart, togglePause]
  );

  // Sync initial HUD snapshot on mount
  useEffect(() => {
    emitHudSnapshot(true);
  }, [emitHudSnapshot]);

  // Keyboard controls (ArrowLeft / ArrowRight, A / D, Space / P, Enter)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const sim = simRef.current;
      const key = event.key;

      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        event.preventDefault();
        sim.keys.left = true;
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        event.preventDefault();
        sim.keys.right = true;
      } else if (key === ' ' || key === 'p' || key === 'P' || key === 'Escape') {
        if (sim.gameState === 'PLAYING' || sim.gameState === 'PAUSED') {
          event.preventDefault();
          togglePause();
        } else if (key === ' ' && (sim.gameState === 'TITLE_MENU' || sim.gameState === 'GAME_OVER')) {
          event.preventDefault();
          resetAndStart();
        }
      } else if (key === 'Enter') {
        if (sim.gameState === 'TITLE_MENU' || sim.gameState === 'GAME_OVER') {
          event.preventDefault();
          resetAndStart();
        }
      }
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      const sim = simRef.current;
      const key = event.key;
      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        sim.keys.left = false;
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        sim.keys.right = false;
      }
    };

    const handleBlur = () => {
      const sim = simRef.current;
      sim.keys.left = false;
      sim.keys.right = false;
      sim.keys.touchLeft = false;
      sim.keys.touchRight = false;
      if (sim.gameState === 'PLAYING') {
        sim.gameState = 'PAUSED';
        emitHudSnapshot(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [emitHudSnapshot, resetAndStart, togglePause]);

  // Main requestAnimationFrame loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Configure crisp Retina DPR canvas sizing
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = CANVAS_WIDTH * dpr;
    canvas.height = CANVAS_HEIGHT * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const spawnObstacle = () => {
      const sim = simRef.current;
      const variants: ObstacleVariant[] = ['barrier', 'block', 'heavy'];
      const variant = variants[Math.floor(Math.random() * variants.length)];

      const minWidth = 64;
      const maxWidth = Math.min(132, 92 + sim.level * 5);
      const width = Math.round(minWidth + Math.random() * (maxWidth - minWidth));
      const height = variant === 'barrier' ? 28 : variant === 'heavy' ? 42 : 34;

      const margin = 10;
      const minX = ROAD_LEFT + margin;
      const maxX = ROAD_RIGHT - margin - width;

      // Ensure a fair navigable gap relative to any recently spawned top obstacle
      const recentTopObstacle = sim.obstacles.find((o) => o.y < 145);
      let x = minX + Math.random() * (maxX - minX);

      if (recentTopObstacle) {
        const minSafeGap = CAR_WIDTH * 2.15;
        let placed = false;
        for (let attempt = 0; attempt < 8; attempt++) {
          const candidateX = minX + Math.random() * (maxX - minX);
          const leftGap = candidateX - ROAD_LEFT;
          const rightGap = ROAD_RIGHT - (candidateX + width);
          const betweenRight = candidateX - (recentTopObstacle.x + recentTopObstacle.width);
          const betweenLeft = recentTopObstacle.x - (candidateX + width);

          const hasClearCorridor =
            betweenRight >= minSafeGap ||
            betweenLeft >= minSafeGap ||
            (leftGap >= minSafeGap && recentTopObstacle.x - ROAD_LEFT >= minSafeGap) ||
            (rightGap >= minSafeGap &&
              ROAD_RIGHT - (recentTopObstacle.x + recentTopObstacle.width) >= minSafeGap);

          if (hasClearCorridor) {
            x = candidateX;
            placed = true;
            break;
          }
        }
        if (!placed) {
          // Place on the side opposite the recent obstacle
          const recentCenter = recentTopObstacle.x + recentTopObstacle.width / 2;
          const roadCenter = ROAD_LEFT + ROAD_WIDTH / 2;
          x = recentCenter < roadCenter ? maxX - Math.random() * 40 : minX + Math.random() * 40;
        }
      }

      sim.obstacles.push({
        id: sim.nextObstacleId++,
        x,
        y: -height - 6,
        width,
        height,
        speed: sim.obstacleSpeed,
        variant,
      });
    };

    const spawnCrashParticles = (car: Car, obstacle: Obstacle) => {
      const sim = simRef.current;
      const impactX = Math.max(
        obstacle.x,
        Math.min(car.x + car.width / 2, obstacle.x + obstacle.width)
      );
      const impactY = Math.max(
        obstacle.y,
        Math.min(car.y + 8, obstacle.y + obstacle.height)
      );
      const palette = ['#F59E0B', '#E63946', '#F8FAFC', '#FB923C'];

      for (let i = 0; i < 24; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 70 + Math.random() * 240;
        const maxLife = 0.35 + Math.random() * 0.45;
        sim.particles.push({
          x: impactX,
          y: impactY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: 3 + Math.random() * 4.5,
          alpha: 1,
          color: palette[i % palette.length],
          life: maxLife,
          maxLife,
        });
      }
    };

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      // Clamp delta time to avoid sudden jumps after background tab switch
      const dt = Math.min(rawDt, 0.05);

      const sim = simRef.current;

      if (sim.gameState === 'TITLE_MENU') {
        // Gentle idle road scroll on the title screen
        sim.roadOffset += 110 * dt;
      } else if (sim.gameState === 'PLAYING') {
        // 1. Update elapsed survival time and time-based score
        sim.elapsedSeconds += dt;
        const newScore = Math.floor(sim.elapsedSeconds * POINTS_PER_SECOND);

        if (newScore !== sim.score) {
          sim.score = newScore;

          if (sim.score > sim.bestScore) {
            sim.bestScore = sim.score;
            sim.isNewBest = true;
          }

          // 2. Check score milestone difficulty progression
          const targetLevel = getLevelForScore(sim.score);
          if (targetLevel > sim.level) {
            sim.level = targetLevel;
            sim.obstacleSpeed = getObstacleSpeedForLevel(sim.level);
            // Update active obstacles so the speed-up is immediately felt
            for (const obs of sim.obstacles) {
              obs.speed = sim.obstacleSpeed;
            }
            sim.milestoneBanner = {
              level: sim.level,
              speed: sim.obstacleSpeed,
              remainingTime: 1.65,
              totalTime: 1.65,
            };
            soundManager.playMilestone();
            emitHudSnapshot(true);
          }
        }

        // 3. Scroll road markings in sync with obstacle speed
        sim.roadOffset += sim.obstacleSpeed * dt;

        // 4. Horizontal car movement via arrow keys / touch
        const moveLeft = sim.keys.left || sim.keys.touchLeft;
        const moveRight = sim.keys.right || sim.keys.touchRight;
        const steerDir = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

        // Gently scale steering agility with higher levels so fast play stays fair
        const maxSteerSpeed = CAR_BASE_STEER_SPEED + Math.min(130, (sim.level - 1) * 14);
        const targetVx = steerDir * maxSteerSpeed;

        // Snappy arcade response curve
        const accelFactor = 1 - Math.exp(-22 * dt);
        sim.car.vx += (targetVx - sim.car.vx) * accelFactor;
        if (Math.abs(sim.car.vx) < 2 && steerDir === 0) {
          sim.car.vx = 0;
        }

        sim.car.x += sim.car.vx * dt;

        // Clamp car cleanly inside the playable asphalt lanes
        const minCarX = ROAD_LEFT + 6;
        const maxCarX = ROAD_RIGHT - sim.car.width - 6;
        if (sim.car.x < minCarX) {
          sim.car.x = minCarX;
          sim.car.vx = 0;
        } else if (sim.car.x > maxCarX) {
          sim.car.x = maxCarX;
          sim.car.vx = 0;
        }

        // Subtle visual car tilt when steering
        const targetTilt = (sim.car.vx / maxSteerSpeed) * 0.095;
        sim.car.tilt += (targetTilt - sim.car.tilt) * Math.min(1, 18 * dt);

        // 5. Spawn falling rectangular obstacles
        sim.spawnTimer -= dt;
        if (sim.spawnTimer <= 0) {
          spawnObstacle();
          const interval = getSpawnIntervalForLevel(sim.level);
          // Slight natural rhythm variation (+/- 12%)
          sim.spawnTimer = interval * (0.88 + Math.random() * 0.24);
        }

        // 6. Move obstacles and check AABB collisions
        let collidedObstacle: Obstacle | null = null;
        for (let i = sim.obstacles.length - 1; i >= 0; i--) {
          const obs = sim.obstacles[i];
          obs.y += obs.speed * dt;

          if (!collidedObstacle && hasCarObstacleCollision(sim.car, obs)) {
            collidedObstacle = obs;
          }

          if (obs.y > CANVAS_HEIGHT + 20) {
            sim.obstacles.splice(i, 1);
            sim.obstaclesDodged += 1;
          }
        }

        if (collidedObstacle) {
          sim.gameState = 'GAME_OVER';
          sim.shakeIntensity = 9;
          sim.hitFlashAlpha = 0.34;
          spawnCrashParticles(sim.car, collidedObstacle);
          if (sim.bestScore > 0) {
            writeStoredBestScore(sim.bestScore);
          }
          soundManager.playCrash();
          emitHudSnapshot(true);
        } else {
          emitHudSnapshot(false);
        }

        // 7. Milestone banner timer
        if (sim.milestoneBanner) {
          sim.milestoneBanner.remainingTime -= dt;
          if (sim.milestoneBanner.remainingTime <= 0) {
            sim.milestoneBanner = null;
          }
        }
      }

      // Decay particles, screen shake, and hit flash (still animate cleanly in GAME_OVER)
      if (sim.shakeIntensity > 0) {
        sim.shakeIntensity = Math.max(0, sim.shakeIntensity - 26 * dt);
      }
      if (sim.hitFlashAlpha > 0) {
        sim.hitFlashAlpha = Math.max(0, sim.hitFlashAlpha - 1.3 * dt);
      }
      for (let i = sim.particles.length - 1; i >= 0; i--) {
        const p = sim.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
        p.life -= dt;
        p.alpha = Math.max(0, p.life / p.maxLife);
        if (p.life <= 0) {
          sim.particles.splice(i, 1);
        }
      }

      renderGameFrame(ctx, {
        car: sim.car,
        obstacles: sim.obstacles,
        particles: sim.particles,
        roadOffset: sim.roadOffset,
        level: sim.level,
        obstacleSpeed: sim.obstacleSpeed,
        shakeIntensity: sim.shakeIntensity,
        hitFlashAlpha: sim.hitFlashAlpha,
        milestoneBanner: sim.milestoneBanner,
        isPlaying: sim.gameState === 'PLAYING',
      });

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [emitHudSnapshot]);

  const formatDuration = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const tenths = Math.floor((seconds * 10) % 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  };

  return (
    <div className="relative mx-auto w-full max-w-[480px] aspect-[480/680] rounded-xl overflow-hidden border border-[#2A303A] bg-[#13161C] shadow-2xl shadow-black/50 select-none">
      <canvas
        ref={canvasRef}
        className="block h-full w-full"
        aria-label="Apex Lane HTML5 Canvas racing track"
      />

      {/* TITLE MENU OVERLAY */}
      {hud.gameState === 'TITLE_MENU' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F1115]/82 backdrop-blur-[2px] px-8 text-center">
          <p className="text-xs font-medium tracking-wider text-[#94A3B8]">
            HTML5 Canvas · Endless Highway Dodge
          </p>
          <h2 className="mt-2 font-display text-5xl sm:text-6xl font-bold tracking-tight text-white">
            APEX LANE
          </h2>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#CBD5E1]">
            Steer horizontally with the Left and Right arrow keys to dodge falling obstacles.
            Every 100 points increases obstacle speed.
          </p>

          <button
            type="button"
            onClick={resetAndStart}
            className="mt-7 inline-flex items-center justify-center rounded-lg bg-[#E63946] px-7 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#DC2626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946] whitespace-nowrap cursor-pointer"
          >
            Start Game
          </button>

          <p className="mt-4 text-xs text-[#94A3B8]">
            Press Enter or Space to begin
          </p>
        </div>
      )}

      {/* PAUSED OVERLAY */}
      {hud.gameState === 'PAUSED' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F1115]/80 backdrop-blur-[2px] px-8 text-center">
          <h2 className="font-display text-4xl font-bold tracking-tight text-white">
            PAUSED
          </h2>
          <p className="mt-2 text-sm text-[#94A3B8] tabular-nums">
            Score {hud.score} · Level {hud.level}
          </p>
          <div className="mt-6 flex items-center gap-3">
            <button
              type="button"
              onClick={togglePause}
              className="rounded-lg bg-[#E63946] px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#DC2626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946] whitespace-nowrap cursor-pointer"
            >
              Resume
            </button>
            <button
              type="button"
              onClick={resetAndStart}
              className="rounded-lg border border-[#333B48] bg-[#1C2028] px-5 py-2.5 text-sm font-medium text-[#E2E8F0] transition-colors duration-150 hover:bg-[#252B36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#94A3B8] whitespace-nowrap cursor-pointer"
            >
              Restart
            </button>
          </div>
        </div>
      )}

      {/* GAME OVER OVERLAY */}
      {hud.gameState === 'GAME_OVER' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#0F1115]/86 backdrop-blur-[3px] px-8 text-center">
          <p className="text-xs font-medium text-[#E63946]">
            Collision Detected
          </p>
          <h2 className="mt-1 font-display text-5xl font-bold tracking-tight text-white">
            GAME OVER
          </h2>

          <div className="mt-6 w-full max-w-[280px] border-t border-b border-[#2A303A] py-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-[#94A3B8]">Final Score</span>
              <span className="font-mono text-2xl font-bold text-white tabular-nums">
                {hud.score}
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between text-xs">
              <span className="text-[#94A3B8]">Best Score</span>
              <span className="font-mono font-semibold text-[#F1F5F9] tabular-nums">
                {hud.bestScore}
                {hud.isNewBest && hud.score > 0 ? ' · New Best' : ''}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between text-xs">
              <span className="text-[#94A3B8]">Time Survived</span>
              <span className="font-mono text-[#CBD5E1] tabular-nums">
                {formatDuration(hud.elapsedSeconds)}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between text-xs">
              <span className="text-[#94A3B8]">Level Reached</span>
              <span className="font-mono text-[#CBD5E1] tabular-nums">
                Level {hud.level} · {Math.round(hud.obstacleSpeed)} px/s
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={resetAndStart}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#E63946] px-7 py-3 text-sm font-semibold text-white transition-colors duration-150 hover:bg-[#DC2626] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E63946] whitespace-nowrap cursor-pointer"
          >
            Play Again
          </button>

          <p className="mt-3 text-xs text-[#94A3B8]">
            Press Enter or Space to restart
          </p>
        </div>
      )}
    </div>
  );
});
