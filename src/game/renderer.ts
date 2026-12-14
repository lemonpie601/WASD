import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  evaluateLaserState,
  evaluateOrbitOrbs,
  evaluatePatrolPosition,
  GameEngine,
  PLAYER_VISUAL_RADIUS,
  TILE_SIZE,
} from './engine';
import { getKeyOwner } from './keys';
import { getSprite, preloadSprites } from './sprites';
import { ALL_KEYS, DirKey, EmoteBubble, PlayerInfo, WorldTheme } from './types';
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

function isTerrain(grid: string[], r: number, c: number): boolean {
  if (r < 0 || r >= grid.length) return true;
  const row = grid[r];
  if (c < 0 || c >= row.length) return true;
  return row[c] === '#';
}

function tileHash(r: number, c: number, seed = 0): number {
  let n = Math.imul(r + 17, 374761393) + Math.imul(c + 31, 668265263) + Math.imul(seed + 7, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) % 1000;
}

export function renderGame(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  players: PlayerInfo[],
  emotes: EmoteBubble[] = [],
  scaleX = 1,
  scaleY = 1
): void {
  preloadSprites();
  const theme: WorldTheme = WORLD_THEMES[engine.stage.world];
  const t = engine.simTime;
  const zoom = engine.camZoom || 1.0;
  const viewW = CANVAS_WIDTH / zoom;
  const viewH = CANVAS_HEIGHT / zoom;

  ctx.save();
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Base terrain fill in case of shake
  ctx.fillStyle = theme.terrainBase;
  ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Camera transform + zoom + subtle bump shake
  let shakeX = 0;
  let shakeY = 0;
  if (engine.shakeTime > 0) {
    const mag = engine.shakeMagnitude * (engine.shakeTime / 0.14);
    shakeX = (Math.random() - 0.5) * mag * 2;
    shakeY = (Math.random() - 0.5) * mag * 2;
  }

  const camX = engine.camX;
  const camY = engine.camY;

  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX + shakeX, -camY + shakeY);

  // Visible tile range (with 2-tile margin for tall tree props)
  const startCol = Math.max(0, Math.floor(camX / TILE_SIZE) - 2);
  const endCol = Math.min(engine.cols - 1, Math.ceil((camX + viewW) / TILE_SIZE) + 2);
  const startRow = Math.max(0, Math.floor(camY / TILE_SIZE) - 2);
  const endRow = Math.min(engine.rows - 1, Math.ceil((camY + viewH) / TILE_SIZE) + 2);

  // 1. Terrain ('#') and carved Road ('.') base tiles + autotiled scalloped edges
  drawTerrainAndRoads(ctx, engine, theme, startCol, endCol, startRow, endRow, t);

  // 2. Special road tiles (Start, Turbo, Switches, Gates, Hazards, Portals, Goal)
  drawSpecialRoadTiles(ctx, engine, theme, startCol, endCol, startRow, endRow, t);

  // 3. Coins (illustrated golden coin sprite!)
  drawCoins(ctx, engine, camX, camY, viewW, viewH, t);

  // 4. Scenic environmental props on '#' terrain
  drawTerrainProps(ctx, engine, theme, startCol, endCol, startRow, endRow, t);

  // 5. Player dust trail & Soli squirrel character
  drawTrail(ctx, engine);
  if (engine.phase !== 'dead') {
    drawSoli(ctx, engine, players, t);
  }

  // 6. Dynamic obstacles
  drawDynamicObstacles(ctx, engine, camX, camY, viewW, viewH, t);

  // 7. Particles, Floating feedback text, and up to 3 stacked Emote Bubbles above Soli!
  drawParticles(ctx, engine);
  drawFloatingTexts(ctx, engine);
  if (emotes.length > 0) {
    drawCanvasEmoteBubbles(ctx, engine, emotes);
  }

  ctx.restore(); // End world-space camera transform

  // 8. Calm pinned paper minimap showing winding road, coins, goal, and Soli
  drawMinimap(ctx, engine, theme);

  // 9. Ready cue & stage tip notebook memo banners (steady, zero flashing)
  if (engine.phase === 'ready') {
    drawReadyCue(ctx, engine);
  }

  ctx.restore();
}

