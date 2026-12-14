import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  evaluateLaserState,
  evaluateOrbitOrbs,
  evaluatePatrolPosition,
  GameEngine,
  GRID_COLS,
  GRID_ROWS,
  PLAYER_VISUAL_RADIUS,
  TILE_SIZE,
} from './engine';
import { getKeyOwner } from './keys';
import { ALL_KEYS, DirKey, PlayerInfo, WorldTheme } from './types';
import { WORLD_THEMES } from './worlds';

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  players: PlayerInfo[]
): void {
  const theme: WorldTheme = WORLD_THEMES[engine.stage.world];
  const t = engine.simTime;

  ctx.save();

  // Screen shake
  if (engine.shakeTime > 0) {
    const mag = engine.shakeMagnitude * (engine.shakeTime / 0.28);
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  // 1. Floor tiles
  drawFloorAndDecor(ctx, engine, theme, t);

  // 2. Special floor tiles (Start, Turbo, Switches, Portals, Goal)
  drawSpecialTiles(ctx, engine, theme, t);

  // 3. Deadly walls, gates, and static hazards
  drawWallsAndStaticHazards(ctx, engine, theme, t);

  // 4. Coins
  drawCoins(ctx, engine, t);

  // 5. Dynamic obstacles (Lasers, Orbits, Patrols)
  drawDynamicObstacles(ctx, engine, t);

  // 6. Player trail & Tori character
  drawTrail(ctx, engine);
  if (engine.phase !== 'dead') {
    drawTori(ctx, engine, players, t);
  }

  // 7. Particles & Floating text
  drawParticles(ctx, engine);
  drawFloatingTexts(ctx, engine);

  // 8. Warp flash or Death vignette
  if (engine.portalFlash > 0) {
    ctx.fillStyle = `rgba(192, 132, 252, ${engine.portalFlash * 0.26})`;
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }
  if (engine.phase === 'dead') {
    ctx.fillStyle = 'rgba(220, 38, 38, 0.16)';
    ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
  }

  // 9. Ready prompt banner on canvas
  if (engine.phase === 'ready') {
    drawReadyCue(ctx, engine, t);
  }

  ctx.restore();
}

function drawFloorAndDecor(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  theme: WorldTheme,
  t: number
) {
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const isLight = (r + c) % 2 === 0;
      ctx.fillStyle = isLight ? theme.floorLight : theme.floorDark;
      ctx.fillRect(c * TILE_SIZE, r * TILE_SIZE, TILE_SIZE, TILE_SIZE);

      // Subtle themed tile accents (deterministic from r,c)
      const hash = (r * 31 + c * 17) % 19;
      const ch = engine.stage.grid[r][c];
      if (ch === '.') {
        const cx = (c + 0.5) * TILE_SIZE;
        const cy = (r + 0.5) * TILE_SIZE;
        if (theme.decorType === 'forest' && hash === 0) {
          ctx.fillStyle = 'rgba(34, 197, 94, 0.25)';
          ctx.beginPath();
          ctx.arc(cx - 6, cy + 5, 3, 0, Math.PI * 2);
          ctx.arc(cx + 5, cy - 4, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.decorType === 'desert' && hash === 1) {
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.18)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - 10, cy);
          ctx.quadraticCurveTo(cx, cy - 4, cx + 10, cy);
          ctx.stroke();
        } else if (theme.decorType === 'ice' && hash === 2) {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.beginPath();
          ctx.arc(cx + 4, cy - 4, 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.decorType === 'volcano' && hash === 3) {
          ctx.strokeStyle = 'rgba(249, 115, 22, 0.16)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cx - 8, cy - 6);
          ctx.lineTo(cx, cy + 2);
          ctx.lineTo(cx + 9, cy - 3);
          ctx.stroke();
        } else if (theme.decorType === 'space' && hash < 3) {
          const twinkle = 0.25 + 0.35 * Math.sin(t * 3 + r + c);
          ctx.fillStyle = `rgba(196, 181, 253, ${twinkle})`;
          ctx.beginPath();
          ctx.arc(cx + (hash - 1) * 7, cy + (hash - 1) * 5, 1.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawSpecialTiles(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  _theme: WorldTheme,
  t: number
) {
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = engine.stage.grid[r][c];
      const tx = c * TILE_SIZE;
      const ty = r * TILE_SIZE;
      const cx = tx + TILE_SIZE / 2;
      const cy = ty + TILE_SIZE / 2;

      if (ch === 'S') {
        // Safe Start Pad
        ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
        roundRectPath(ctx, tx + 3, ty + 3, TILE_SIZE - 6, TILE_SIZE - 6, 8);
        ctx.fill();
        ctx.strokeStyle = '#3B82F6';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#2563EB';
        ctx.font = 'bold 10px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('START', cx, ty + TILE_SIZE - 6);
      } else if (ch === 'F') {
        // Turbo Boost Tile
        const pulse = (t * 2.5) % 1;
        ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
        ctx.fillRect(tx + 1, ty + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        ctx.strokeStyle = `rgba(234, 179, 8, ${0.45 + 0.4 * Math.sin(t * 8)})`;
        ctx.lineWidth = 2;
        for (let i = -1; i <= 1; i++) {
          const ox = ((i * 10 + pulse * 10) % 24) - 12;
          ctx.beginPath();
          ctx.moveTo(cx + ox - 4, cy - 8);
          ctx.lineTo(cx + ox + 4, cy);
          ctx.lineTo(cx + ox - 4, cy + 8);
          ctx.stroke();
        }
      } else if (ch === '1' || ch === '2') {
        const isA = ch === '1';
        const pressed = isA ? engine.switchA : engine.switchB;
        const baseColor = isA ? '#22C55E' : '#38BDF8';
        ctx.fillStyle = '#1E293B';
        roundRectPath(ctx, tx + 6, ty + 6, TILE_SIZE - 12, TILE_SIZE - 12, 7);
        ctx.fill();
        ctx.fillStyle = pressed ? '#64748B' : baseColor;
        const pad = pressed ? 10 : 8;
        roundRectPath(ctx, tx + pad, ty + pad, TILE_SIZE - pad * 2, TILE_SIZE - pad * 2, 5);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 13px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isA ? 'A' : 'B', cx, cy + 1);
        ctx.textBaseline = 'alphabetic';
      } else if (ch === 'A' && engine.switchA) {
        // Retracted open gate floor mark
        ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        ctx.setLineDash([]);
      } else if (ch === 'B' && engine.switchB) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8);
        ctx.setLineDash([]);
      } else if (ch === 'P' || ch === 'Q') {
        const isP = ch === 'P';
        const c1 = isP ? '#A855F7' : '#EC4899';
        const c2 = isP ? '#38BDF8' : '#FBBF24';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * (isP ? 3 : -3));
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 17);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.5, c1);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 17, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = c2;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 1.4);
        ctx.stroke();
        ctx.restore();
      } else if (ch === 'G') {
        drawGoalPortal(ctx, cx, cy, engine, t);
      }
    }
  }
}

