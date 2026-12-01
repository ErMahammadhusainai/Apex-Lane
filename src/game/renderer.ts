import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CURB_WIDTH,
  LANE_COUNT,
  LANE_WIDTH,
  ROAD_LEFT,
  ROAD_RIGHT,
  ROAD_WIDTH,
} from './constants';
import type { Car, MilestoneBanner, Obstacle, Particle } from './types';

export interface RenderFrameState {
  car: Car;
  obstacles: Obstacle[];
  particles: Particle[];
  roadOffset: number;
  level: number;
  obstacleSpeed: number;
  shakeIntensity: number;
  hitFlashAlpha: number;
  milestoneBanner: MilestoneBanner | null;
  isPlaying: boolean;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawRoad(
  ctx: CanvasRenderingContext2D,
  roadOffset: number,
  level: number,
  obstacleSpeed: number
): void {
  // Base asphalt surface
  ctx.fillStyle = '#171A21';
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Subtle vertical asphalt gradient for depth
  const asphaltGrad = ctx.createLinearGradient(ROAD_LEFT, 0, ROAD_RIGHT, 0);
  asphaltGrad.addColorStop(0, '#13161C');
  asphaltGrad.addColorStop(0.12, '#1A1E26');
  asphaltGrad.addColorStop(0.5, '#1D222B');
  asphaltGrad.addColorStop(0.88, '#1A1E26');
  asphaltGrad.addColorStop(1, '#13161C');
  ctx.fillStyle = asphaltGrad;
  ctx.fillRect(ROAD_LEFT, 0, ROAD_WIDTH, CANVAS_HEIGHT);

  // Left and right outer verges
  ctx.fillStyle = '#101217';
  ctx.fillRect(0, 0, CURB_WIDTH, CANVAS_HEIGHT);
  ctx.fillRect(ROAD_RIGHT, 0, CURB_WIDTH, CANVAS_HEIGHT);

  // Alternating motorsport red/chalk curb blocks
  const curbSegmentHeight = 40;
  const curbStripeWidth = 10;
  const startY = -curbSegmentHeight + (roadOffset % (curbSegmentHeight * 2));
  let isRed = true;
  for (let y = startY; y < CANVAS_HEIGHT + curbSegmentHeight; y += curbSegmentHeight) {
    ctx.fillStyle = isRed ? '#C8323E' : '#CBD5E1';
    ctx.fillRect(ROAD_LEFT - curbStripeWidth, y, curbStripeWidth, curbSegmentHeight);
    ctx.fillRect(ROAD_RIGHT, y, curbStripeWidth, curbSegmentHeight);
    isRed = !isRed;
  }

  // Crisp solid edge lines inside the curb
  ctx.fillStyle = 'rgba(226, 232, 240, 0.42)';
  ctx.fillRect(ROAD_LEFT + 2, 0, 2, CANVAS_HEIGHT);
  ctx.fillRect(ROAD_RIGHT - 4, 0, 2, CANVAS_HEIGHT);

  // Scrolling dashed lane dividers
  const dashLength = 34;
  const dashGap = 38;
  const dashPeriod = dashLength + dashGap;
  const dashStartY = -dashPeriod + (roadOffset % dashPeriod);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
  for (let lane = 1; lane < LANE_COUNT; lane++) {
    const lineX = ROAD_LEFT + lane * LANE_WIDTH - 1.5;
    for (let y = dashStartY; y < CANVAS_HEIGHT; y += dashPeriod) {
      ctx.fillRect(lineX, y, 3, dashLength);
    }
  }

  // Subtle asphalt speed streaks at higher levels
  if (level >= 2) {
    const streakAlpha = Math.min(0.14, (level - 1) * 0.022);
    const streakLength = Math.min(54, 18 + (obstacleSpeed - 230) * 0.08);
    ctx.fillStyle = `rgba(226, 232, 240, ${streakAlpha.toFixed(3)})`;
    const streakPeriod = 140;
    const streakPositions = [0.07, 0.23, 0.48, 0.74, 0.92];
    streakPositions.forEach((ratio, idx) => {
      const sx = ROAD_LEFT + ratio * ROAD_WIDTH;
      const offset = ((roadOffset * 1.35 + idx * 53) % streakPeriod) - streakLength;
      for (let y = offset; y < CANVAS_HEIGHT; y += streakPeriod) {
        ctx.fillRect(sx, y, 1.5, streakLength);
      }
    });
  }
}

function drawObstacle(ctx: CanvasRenderingContext2D, obs: Obstacle): void {
  const { x, y, width, height, variant } = obs;

  // Ground drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fillRect(x + 3, y + 6, width, height);

  // Main rectangular body
  if (variant === 'barrier') {
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(x, y, width, height);

    // Diagonal dark hazard stripes clipped inside the rectangle
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, height);
    ctx.clip();

    ctx.fillStyle = '#1E222B';
    const stripeW = 14;
    for (let sx = x - height; sx < x + width + height; sx += stripeW * 2) {
      ctx.beginPath();
      ctx.moveTo(sx, y + height);
      ctx.lineTo(sx + stripeW, y + height);
      ctx.lineTo(sx + stripeW + height * 0.6, y);
      ctx.lineTo(sx + height * 0.6, y);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Top specular lip and bottom edge shadow
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(x, y, width, 3);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(x, y + height - 3, width, 3);

    // Crisp outer border
    ctx.strokeStyle = '#FBBF24';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, width - 1.5, height - 1.5);
  } else if (variant === 'heavy') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(x, y, width, height);