function drawTerrainAndRoads(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  theme: WorldTheme,
  startCol: number,
  endCol: number,
  startRow: number,
  endRow: number,
  _t: number
) {
  const grid = engine.stage.grid;

  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const tx = c * TILE_SIZE;
      const ty = r * TILE_SIZE;
      const h = tileHash(r, c, engine.stageIdx);

      if (grid[r][c] === '#') {
        // Deadly outer terrain
        ctx.fillStyle = (r + c) % 2 === 0 ? theme.terrainBase : theme.terrainAlt;
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);

        // Organic scenic patches on terrain
        if (theme.decorType === 'forest' && h < 140) {
          ctx.fillStyle = theme.terrainPatch;
          ctx.beginPath();
          ctx.ellipse(tx + 24, ty + 24, 18, 11, (h % 6) * 0.3, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.decorType === 'desert' && h < 160) {
          ctx.strokeStyle = theme.terrainPatch;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(tx + 6, ty + 24);
          ctx.quadraticCurveTo(tx + 24, ty + 16, tx + 42, ty + 24);
          ctx.stroke();
        } else if (theme.decorType === 'ice' && h < 180) {
          ctx.fillStyle = theme.terrainPatch;
          ctx.beginPath();
          ctx.ellipse(tx + 24, ty + 24, 15, 9, 0.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.decorType === 'volcano' && h < 220) {
          ctx.fillStyle = 'rgba(234, 88, 12, 0.48)';
          ctx.beginPath();
          ctx.ellipse(tx + 24, ty + 24, 14, 9, 0.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.decorType === 'space' && h < 240) {
          ctx.fillStyle = 'rgba(224, 231, 255, 0.55)';
          ctx.beginPath();
          ctx.arc(tx + (h % 38) + 5, ty + ((h * 7) % 38) + 5, h % 3 === 0 ? 2 : 1.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (theme.decorType === 'hell' && h < 200) {
          ctx.fillStyle = 'rgba(190, 18, 60, 0.36)';
          ctx.beginPath();
          ctx.ellipse(tx + 24, ty + 24, 15, 9, 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Walkable carved road tile
        ctx.fillStyle = (r + c) % 2 === 0 ? theme.roadBase : theme.roadAlt;
        ctx.fillRect(tx, ty, TILE_SIZE, TILE_SIZE);

        // Subtle warm pebbles / road texture
        if (h < 180 && grid[r][c] === '.') {
          ctx.fillStyle = theme.roadPebble;
          ctx.globalAlpha = 0.35;
          ctx.beginPath();
          ctx.ellipse(tx + 12 + (h % 20), ty + 14 + ((h * 3) % 20), 3.5, 2.2, 0.3, 0, Math.PI * 2);
          ctx.fill();
          if (h < 70) {
            ctx.beginPath();
            ctx.arc(tx + 32, ty + 34, 2, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        // Autotiled organic terrain-over-road edge borders (exact cozy storybook look!)
        const topW = isTerrain(grid, r - 1, c);
        const botW = isTerrain(grid, r + 1, c);
        const leftW = isTerrain(grid, r, c - 1);
        const rightW = isTerrain(grid, r, c + 1);

        if (topW) {
          // Soil shadow lip under top grass edge
          ctx.fillStyle = theme.roadLip;
          ctx.fillRect(tx, ty + 4, TILE_SIZE, 5);
          // Organic scalloped grass/terrain overhang
          ctx.fillStyle = theme.terrainEdge;
          ctx.fillRect(tx, ty, TILE_SIZE, 5);
          for (let sx = 4; sx < TILE_SIZE; sx += 12) {
            ctx.beginPath();
            ctx.arc(tx + sx + 3, ty + 5, 4, 0, Math.PI);
            ctx.fill();
          }
        }
        if (botW) {
          ctx.fillStyle = theme.roadLip;
          ctx.fillRect(tx, ty + TILE_SIZE - 8, TILE_SIZE, 4);
          ctx.fillStyle = theme.terrainEdge;
          ctx.fillRect(tx, ty + TILE_SIZE - 5, TILE_SIZE, 5);
          for (let sx = 4; sx < TILE_SIZE; sx += 12) {
            ctx.beginPath();
            ctx.arc(tx + sx + 3, ty + TILE_SIZE - 5, 3.5, Math.PI, 0);
            ctx.fill();
          }
        }
        if (leftW) {
          ctx.fillStyle = theme.roadLip;
          ctx.fillRect(tx + 4, ty, 4, TILE_SIZE);
          ctx.fillStyle = theme.terrainEdge;
          ctx.fillRect(tx, ty, 5, TILE_SIZE);
          for (let sy = 4; sy < TILE_SIZE; sy += 12) {
            ctx.beginPath();
            ctx.arc(tx + 5, ty + sy + 3, 3.5, -Math.PI / 2, Math.PI / 2);
            ctx.fill();
          }
        }
        if (rightW) {
          ctx.fillStyle = theme.roadLip;
          ctx.fillRect(tx + TILE_SIZE - 8, ty, 4, TILE_SIZE);
          ctx.fillStyle = theme.terrainEdge;
          ctx.fillRect(tx + TILE_SIZE - 5, ty, 5, TILE_SIZE);
          for (let sy = 4; sy < TILE_SIZE; sy += 12) {
            ctx.beginPath();
            ctx.arc(tx + TILE_SIZE - 5, ty + sy + 3, 3.5, Math.PI / 2, (Math.PI * 3) / 2);
            ctx.fill();
          }
        }
      }
    }
  }
}

function drawTerrainProps(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  theme: WorldTheme,
  startCol: number,
  endCol: number,
  startRow: number,
  endRow: number,
  _t: number
) {
  const grid = engine.stage.grid;
  const oakImg = getSprite('tree_oak');
  const pineImg = getSprite('tree_pine');
  const tentImg = getSprite('tent');
  const signImg = getSprite('signpost');
  const desertImg = getSprite('prop_desert');
  const iceImg = getSprite('prop_ice');
  const volcanoImg = getSprite('prop_volcano');
  const spaceImg = getSprite('prop_space');

  // Helper: check if (r,c) is surrounded safely by terrain so big trees never cover road lanes!
  const isDeepTerrain = (r: number, c: number) =>
    isTerrain(grid, r, c) &&
    isTerrain(grid, r - 1, c) &&
    isTerrain(grid, r + 1, c) &&
    isTerrain(grid, r, c - 1) &&
    isTerrain(grid, r, c + 1);

  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      if (grid[r][c] !== '#') continue;

      const cx = (c + 0.5) * TILE_SIZE;
      const cy = (r + 0.5) * TILE_SIZE;
      const h = tileHash(r, c, engine.stageIdx + 99);

      // Place cute signpost right next to a road corner!
      const roadBelow = !isTerrain(grid, r + 1, c);
      const roadLeft = !isTerrain(grid, r, c - 1);
      const roadRight = !isTerrain(grid, r, c + 1);
      if (roadBelow && (roadLeft || roadRight) && h % 3 === 0) {
        if (signImg) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
          ctx.beginPath();
          ctx.ellipse(cx, cy + 14, 12, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.drawImage(signImg, cx - 18, cy - 28, 36, 46);
        }
        continue;
      }

      // Small edge props (tiny bushes/stones) right along road borders (never covering the road)
      if (!isDeepTerrain(r, c)) {
        if (theme.decorType === 'forest' && h < 130) {
          // Cute tiny green bush or stone beside the path
          ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          ctx.beginPath();
          ctx.ellipse(cx, cy + 8, 12, 5, 0, 0, Math.PI * 2);
          ctx.fill();
          if (h < 75) {
            ctx.fillStyle = '#4B953A';
            ctx.beginPath();
            ctx.arc(cx, cy + 2, 10, 0, Math.PI * 2);
            ctx.arc(cx - 7, cy + 4, 7, 0, Math.PI * 2);
            ctx.arc(cx + 7, cy + 4, 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#7FD15B';
            ctx.beginPath();
            ctx.arc(cx - 2, cy - 1, 6, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#7C8594';
            ctx.beginPath();
            ctx.ellipse(cx, cy + 3, 10, 7, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#A8B2C2';
            ctx.beginPath();
            ctx.ellipse(cx - 2, cy + 1, 5, 3, -0.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        continue;
      }

      // Large illustrated props on deep terrain (only on spaced grid cells so they don't crowd)
      if ((r + c) % 2 !== 0) continue;

      let sprite: HTMLImageElement | null = null;
      let drawW = 86;
      let drawH = 96;

      if (theme.decorType === 'forest') {
        if (h < 35 && tentImg) {
          sprite = tentImg;
          drawW = 88;
          drawH = 70;
        } else if (h < 165 && oakImg) {
          sprite = oakImg;
          drawW = 92;
          drawH = 98;
        } else if (h < 285 && pineImg) {
          sprite = pineImg;
          drawW = 76;
          drawH = 104;
        }
      } else if (theme.decorType === 'desert' && h < 190 && desertImg) {
        sprite = desertImg;
        drawW = 88;
        drawH = 98;
      } else if (theme.decorType === 'ice' && h < 220 && iceImg) {
        sprite = iceImg;
        drawW = 82;
        drawH = 100;
      } else if (theme.decorType === 'volcano' && h < 200 && volcanoImg) {
        sprite = volcanoImg;
        drawW = 82;
        drawH = 96;
      } else if (theme.decorType === 'space' && h < 170 && spaceImg) {
        sprite = spaceImg;
        drawW = 74;
        drawH = 88;
      } else if (theme.decorType === 'hell' && h < 200) {
        if (h < 120 && volcanoImg) {
          sprite = volcanoImg;
          drawW = 84;
          drawH = 98;
        } else if (spaceImg) {
          sprite = spaceImg;
          drawW = 72;
          drawH = 84;
        }
      }

      if (sprite) {
        // Soft ground shadow beneath prop
        ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 14, drawW * 0.34, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.drawImage(sprite, cx - drawW / 2, cy - drawH + 22, drawW, drawH);
      }
    }
  }
}

function drawSpecialRoadTiles(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  theme: WorldTheme,
  startCol: number,
  endCol: number,
  startRow: number,
  endRow: number,
  t: number
) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const ch = engine.stage.grid[r][c];
      const tx = c * TILE_SIZE;
      const ty = r * TILE_SIZE;
      const cx = tx + TILE_SIZE / 2;
      const cy = ty + TILE_SIZE / 2;

      if (ch === 'S') {
        ctx.fillStyle = 'rgba(59, 130, 246, 0.22)';
        roundRectPath(ctx, tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8, 10);
        ctx.fill();
        ctx.strokeStyle = '#3B82F6';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#1D4ED8';
        ctx.font = '900 10px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('START', cx, ty + TILE_SIZE - 7);
      } else if (ch === 'M') {
        // Sticky mud / moss slow zone (0.62x speed)
        ctx.fillStyle = 'rgba(101, 78, 52, 0.42)';
        ctx.fillRect(tx + 1, ty + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        ctx.fillStyle = 'rgba(82, 60, 38, 0.48)';
        ctx.beginPath();
        ctx.ellipse(cx - 8, cy - 6, 8, 5, 0.3, 0, Math.PI * 2);
        ctx.ellipse(cx + 9, cy + 7, 7, 4.5, -0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (ch === 'F') {
        ctx.fillStyle = 'rgba(244, 208, 111, 0.34)';
        ctx.fillRect(tx + 1, ty + 1, TILE_SIZE - 2, TILE_SIZE - 2);
        ctx.strokeStyle = 'rgba(180, 120, 40, 0.72)';
        ctx.lineWidth = 2.2;
        for (let i = -1; i <= 1; i++) {
          const ox = i * 11;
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
        roundRectPath(ctx, tx + 7, ty + 7, TILE_SIZE - 14, TILE_SIZE - 14, 9);
        ctx.fill();
        ctx.fillStyle = pressed ? '#64748B' : baseColor;
        const pad = pressed ? 12 : 9;
        roundRectPath(ctx, tx + pad, ty + pad, TILE_SIZE - pad * 2, TILE_SIZE - pad * 2, 6);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 15px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isA ? 'A' : 'B', cx, cy + 1);
        ctx.textBaseline = 'alphabetic';
      } else if ((ch === 'A' && !engine.switchA) || (ch === 'B' && !engine.switchB)) {
        const isA = ch === 'A';
        const color = isA ? '#16A34A' : '#0284C7';
        const hi = isA ? '#86EFAC' : '#7DD3FC';
        ctx.fillStyle = '#0F172A';
        roundRectPath(ctx, tx + 2, ty + 2, TILE_SIZE - 4, TILE_SIZE - 4, 8);
        ctx.fill();
        ctx.fillStyle = color;
        roundRectPath(ctx, tx + 5, ty + 5, TILE_SIZE - 10, TILE_SIZE - 10, 6);
        ctx.fill();
        ctx.strokeStyle = hi;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 16px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(isA ? 'A' : 'B', cx, cy + 1);
        ctx.textBaseline = 'alphabetic';
      } else if ((ch === 'A' && engine.switchA) || (ch === 'B' && engine.switchB)) {
        ctx.strokeStyle = ch === 'A' ? 'rgba(34, 197, 94, 0.5)' : 'rgba(56, 189, 248, 0.5)';
        ctx.setLineDash([5, 4]);
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 5, ty + 5, TILE_SIZE - 10, TILE_SIZE - 10);
        ctx.setLineDash([]);
      } else if (ch === 'X') {
        drawStaticHazardTile(ctx, tx, ty, theme, t);
      } else if (ch === 'P' || ch === 'Q') {
        const isP = ch === 'P';
        const c1 = isP ? '#A855F7' : '#EC4899';
        const c2 = isP ? '#38BDF8' : '#FBBF24';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(t * (isP ? 3 : -3));
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 21);
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.5, c1);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 21, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = c2;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 1.45);
        ctx.stroke();
        ctx.restore();
      } else if (ch === 'G') {
        drawGoalPortal(ctx, cx, cy, engine, t);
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

  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  roundRectPath(ctx, tx + 4, ty + 4, TILE_SIZE - 8, TILE_SIZE - 8, 8);
  ctx.fill();

  const spikes = [
    { x: cx - 10, y: cy - 8 },
    { x: cx + 10, y: cy - 8 },
    { x: cx, y: cy + 1 },
    { x: cx - 10, y: cy + 10 },
    { x: cx + 10, y: cy + 10 },
  ];
  for (const s of spikes) {
    ctx.fillStyle = theme.hazardColor;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 8);
    ctx.lineTo(s.x + 7, s.y + 6);
    ctx.lineTo(s.x - 7, s.y + 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = theme.hazardGlow;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y - 6 + Math.sin(t * 6) * 0.5);
    ctx.lineTo(s.x + 2.5, s.y + 4);
    ctx.lineTo(s.x - 2.5, s.y + 4);
    ctx.closePath();
    ctx.fill();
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
    const pulse = 1 + 0.08 * Math.sin(t * 7);
    ctx.scale(pulse, pulse);

    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
    glow.addColorStop(0, '#FFFFFF');
    glow.addColorStop(0.45, '#4ADE80');
    glow.addColorStop(0.8, '#FACC15');
    glow.addColorStop(1, 'rgba(74, 222, 128, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(t * 3.5);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, 15, (i * Math.PI * 2) / 3, (i * Math.PI * 2) / 3 + 1.15);
      ctx.stroke();
    }
    ctx.rotate(-t * 3.5);
    ctx.fillStyle = '#052E16';
    ctx.font = '900 11px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('GOAL', 0, 1);
  } else {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#FDE047';
    ctx.font = '900 12px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🔒${remaining}`, 0, 1);
  }

  ctx.restore();
}

function drawCoins(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  t: number
) {
  const coinImg = getSprite('coin');

  for (const coin of engine.coins) {
    if (coin.collected) continue;
    if (
      coin.x < camX - 40 ||
      coin.x > camX + viewW + 40 ||
      coin.y < camY - 40 ||
      coin.y > camY + viewH + 40
    ) {
      continue;
    }

    const bob = Math.sin(t * 4.8 + coin.id * 1.1) * 4;
    ctx.save();
    ctx.translate(coin.x, coin.y + bob);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 17 - bob * 0.5, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm golden aura
    ctx.fillStyle = 'rgba(250, 204, 21, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();

    if (coinImg) {
      const sz = 32;
      ctx.drawImage(coinImg, -sz / 2, -sz / 2, sz, sz);
    } else {
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawGlowingEnergyOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  _t: number
) {
  // Calm watercolor-soft blue energy sphere (zero harsh flicker)
  ctx.save();
  ctx.translate(x, y);

  const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.45);
  halo.addColorStop(0, 'rgba(130, 218, 245, 0.55)');
  halo.addColorStop(1, 'rgba(130, 218, 245, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
  ctx.fill();

  const core = ctx.createRadialGradient(-r * 0.25, -r * 0.25, 2, 0, 0, r);
  core.addColorStop(0, '#F5FDFF');
  core.addColorStop(0.55, '#9CE3F8');
  core.addColorStop(1, '#3B9ED4');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#2A6A94';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.restore();
}

function drawDynamicObstacles(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  t: number
) {
  for (const obs of engine.stage.obstacles) {
    if (obs.type === 'laser') {
      const x1 = obs.x1 * TILE_SIZE;
      const y1 = obs.y1 * TILE_SIZE;
      const x2 = obs.x2 * TILE_SIZE;
      const y2 = obs.y2 * TILE_SIZE;
      const lState = evaluateLaserState(obs, t);

      if (lState.state === 'warning') {
        ctx.strokeStyle = 'rgba(225, 95, 95, 0.72)';
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (lState.state === 'on') {
        ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
        ctx.lineWidth = 16;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = obs.color ?? '#FB7185';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }

      for (const [ex, ey] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(ex, ey, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle =
          lState.state === 'on'
            ? '#FF2E63'
            : lState.state === 'warning'
              ? '#FACC15'
              : '#64748B';
        ctx.beginPath();
        ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (obs.type === 'orbit') {
      const cx = obs.cx * TILE_SIZE;
      const cy = obs.cy * TILE_SIZE;
      const orbs = evaluateOrbitOrbs(obs, t);

      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.arc(cx, cy, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 2;
      for (const orb of orbs) {
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(orb.x, orb.y);
        ctx.stroke();
      }

      for (const orb of orbs) {
        if (obs.style === 'orb') {
          drawGlowingEnergyOrb(ctx, orb.x, orb.y, obs.orbRadius + 2, t);
        } else {
          drawOrbitOrb(ctx, orb.x, orb.y, obs.orbRadius, obs.style, t);
        }
      }
    } else if (obs.type === 'patrol') {
      const pos = evaluatePatrolPosition(obs, t);
      if (
        pos.x < camX - 60 ||
        pos.x > camX + viewW + 60 ||
        pos.y < camY - 60 ||
        pos.y > camY + viewH + 60
      ) {
        continue;
      }
      if (obs.style === 'orb') {
        drawGlowingEnergyOrb(ctx, pos.x, pos.y, obs.radius, t);
      } else {
        drawPatrolEnemy(ctx, pos.x, pos.y, obs.radius, obs.style, t);
      }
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
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r + 5);
    grad.addColorStop(0, '#FEF08A');
    grad.addColorStop(0.5, '#F97316');
    grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'ice') {
    ctx.rotate(t * 4);
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.lineTo(Math.cos(a) * (r + 3), Math.sin(a) * (r + 3));
      ctx.lineTo(Math.cos(a + Math.PI / 4) * (r * 0.55), Math.sin(a + Math.PI / 4) * (r * 0.55));
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (style === 'plasma') {
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r + 5);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.5, '#E879F9');
    grad.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.rotate(t * 5);
    ctx.fillStyle = '#DC2626';
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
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

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(0, r * 0.85, r * 0.8, r * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();

  if (style === 'saw') {
    ctx.rotate(t * 10);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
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
    ctx.arc(-4, -5, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-5, -1, 3.2, 0, Math.PI * 2);
    ctx.arc(5, -1, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-5, -1, 1.6, 0, Math.PI * 2);
    ctx.arc(5, -1, 1.6, 0, Math.PI * 2);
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
    ctx.arc(-4.5, -5.5, 2.5, 0, Math.PI * 2);
    ctx.arc(4.5, -5.5, 2.5, 0, Math.PI * 2);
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
    ctx.arc(-4.5, -2, 2.6, 0, Math.PI * 2);
    ctx.arc(4.5, -2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  } else {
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
    ctx.globalAlpha = Math.max(0, tr.alpha * 0.32);
    ctx.beginPath();
    ctx.arc(tr.x, tr.y, 9 * ratio, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSoli(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  players: PlayerInfo[],
  t: number
) {
  const { x, y, dirX, dirY } = engine;
  const r = PLAYER_VISUAL_RADIUS;
  const soliImg = getSprite('soli');

  ctx.save();
  ctx.translate(x, y);

  // Subtle floating 4-way key indicator badges around Soli when active or ready
  const keyOffsets: Record<DirKey, [number, number]> = {
    W: [0, -34],
    S: [0, 32],
    A: [-32, 0],
    D: [32, 0],
  };

  for (const k of ALL_KEYS) {
    const active = engine.heldKeys.has(k);
    if (!active && engine.phase !== 'ready') continue;
    const owner = getKeyOwner(players, k);
    const color = owner?.color ?? '#FFFFFF';
    const [ox, oy] = keyOffsets[k];

    ctx.save();
    ctx.translate(ox, oy);
    ctx.fillStyle = active ? color : 'rgba(15, 23, 42, 0.65)';
    ctx.globalAlpha = active ? 0.96 : 0.72;
    roundRectPath(ctx, -9, -9, 18, 18, 5);
    ctx.fill();
    ctx.strokeStyle = active ? '#FFFFFF' : color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '900 10px Nunito, sans-serif';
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
    ctx.fillStyle = engine.wallDanger > 0.45 ? '#EF4444' : 'rgba(255, 255, 255, 0.95)';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(r + 12, 0);
    ctx.lineTo(r + 4, -5.5);
    ctx.lineTo(r + 4, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(74, 59, 50, 0.24)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 14, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Animated cute walk hop & waddle tilt
  const hopY = engine.moving ? -Math.abs(Math.sin(t * 16)) * 5 : Math.sin(t * 4) * 1.5;
  const tilt = engine.moving ? Math.sin(t * 16) * 0.09 : 0;

  ctx.save();
  ctx.translate(0, hopY);
  ctx.rotate(tilt);
  if (engine.facingLeft) ctx.scale(-1, 1);

  if (soliImg) {
    const drawW = 42;
    const drawH = 48;
    ctx.drawImage(soliImg, -drawW / 2, -drawH / 2 - 4, drawW, drawH);
  } else {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  if (engine.conflictAxis !== 'none') {
    ctx.fillStyle = '#FACC15';
    ctx.font = '900 12px Nunito, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeText('⚡충돌!', 0, -32);
    ctx.fillText('⚡충돌!', 0, -32);
  }

  ctx.restore();
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  theme: WorldTheme
) {
  const maxW = 204;
  const maxH = 128;
  const scale = Math.min(maxW / engine.cols, maxH / engine.rows);
  const mw = Math.round(engine.cols * scale);
  const mh = Math.round(engine.rows * scale);
  const pad = 8;
  const x0 = CANVAS_WIDTH - mw - pad * 2 - 12;
  const y0 = 12;

  ctx.save();
  // Cozy cream sketchbook sticky-note minimap
  ctx.fillStyle = 'rgba(252, 247, 234, 0.92)';
  roundRectPath(ctx, x0, y0, mw + pad * 2, mh + pad * 2, 10);
  ctx.fill();
  ctx.strokeStyle = '#4A3B32';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Tiny sage masking tape on top of minimap
  ctx.fillStyle = 'rgba(155, 200, 140, 0.78)';
  ctx.fillRect(x0 + (mw + pad * 2) / 2 - 18, y0 - 5, 36, 9);

  const ox = x0 + pad;
  const oy = y0 + pad;

  // Soft terrain backdrop
  ctx.fillStyle = 'rgba(130, 165, 115, 0.28)';
  ctx.fillRect(ox, oy, mw, mh);

  // Carved road silhouette
  ctx.fillStyle = theme.roadBase;
  for (let r = 0; r < engine.rows; r++) {
    const row = engine.stage.grid[r];
    for (let c = 0; c < engine.cols; c++) {
      if (row[c] !== '#') {
        ctx.fillRect(ox + c * scale, oy + r * scale, Math.ceil(scale), Math.ceil(scale));
      }
    }
  }

  // Remaining coins
  ctx.fillStyle = '#D97706';
  for (const coin of engine.coins) {
    if (coin.collected) continue;
    ctx.beginPath();
    ctx.arc(ox + (coin.x / TILE_SIZE) * scale, oy + (coin.y / TILE_SIZE) * scale, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Goal marker
  ctx.fillStyle = engine.allCoinsCollected() ? '#2E8B57' : '#C2410C';
  ctx.beginPath();
  ctx.arc(
    ox + (engine.goalPos.x / TILE_SIZE) * scale,
    oy + (engine.goalPos.y / TILE_SIZE) * scale,
    3.1,
    0,
    Math.PI * 2
  );
  ctx.fill();

  // Current camera viewport box (accounting for camZoom)
  const zoom = engine.camZoom || 1.0;
  ctx.strokeStyle = 'rgba(74, 59, 50, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(
    ox + (engine.camX / TILE_SIZE) * scale,
    oy + (engine.camY / TILE_SIZE) * scale,
    (CANVAS_WIDTH / zoom / TILE_SIZE) * scale,
    (CANVAS_HEIGHT / zoom / TILE_SIZE) * scale
  );

  // Steady Soli dot
  ctx.fillStyle = '#E05A5A';
  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(ox + (engine.x / TILE_SIZE) * scale, oy + (engine.y / TILE_SIZE) * scale, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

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
    ctx.font = '700 18px KyoboHandwriting2025, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.lineWidth = 4;
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
    ctx.restore();
  }
}

function drawCanvasEmoteBubbles(
  ctx: CanvasRenderingContext2D,
  engine: GameEngine,
  emotes: EmoteBubble[]
) {
  const recent = emotes.slice(-3); // oldest -> newest (max 3)
  const total = recent.length;
  const now = Date.now();

  ctx.save();
  ctx.font = '700 15px KyoboHandwriting2025, sans-serif';

  for (let i = 0; i < total; i++) {
    const emote = recent[i];
    // stackIndex 0 = newest (bottom-most, right above Soli), 1 = middle, 2 = top
    const stackIndex = total - 1 - i;
    const bx = engine.x;
    const by = engine.y - 52 - stackIndex * 34;

    const age = now - emote.createdAt;
    const fadeAlpha = age > 2600 ? Math.max(0.15, 1 - (age - 2600) / 600) : 1;
    const stackAlpha = stackIndex === 0 ? 1 : stackIndex === 1 ? 0.94 : 0.84;

    const label = `${emote.playerName}: ${emote.text}`;
    const textW = ctx.measureText(label).width;
    const w = Math.max(82, textW + 34);
    const h = 28;

    ctx.save();
    ctx.globalAlpha = fadeAlpha * stackAlpha;

    // Speech bubble body
    ctx.fillStyle = '#FFFDF7';
    roundRectPath(ctx, bx - w / 2, by - h / 2, w, h, 11);
    ctx.fill();
    ctx.strokeStyle = '#4A3B32';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Little comic tail only on bottom-most (newest) bubble
    if (stackIndex === 0) {
      ctx.beginPath();
      ctx.moveTo(bx - 5, by + h / 2 - 1);
      ctx.lineTo(bx, by + h / 2 + 6);
      ctx.lineTo(bx + 5, by + h / 2 - 1);
      ctx.closePath();
      ctx.fillStyle = '#FFFDF7';
      ctx.fill();
      ctx.stroke();
    }

    // Player color dot
    ctx.fillStyle = emote.color;
    ctx.beginPath();
    ctx.arc(bx - w / 2 + 12, by, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#4A3B32';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Emote text
    ctx.fillStyle = '#4A3B32';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, bx - w / 2 + 22, by + 1);
    ctx.restore();
  }

  ctx.restore();
}

function drawReadyCue(ctx: CanvasRenderingContext2D, engine: GameEngine) {
  ctx.save();
  const bx = CANVAS_WIDTH / 2 - 54;
  const by = 36;
  const readyText = '✏️ 방향키(W A S D)를 누르면 출발해요! (정지 불가)';
  ctx.font = '700 17px KyoboHandwriting2025, sans-serif';
  const readyW = Math.max(390, ctx.measureText(readyText).width + 44);
  // Warm cream notebook memo banner (steady, zero flashing)
  ctx.fillStyle = 'rgba(253, 248, 235, 0.94)';
  roundRectPath(ctx, bx - readyW / 2, by - 18, readyW, 36, 14);
  ctx.fill();
  ctx.strokeStyle = '#4A3B32';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#4A3B32';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(readyText, bx, by + 1);
  ctx.restore();

  if (engine.stage.tip) {
    ctx.save();
    ctx.font = '700 15px KyoboHandwriting2025, sans-serif';
    const tipText = `📝 ${engine.stage.tip}`;
    const pillW = Math.min(CANVAS_WIDTH - 48, Math.max(360, ctx.measureText(tipText).width + 40));
    ctx.fillStyle = 'rgba(254, 246, 214, 0.94)';
    roundRectPath(ctx, CANVAS_WIDTH / 2 - pillW / 2, CANVAS_HEIGHT - 44, pillW, 32, 12);
    ctx.fill();
    ctx.strokeStyle = '#4A3B32';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#4A3B32';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tipText, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 27);
    ctx.restore();
  }
}