function drawGoalPortal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  engine: GameEngine,
  t: number
) {
  const unlocked = engine.allCoinsCollected();
  const remaining = engine.coins.length - engine.getCollectedCount();

  ctx.save();
  ctx.translate(cx, cy);

  if (unlocked) {
    // Vibrant open spinning goal vortex!
    const pulse = 1 + 0.08 * Math.sin(t * 7);
    ctx.scale(pulse, pulse);

    const glow = ctx.createRadialGradient(0, 0, 3, 0, 0, 24);
    glow.addColorStop(0, '#FFFFFF');
    glow.addColorStop(0.45, '#4ADE80');
    glow.addColorStop(0.8, '#FACC15');
    glow.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(t * 3.5);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, 13, (i * Math.PI * 2) / 3, (i * Math.PI * 2) / 3 + 1.1);
      ctx.stroke();
    }

    ctx.rotate(-t * 3.5);
    ctx.fillStyle = '#052E16';
    ctx.font = '900 10px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL', 0, 0.5);
  } else {
    // Sealed Goal with coin counter
    ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#FACC15';
    ctx.font = '900 11px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🔒${remaining}`, 0, 1);
  }

  ctx.restore();
}

function drawWallsAndStaticHazards(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  theme: WorldTheme,
  t: number
) {
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const ch = engine.stage.grid[r][c];
      const tx = c * TILE_SIZE;
      const ty = r * TILE_SIZE;

      if (ch === '#') {
        // 3D beveled arcade wall block
        ctx.fillStyle = theme.wallBorder;
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);

        ctx.fillStyle = theme.wallSide;
        ctx.fillRect(tx + 1, ty + 1, TILE_SIZE - 2, TILE_SIZE - 2);

        ctx.fillStyle = theme.wallTop;
        ctx.fillRect(tx + 2, ty + 2, TILE_SIZE - 4, TILE_SIZE - 8);

        // Top specular rim
        ctx.fillStyle = theme.wallAccent;
        ctx.globalAlpha = 0.35;
        ctx.fillRect(tx + 4, ty + 4, TILE_SIZE - 8, 4);
        ctx.globalAlpha = 1;
      } else if ((ch === 'A' && !engine.switchA) || (ch === 'B' && !engine.switchB)) {
        const isA = ch === 'A';
        const color = isA ? '#16A34A' : '#0284C7';
        const hi = isA ? '#86EFAC' : '#7DD3FC';
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);
        ctx.fillStyle = color;
        roundRectPath(ctx, tx + 3, ty + 3, TILE_SIZE - 6, TILE_SIZE - 6, 5);
        ctx.fill();
        ctx.strokeStyle = hi;
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 14px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isA ? 'A' : 'B', tx + TILE_SIZE / 2, ty + TILE_SIZE / 2 + 1);
        ctx.textBaseline = 'alphabetic';
      } else if (ch === 'X') {
        drawStaticHazardTile(ctx, tx, ty, theme, t);
      }
    }
  }
}