    // Inner recessed steel panel
    ctx.fillStyle = '#334155';
    ctx.fillRect(x + 5, y + 5, width - 10, height - 10);

    // Amber end reflectors
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(x + 3, y + 4, 4, height - 8);
    ctx.fillRect(x + width - 7, y + 4, 4, height - 8);

    // Top highlight
    ctx.fillStyle = 'rgba(248, 250, 252, 0.22)';
    ctx.fillRect(x, y, width, 2.5);

    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 0.75, y + 0.75, width - 1.5, height - 1.5);
  } else {
    // Concrete block variant
    ctx.fillStyle = '#CBD5E1';
    ctx.fillRect(x, y, width, height);

    // Subtle shaded lower face
    ctx.fillStyle = '#94A3B8';
    ctx.fillRect(x, y + height * 0.58, width, height * 0.42);

    // Center warning bar
    ctx.fillStyle = '#EA580C';
    ctx.fillRect(x + 6, y + height / 2 - 3, width - 12, 6);

    ctx.strokeStyle = '#F1F5F9';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(x + 0.625, y + 0.625, width - 1.25, height - 1.25);
  }
}

function drawCar(ctx: CanvasRenderingContext2D, car: Car): void {
  const cx = car.x + car.width / 2;
  const cy = car.y + car.height / 2;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(car.tilt);

  const w = car.width;
  const h = car.height;
  const halfW = w / 2;
  const halfH = h / 2;

  // Soft headlight beams ahead of the car
  const beamGrad = ctx.createLinearGradient(0, -halfH, 0, -halfH - 95);
  beamGrad.addColorStop(0, 'rgba(248, 250, 252, 0.22)');
  beamGrad.addColorStop(1, 'rgba(248, 250, 252, 0)');
  ctx.fillStyle = beamGrad;

  ctx.beginPath();
  ctx.moveTo(-halfW + 6, -halfH + 2);
  ctx.lineTo(-halfW - 14, -halfH - 95);
  ctx.lineTo(-2, -halfH - 95);
  ctx.lineTo(-4, -halfH + 2);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(4, -halfH + 2);
  ctx.lineTo(2, -halfH - 95);
  ctx.lineTo(halfW + 14, -halfH - 95);
  ctx.lineTo(halfW - 6, -halfH + 2);
  ctx.closePath();
  ctx.fill();

  // Car drop shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  drawRoundedRect(ctx, -halfW + 3, -halfH + 6, w, h, 10);
  ctx.fill();

  // Four wheels
  ctx.fillStyle = '#090B0E';
  const wheelW = 6;
  const wheelH = 15;
  drawRoundedRect(ctx, -halfW - 2, -halfH + 10, wheelW, wheelH, 2);
  ctx.fill();
  drawRoundedRect(ctx, halfW - 4, -halfH + 10, wheelW, wheelH, 2);
  ctx.fill();
  drawRoundedRect(ctx, -halfW - 2, halfH - 25, wheelW, wheelH, 2);
  ctx.fill();
  drawRoundedRect(ctx, halfW - 4, halfH - 25, wheelW, wheelH, 2);
  ctx.fill();

  // Chassis base
  const bodyGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
  bodyGrad.addColorStop(0, '#B91C2B');
  bodyGrad.addColorStop(0.28, '#E63946');
  bodyGrad.addColorStop(0.5, '#F04D59');
  bodyGrad.addColorStop(0.72, '#E63946');
  bodyGrad.addColorStop(1, '#B91C2B');
  ctx.fillStyle = bodyGrad;
  drawRoundedRect(ctx, -halfW, -halfH, w, h, 10);
  ctx.fill();

  // Crisp subtle chassis rim
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Twin racing stripes
  ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
  ctx.fillRect(-5.5, -halfH + 2, 3.5, h - 4);
  ctx.fillRect(2, -halfH + 2, 3.5, h - 4);

  // Cabin glass & roof
  ctx.fillStyle = '#111827';
  drawRoundedRect(ctx, -halfW + 6, -halfH + 20, w - 12, h - 36, 6);
  ctx.fill();

  // Roof cap
  ctx.fillStyle = '#D92D3A';
  drawRoundedRect(ctx, -halfW + 9, -halfH + 31, w - 18, h - 55, 4);
  ctx.fill();

  // Windshield sheen
  ctx.fillStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.fillRect(-halfW + 9, -halfH + 23, w - 18, 4);

  // Front headlights
  ctx.fillStyle = '#FEF9C3';
  ctx.fillRect(-halfW + 5, -halfH + 1, 8, 3);
  ctx.fillRect(halfW - 13, -halfH + 1, 8, 3);

  // Rear taillights
  ctx.fillStyle = '#FF2A3B';
  ctx.fillRect(-halfW + 5, halfH - 4, 9, 3);
  ctx.fillRect(halfW - 14, halfH - 4, 9, 3);

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }
}

