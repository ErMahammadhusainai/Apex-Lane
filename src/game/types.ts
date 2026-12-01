export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export interface Car {
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  tilt: number;
}

export type ObstacleVariant = 'barrier' | 'block' | 'heavy';

export interface Obstacle {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  variant: ObstacleVariant;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface MilestoneBanner {
  level: number;
  speed: number;
  remainingTime: number;
  totalTime: number;
}

export interface HudSnapshot {
  gameState: GameState;
  score: number;
  bestScore: number;
  isNewBest: boolean;
  elapsedSeconds: number;
  level: number;
  obstacleSpeed: number;
  nextMilestoneScore: number;
  milestoneProgress: number; // 0 to 1
  obstaclesDodged: number;
}
