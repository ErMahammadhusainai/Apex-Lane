export const CANVAS_WIDTH = 480;
export const CANVAS_HEIGHT = 680;

export const CURB_WIDTH = 30;
export const ROAD_LEFT = CURB_WIDTH;
export const ROAD_RIGHT = CANVAS_WIDTH - CURB_WIDTH;
export const ROAD_WIDTH = ROAD_RIGHT - ROAD_LEFT;
export const LANE_COUNT = 4;
export const LANE_WIDTH = ROAD_WIDTH / LANE_COUNT;

export const CAR_WIDTH = 44;
export const CAR_HEIGHT = 78;
export const CAR_Y = CANVAS_HEIGHT - 112;
export const CAR_HITBOX_INSET_X = 4;
export const CAR_HITBOX_INSET_Y = 5;
export const CAR_BASE_STEER_SPEED = 390;

// Scoring & milestone difficulty progression
export const POINTS_PER_SECOND = 10;
export const MILESTONE_SCORE_STEP = 100;

export const BASE_OBSTACLE_SPEED = 230; // px/s at Level 1
export const SPEED_INCREMENT_PER_MILESTONE = 42; // px/s added each milestone
export const MAX_OBSTACLE_SPEED = 780;

export const BASE_SPAWN_INTERVAL = 1.05; // seconds at Level 1
export const MIN_SPAWN_INTERVAL = 0.38;

export const BEST_SCORE_STORAGE_KEY = 'apex_lane_best_score_v1';

export function getLevelForScore(score: number): number {
  return Math.floor(score / MILESTONE_SCORE_STEP) + 1;
}

export function getObstacleSpeedForLevel(level: number): number {
  return Math.min(
    MAX_OBSTACLE_SPEED,
    BASE_OBSTACLE_SPEED + (level - 1) * SPEED_INCREMENT_PER_MILESTONE
  );
}

export function getSpawnIntervalForLevel(level: number): number {
  const speedRatio = BASE_OBSTACLE_SPEED / getObstacleSpeedForLevel(level);
  return Math.max(MIN_SPAWN_INTERVAL, BASE_SPAWN_INTERVAL * Math.pow(speedRatio, 0.88));
}