function drawMilestoneBanner(
  ctx: CanvasRenderingContext2D,
  banner: MilestoneBanner
): void {
  const progress = 1 - banner.remainingTime / banner.totalTime;
  let alpha = 1;
  if (progress < 0.15) {
    alpha = progress / 0.15;
  } else if (progress > 0.72) {
    alpha = (1 - progress) / 0.28;
  }

  const yOffset = progress < 0.15 ? (1 - progress / 0.15) * -10 : 0;

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

  const boxW = 244;
  const boxH = 38;
  const bx = (CANVAS_WIDTH - boxW) / 2;
  const by = 18 + yOffset;

  ctx.fillStyle = 'rgba(15, 17, 21, 0.88)';
  drawRoundedRect(ctx, bx, by, boxW, boxH, 8);
  ctx.fill();

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.font = '600 13px "JetBrains Mono", monospace';
  ctx.fillStyle = '#F59E0B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `LEVEL ${banner.level} · SPEED ${Math.round(banner.speed)} PX/S`,
    CANVAS_WIDTH / 2,
    by + boxH / 2 + 0.5
  );

  ctx.restore();
}

export function renderGameFrame(
  ctx: CanvasRenderingContext2D,
  state: RenderFrameState
): void {
  ctx.save();

  if (state.shakeIntensity > 0.1) {
    const dx = (Math.random() * 2 - 1) * state.shakeIntensity;
    const dy = (Math.random() * 2 - 1) * state.shakeIntensity;
    ctx.translate(dx, dy);
  }

  drawRoad(ctx, state.roadOffset, state.level, state.obstacleSpeed);

  for (const obs of state.obstacles) {
    drawObstacle(ctx, obs);
  }

  drawCar(ctx, state.car);
  drawParticles(ctx, state.particles);

  if (state.hitFlashAlpha > 0.01) {
    ctx.fillStyle = `rgba(230, 57, 70, ${state.hitFlashAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  if (state.milestoneBanner && state.isPlaying) {
    drawMilestoneBanner(ctx, state.milestoneBanner);
  }

  ctx.restore();
}