function drawStaticHazardTile(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  theme: WorldTheme,
  t: number
) {
  const cx = tx + TILE_SIZE / 2;
  const cy = ty + TILE_SIZE / 2;

  if (theme.decorType === 'volcano') {
    // Glowing bubbling lava pit
    const pulse = 0.5 + 0.5 * Math.sin(t * 4 + tx * 0.1 + ty * 0.1);
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(tx + 1, ty + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    ctx.fillStyle = `rgb(255, ${Math.floor(110 + pulse * 80)}, 15)`;
    roundRectPath(ctx, tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8, 6);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(cx - 5, cy - 3 + Math.sin(t * 5 + tx) * 2, 3.2, 0, Math.PI * 2);
    ctx.arc(cx + 6, cy + 5 + Math.cos(t * 4 + ty) * 2, 2.3, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Cute sharp hazard spikes/thorns/icicles/plasma
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  roundRectPath(ctx, tx + 3, ty + 3, TILE_SIZE - 6, TILE_SIZE - 6, 7);
  ctx.fill();

  const spikes = [
    { x: cx - 8, y: cy - 7 },
    { x: cx + 8, y: cy - 7 },
    { x: cx, y: cy + 1 },
    { x: cx - 8, y: cy + 9 },
    { x: cx + 8, y: cy + 9 },
  ];
  for (const s of spikes) {
    ctx.fillStyle = theme.hazardColor;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 7);
    ctx.lineTo(s.x + 6, s.y + 5);
    ctx.lineTo(s.x - 6, s.y + 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.hazardGlow;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 5);
    ctx.lineTo(s.x + 2, s.y + 3);
    ctx.lineTo(s.x - 2, s.y + 3);
    ctx.closePath();
    ctx.fill();
  }
}

function drawCoins(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number) {
  for (const coin of engine.coins) {
    if (coin.collected) continue;
    const bob = Math.sin(t * 5 + coin.id * 1.1) * 3;
    const spinScale = 0.65 + 0.35 * Math.abs(Math.cos(t * 3.2 + coin.id));

    ctx.save();
    ctx.translate(coin.x, coin.y + bob);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 13 - bob * 0.5, 8 * spinScale, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer gold glow
    ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();

    // Spinning coin body
    ctx.scale(spinScale, 1);
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FEF9C3';
    ctx.fillRect(-2, -4.5, 4, 9);

    ctx.restore();
  }
}

function drawDynamicObstacles(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number) {
  for (const obs of engine.stage.obstacles) {
    if (obs.type === 'laser') {
      const x1 = obs.x1 * TILE_SIZE;
      const y1 = obs.y1 * TILE_SIZE;
      const x2 = obs.x2 * TILE_SIZE;
      const y2 = obs.y2 * TILE_SIZE;
      const lState = evaluateLaserState(obs, t);

      if (lState.state === 'warning') {
        const blink = 0.35 + 0.55 * Math.abs(Math.sin(t * 24));
        ctx.strokeStyle = `rgba(251, 113, 133, ${blink})`;
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (lState.state === 'on') {
        // Outer glow
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = 14;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Main beam
        ctx.strokeStyle = obs.color ?? '#FB7185';
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        // Hot core
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      // Emitter nodes
      for (const [ex, ey] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(ex, ey, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          lState.state === 'on'
            ? '#FF2E63'
            : lState.state === 'warning'
              ? '#FACC15'
              : '#64748B';
        ctx.beginPath();
        ctx.arc(ex, ey, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (obs.type === 'orbit') {
      const cx = obs.cx * TILE_SIZE;
      const cy = obs.cy * TILE_SIZE;
      const orbs = evaluateOrbitOrbs(obs, t);

      // Pivot hub
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(cx, cy, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle connecting lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2;
      for (const orb of orbs) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(orb.x, orb.y);
        ctx.stroke();
      }

      // Orbs
      for (const orb of orbs) {
        drawOrbitOrb(ctx, orb.x, orb.y, obs.orbRadius, obs.style, t);
      }
    } else if (obs.type === 'patrol') {
      const pos = evaluatePatrolPosition(obs, t);
      drawPatrolEnemy(ctx, pos.x, pos.y, obs.radius, obs.style, t);
    }
  }
}

function drawOrbitOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  style: 'fire' | 'ice' | 'plasma' | 'spike',
  t: number
) {
  ctx.save();
  ctx.translate(x, y);

  if (style === 'fire') {
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r + 4);
    grad.addColorStop(0, '#FEF08A');
    grad.addColorStop(0.5, '#F97316');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'ice') {
    ctx.rotate(t * 4);
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.lineTo(Math.cos(a) * (r + 2), Math.sin(a) * (r + 2));
      ctx.lineTo(Math.cos(a + Math.PI / 4) * (r * 0.55), Math.sin(a + Math.PI / 4) * (r * 0.55));
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'plasma') {
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r + 4);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.5, '#E879F9');
    grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // spike ball
    ctx.rotate(t * 5);
    ctx.fillStyle = '#DC2626';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3));
      ctx.lineTo(Math.cos(a + 0.25) * (r * 0.6), Math.sin(a + 0.25) * (r * 0.6));
      ctx.lineTo(Math.cos(a - 0.25) * (r * 0.6), Math.sin(a - 0.25) * (r * 0.6));
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawPatrolEnemy(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  style: 'slime' | 'saw' | 'scarab' | 'drone' | 'magma',
  t: number
) {
  ctx.save();
  ctx.translate(x, y);

  // Drop shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.85, r * 0.8, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'saw') {
    ctx.rotate(t * 10);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const teeth = 10;
    for (let i = 0; i < teeth * 2; i++) {
      const a = (i * Math.PI) / teeth;
      const rad = i % 2 === 0 ? r + 2 : r * 0.68;
      if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
      else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'slime') {
    const bounce = 1 + 0.1 * Math.sin(t * 9);
    ctx.scale(bounce, 2 - bounce);
    ctx.fillStyle = '#9333EA';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#C084FC';
    ctx.beginPath();
    ctx.arc(-3, -4, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    // Cute angry eyes
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-4.5, -1, 3, 0, Math.PI * 2);
    ctx.arc(4.5, -1, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-4.5, -1, 1.5, 0, Math.PI * 2);
    ctx.arc(4.5, -1, 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'scarab') {
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.75);
    ctx.lineTo(0, r * 0.75);
    ctx.stroke();
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(-4, -5, 2.3, 0, Math.PI * 2);
    ctx.arc(4, -5, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'magma') {
    const pulse = 1 + 0.08 * Math.sin(t * 12);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(0, 0, r + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FB923C';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(-4, -2, 2.5, 0, Math.PI * 2);
    ctx.arc(4, -2, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Cyber / ice drone
    ctx.rotate(t * 3);
    ctx.fillStyle = '#0F172A';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawTrail(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  for (let i = 0; i < engine.trail.length; i++) {
    const tr = engine.trail[i];
    const ratio = (i + 1) / engine.trail.length;
    ctx.fillStyle = tr.color;
    ctx.globalAlpha = Math.max(0, tr.alpha * 0.38);
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, PLAYER_VISUAL_RADIUS * 0.65 * ratio, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawTori(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  players: PlayerInfo[],
  t: number
) {
  const { x, y, dirX, dirY } = engine;
  const r = PLAYER_VISUAL_RADIUS;

  ctx.save();
  ctx.translate(x, y);

  // Subtle floating 4-way key indicator ring around Tori
  const keyOffsets: Record<DirKey, [number, number]> = {
    W: [0, -24],
    S: [0, 24],
    A: [-24, 0],
    D: [24, 0],
  };

  for (const k of ALL_KEYS) {
    const active = engine.heldKeys.has(k);
    if (!active && engine.phase !== 'ready') continue;
    const owner = getKeyOwner(players, k);
    const color = owner?.color ?? '#FFFFFF';
    const [ox, oy] = keyOffsets[k];

    ctx.save();
    ctx.translate(ox, oy);
    ctx.fillStyle = active ? color : 'rgba(15, 23, 42, 0.55)';
    ctx.globalAlpha = active ? 0.95 : 0.65;
    roundRectPath(ctx, -8, -8, 16, 16, 4);
    ctx.fill();
    ctx.strokeStyle = active ? '#FFFFFF' : color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 9px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(k, 0, 0.5);
    ctx.restore();
  }

  // Direction arrow chevron
  if (engine.phase === 'playing') {
    const angle = Math.atan2(dirY, dirX);
    ctx.save();
    ctx.rotate(angle);
    ctx.fillStyle = engine.wallDanger > 0.45 ? '#EF4444' : 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.moveTo(r + 8, 0);
    ctx.lineTo(r + 2, -4.5);
    ctx.lineTo(r + 2, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.85, r * 0.85, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cute fluttering adventurer scarf trailing opposite movement direction
  const scarfAngle = Math.atan2(-dirY, -dirX);
  ctx.save();
  ctx.rotate(scarfAngle);
  const wave = Math.sin(t * 18) * 3;
  ctx.fillStyle = '#FF5E6C';
  ctx.beginPath();
  ctx.moveTo(4, -4);
  ctx.quadraticCurveTo(14, wave - 4, 21, wave);
  ctx.quadraticCurveTo(14, wave + 4, 4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Squash & stretch bounce while moving
  const hop = engine.moving ? 1 + 0.08 * Math.sin(t * 18) : 1 + 0.04 * Math.sin(t * 5);
  ctx.scale(hop, 2 - hop);

  // Outer danger halo if very close to a wall
  if (engine.wallDanger > 0.35) {
    ctx.strokeStyle = `rgba(239, 68, 68, ${engine.wallDanger * 0.85})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r + 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Tori body (cute round golden-cream spirit chick)
  const bodyGrad = ctx.createRadialGradient(-4, -5, 2, 0, 0, r);
  bodyGrad.addColorStop(0, '#FFFDF0');
  bodyGrad.addColorStop(0.65, '#FFE066');
  bodyGrad.addColorStop(1, '#F59E0B');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#78350F';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cute top hair tuft
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.ellipse(-2, -r - 1, 4, 2.5, -0.4, 0, Math.PI * 2);
  ctx.ellipse(3, -r - 1, 3.5, 2, 0.5, 0, Math.PI * 2);
  ctx.fill();

  // Expressive eyes looking in movement direction
  const lookX = dirX * 3.2;
  const lookY = dirY * 2.4;

  // Rosy cheeks
  ctx.fillStyle = 'rgba(255, 94, 108, 0.55)';
  ctx.beginPath();
  ctx.ellipse(-6.5 + lookX * 0.4, 3 + lookY * 0.4, 3, 1.8, 0, 0, Math.PI * 2);
  ctx.ellipse(6.5 + lookX * 0.4, 3 + lookY * 0.4, 3, 1.8, 0, 0, Math.PI * 2);
  ctx.fill();

  if (engine.phase === 'cleared') {
    // Happy ^_^ eyes
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-4.5, -1, 3, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4.5, -1, 3, Math.PI, 0);
    ctx.stroke();
  } else {
    // Cute sparkling eyes
    const eyeR = engine.wallDanger > 0.55 ? 3.5 : 2.9;
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(-4.5 + lookX, -1.5 + lookY, eyeR, 0, Math.PI * 2);
    ctx.arc(4.5 + lookX, -1.5 + lookY, eyeR, 0, Math.PI * 2);
    ctx.fill();

    // Eye highlights
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-5.3 + lookX, -2.5 + lookY, 1.1, 0, Math.PI * 2);
    ctx.arc(3.7 + lookX, -2.5 + lookY, 1.1, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tiny cute beak/mouth
  ctx.fillStyle = '#EA580C';
  ctx.beginPath();
  ctx.moveTo(lookX * 0.8, 1.2 + lookY * 0.6);
  ctx.lineTo(lookX * 0.8 - 2.5, 4 + lookY * 0.6);
  ctx.lineTo(lookX * 0.8 + 2.5, 4 + lookY * 0.6);
  ctx.closePath();
  ctx.fill();

  // Key conflict warning sparks!
  if (engine.conflictAxis !== 'none') {
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 11px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚡충돌!', 0, -r - 12);
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  for (const p of engine.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    if (p.shape === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4 * alpha;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.shape === 'square') {
      ctx.rotate(p.life * 8);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    } else if (p.shape === 'star') {
      ctx.rotate(p.life * 6);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const b = a + Math.PI / 5;
        ctx.lineTo(Math.cos(a) * p.size, Math.sin(a) * p.size);
        ctx.lineTo(Math.cos(b) * p.size * 0.45, Math.sin(b) * p.size * 0.45);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawFloatingTexts(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  for (const ft of engine.floatingTexts) {
    const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '900 15px Jua, Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

function drawReadyCue(ctx: CanvasRenderingContext2D, engine: GameEngine, t: number) {
  const pulse = 0.85 + 0.15 * Math.sin(t * 5);
  ctx.save();
  ctx.globalAlpha = pulse;
  const bx = CANVAS_WIDTH / 2;
  const by = 46;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
  roundRectPath(ctx, bx - 175, by - 20, 350, 38, 19);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 15px Jua, Nunito, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('방향키(W A S D)를 누르면 즉시 출발! (정지 불가)', bx, by - 1);
  ctx.restore();

  // Also show stage tip at bottom if present
  if (engine.stage.tip) {
    ctx.save();
    ctx.font = '600 13px Nunito, sans-serif';
    const tipText = `💡 ${engine.stage.tip}`;
    const pillW = Math.min(CANVAS_WIDTH - 48, Math.max(360, ctx.measureText(tipText).width + 38));
    ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
    roundRectPath(ctx, CANVAS_WIDTH / 2 - pillW / 2, CANVAS_HEIGHT - 44, pillW, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tipText, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 29);
    ctx.restore();
  }
}
