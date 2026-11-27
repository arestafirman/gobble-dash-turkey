// Gobble Dash — drawing only: the run's state and the current
// screen in, pixels out. Every sprite is drawn from flat shapes
// on the canvas (turkey, farmer, farmhouse, oven, knife, corn,
// gravy boat, woods) — no image files, no fonts to load, nothing
// fetched. The playfield is a fixed 1280 x 800 canvas.

import { GAME_CONFIG as CFG, stageForYard } from './config.js';
import { KIND_CORN, KIND_GRAVY, KIND_KNIFE, KIND_OVEN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_CAUGHT = 'caught';
export const SCREEN_ESCAPED = 'escaped';

const FONT_BODY = 'system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_DISPLAY = 'Georgia, "Times New Roman", serif';

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, color, align, font, weight) {
  ctx.font = `${weight || ''} ${size}px ${font || FONT_BODY}`.trim();
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(value, x, y);
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const P = CFG.palette;
  // Button rectangles the loop reads after each draw, so a mouse
  // click can start or restart the game.
  const buttons = { start: null, restart: null };

  function drawSky(progress, stageShift) {
    const gradient = ctx.createLinearGradient(0, 0, 0, CFG.groundY);
    gradient.addColorStop(0, P.skyTop);
    gradient.addColorStop(0.55, P.skyMid);
    gradient.addColorStop(1, P.skyLow);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, CFG.width, CFG.groundY + 2);
    // Low sun and its glow, sinking as the run goes on.
    const sunX = 980 - progress * 120;
    const sunY = 300 + progress * 60 + stageShift * 12;
    const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 190);
    glow.addColorStop(0, P.sunGlow);
    glow.addColorStop(1, 'rgba(255, 157, 69, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = P.sun;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 52, 0, Math.PI * 2);
    ctx.fill();
    // Slow clouds, warm in the dusk light.
    ctx.fillStyle = 'rgba(255, 190, 120, 0.5)';
    for (const [cx, cy, cw] of [[220, 130, 150], [620, 90, 190], [1050, 160, 130]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw, 22, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHillsAndWoods(run) {
    const progress = run.distanceYards / CFG.totalYards;
    ctx.fillStyle = P.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, CFG.groundY);
    ctx.quadraticCurveTo(320, 520, 700, CFG.groundY);
    ctx.quadraticCurveTo(1000, 560, CFG.width, CFG.groundY);
    ctx.closePath();
    ctx.fill();
    // The woods the turkey is running to: a dark tree wall that
    // slides in from the right as the finish gets closer.
    const woodsX = 1420 - progress * 560;
    ctx.fillStyle = P.woods;
    for (let i = 0; i < 9; i += 1) {
      const treeX = woodsX + i * 52;
      if (treeX < -40 || treeX > CFG.width + 60) continue;
      ctx.beginPath();
      ctx.moveTo(treeX - 34, CFG.groundY);
      ctx.lineTo(treeX, CFG.groundY - 190 - (i % 3) * 26);
      ctx.lineTo(treeX + 34, CFG.groundY);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = P.woodsEdge;
      ctx.fillRect(treeX - 5, CFG.groundY - 60, 10, 60);
      ctx.fillStyle = P.woods;
    }
    if (progress > 0.92) {
      // Park the banner right of the end panel (which spans
      // x 320-960) so it is never clipped by it: centred at
      // 1085 it reads whole, clear of the panel edge.
      text(ctx, 'THE WOODS', Math.min(Math.max(woodsX + 150, 1085), CFG.width - 100), CFG.groundY - 210, 30, '#cfe8a8', 'center', FONT_DISPLAY, 'bold');
    }
  }

  function drawFarmhouse(doorX) {
    // Farmhouse wall, roof, door and a lit window, at doorX.
    ctx.fillStyle = P.farmhouseWall;
    ctx.fillRect(doorX - 130, 380, 260, CFG.groundY - 380);
    ctx.fillStyle = P.farmhouseRoof;
    ctx.beginPath();
    ctx.moveTo(doorX - 155, 382);
    ctx.lineTo(doorX, 300);
    ctx.lineTo(doorX + 155, 382);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5a2e14';
    ctx.fillRect(doorX - 34, 500, 68, CFG.groundY - 500);
    ctx.fillStyle = '#ffd97a';
    ctx.fillRect(doorX - 105, 430, 54, 54);
    ctx.fillRect(doorX + 52, 430, 54, 54);
    ctx.strokeStyle = '#5a2e14';
    ctx.lineWidth = 4;
    ctx.strokeRect(doorX - 105, 430, 54, 54);
    ctx.strokeRect(doorX + 52, 430, 54, 54);
    // Chimney with a curl of smoke.
    ctx.fillStyle = '#6e3a1e';
    ctx.fillRect(doorX + 92, 318, 30, 66);
    ctx.fillStyle = 'rgba(230, 220, 200, 0.5)';
    ctx.beginPath();
    ctx.ellipse(doorX + 118, 288, 14, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(doorX + 128, 262, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGround(run) {
    ctx.fillStyle = P.ground;
    ctx.fillRect(0, CFG.groundY, CFG.width, CFG.height - CFG.groundY);
    ctx.fillStyle = P.groundDark;
    ctx.fillRect(0, CFG.groundY, CFG.width, 8);
    // Fence posts scrolling past at full speed, plus grass tufts.
    const scroll = (run.distanceYards * CFG.pxPerYard) % 110;
    ctx.fillStyle = P.fence;
    for (let x = -scroll; x < CFG.width + 110; x += 110) {
      ctx.fillRect(x, CFG.groundY - 44, 10, 44);
    }
    ctx.fillRect(0, CFG.groundY - 34, CFG.width, 7);
    ctx.strokeStyle = P.grass;
    ctx.lineWidth = 3;
    for (let x = -scroll; x < CFG.width + 110; x += 110) {
      const gx = x + 48;
      ctx.beginPath();
      ctx.moveTo(gx, CFG.groundY + 26);
      ctx.lineTo(gx - 7, CFG.groundY + 12);
      ctx.moveTo(gx, CFG.groundY + 26);
      ctx.lineTo(gx + 7, CFG.groundY + 12);
      ctx.stroke();
    }
  }

  /** The turkey: fan tail, brown body, red head and wattle, legs that run. */
  function drawTurkey(run, x, feetY, t) {
    const ducking = run.ducking;
    const airborne = !run.onGround;
    const bodyH = ducking ? CFG.duckHeight : CFG.turkeyHeight;
    const squash = airborne ? 0.94 : 1;
    const runPhase = t * 11;
    const legSwing = airborne ? 0.5 : Math.sin(runPhase) * 0.55;
    ctx.save();
    ctx.translate(x, feetY);
    ctx.scale(1, squash);
    // Tail fan.
    const tailColors = ['#a0522d', '#d2691e', '#e8a33c', '#c96a2e', '#8a5a2b'];
    for (let i = 0; i < 5; i += 1) {
      const angle = -Math.PI / 2 + (i - 2) * 0.38;
      ctx.save();
      ctx.rotate(angle);
      ctx.fillStyle = tailColors[i];
      ctx.beginPath();
      ctx.ellipse(0, -52, 13, 34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Legs.
    ctx.strokeStyle = '#e8a33c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.lineTo(-8 + legSwing * 16, 0);
    ctx.moveTo(8, -14);
    ctx.lineTo(8 - legSwing * 16, 0);
    ctx.stroke();
    // Body.
    ctx.fillStyle = P.turkeyBody;
    ctx.beginPath();
    ctx.ellipse(0, -bodyH * 0.55, 36, bodyH * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.turkeyDark;
    ctx.beginPath();
    ctx.ellipse(-6, -bodyH * 0.42, 26, bodyH * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wing.
    ctx.fillStyle = '#6e4520';
    ctx.beginPath();
    ctx.ellipse(-4, -bodyH * 0.5, 20, 12, -0.4 + (airborne ? -0.7 : Math.sin(runPhase) * 0.25), 0, Math.PI * 2);
    ctx.fill();
    // Neck, head, beak, wattle, eye.
    ctx.fillStyle = P.turkeyHead;
    ctx.fillRect(24, -bodyH - 22, 12, 30);
    ctx.beginPath();
    ctx.arc(32, -bodyH - 24, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = P.turkeyBeak;
    ctx.beginPath();
    ctx.moveTo(44, -bodyH - 28);
    ctx.lineTo(62, -bodyH - 22);
    ctx.lineTo(44, -bodyH - 16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.turkeyWattle;
    ctx.beginPath();
    ctx.ellipse(38, -bodyH - 8, 5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c0f08';
    ctx.beginPath();
    ctx.arc(36, -bodyH - 28, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Feather shield ring.
    if (run.shield) {
      ctx.strokeStyle = 'rgba(255, 210, 62, 0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, feetY - bodyH / 2, 62 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  /** The farmer: straw hat, overalls, a net, running after the turkey. */
  function drawFarmer(x, feetY, t, silhouette, lunging) {
    const swing = Math.sin(t * 10) * 0.5;
    const reach = lunging ? 1.6 : 1;
    ctx.save();
    ctx.translate(x, feetY);
    if (silhouette) {
      ctx.fillStyle = 'rgba(20, 8, 4, 0.92)';
      ctx.strokeStyle = 'rgba(20, 8, 4, 0.92)';
    } else {
      ctx.fillStyle = P.farmerOveralls;
      ctx.strokeStyle = '#3a2a18';
    }
    // Legs.
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-6, -52);
    ctx.lineTo(-6 + swing * 22, 0);
    ctx.moveTo(6, -52);
    ctx.lineTo(6 - swing * 22, 0);
    ctx.stroke();
    // Body and arms.
    ctx.fillStyle = silhouette ? 'rgba(20, 8, 4, 0.92)' : P.farmerShirt;
    ctx.fillRect(-18, -104, 36, 56);
    ctx.fillStyle = silhouette ? 'rgba(20, 8, 4, 0.92)' : P.farmerOveralls;
    ctx.fillRect(-16, -62, 32, 18);
    ctx.strokeStyle = silhouette ? 'rgba(20, 8, 4, 0.92)' : P.farmerShirt;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(14, -96);
    ctx.lineTo(34 + swing * 8, -72);
    ctx.moveTo(-14, -96);
    ctx.lineTo(-30, -70);
    ctx.stroke();
    // Head and straw hat.
    ctx.fillStyle = silhouette ? 'rgba(20, 8, 4, 0.92)' : '#e8b98a';
    ctx.beginPath();
    ctx.arc(0, -118, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = silhouette ? 'rgba(20, 8, 4, 0.92)' : P.farmerHat;
    ctx.beginPath();
    ctx.ellipse(0, -128, 30, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-14, -146, 28, 20);
    // The net, held out in front — lunged far forward on a grab.
    ctx.strokeStyle = silhouette ? 'rgba(20, 8, 4, 0.92)' : '#d8cfae';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(52 * reach, -84, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(34, -72);
    ctx.lineTo(46 * reach, -80);
    ctx.stroke();
    ctx.restore();
    if (lunging) {
      text(ctx, 'NET!  DUCK!', x + 60, feetY - 190, 26, P.danger, 'center', FONT_BODY, 'bold');
    }
  }

  function drawOven(entity, t) {
    const x = entity.x;
    const y = entity.y;
    // Heat glow on the ground.
    const glow = ctx.createRadialGradient(x + 36, CFG.groundY, 6, x + 36, CFG.groundY, 90);
    glow.addColorStop(0, 'rgba(255, 122, 26, 0.5)');
    glow.addColorStop(1, 'rgba(255, 122, 26, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 50, CFG.groundY - 80, 180, 90);
    ctx.fillStyle = P.ovenBody;
    roundedRect(ctx, x, y, 72, 74, 8);
    ctx.fill();
    ctx.fillStyle = '#222228';
    ctx.fillRect(x + 7, y + 10, 58, 34);
    // Fire inside the open oven door.
    ctx.fillStyle = P.ovenFire;
    ctx.beginPath();
    ctx.moveTo(x + 14, y + 42);
    ctx.quadraticCurveTo(x + 23, y + 12 + Math.sin(t * 9 + entity.flame) * 4, x + 31, y + 42);
    ctx.quadraticCurveTo(x + 40, y + 18 + Math.cos(t * 8 + entity.flame) * 4, x + 49, y + 42);
    ctx.quadraticCurveTo(x + 58, y + 22, x + 66, y + 42);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.ovenFlame;
    ctx.beginPath();
    ctx.ellipse(x + 36, y + 36, 10, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Smoke curls.
    ctx.fillStyle = 'rgba(200, 200, 200, 0.45)';
    for (let i = 0; i < 3; i += 1) {
      const sy = y - 8 - ((t * 22 + i * 26 + entity.flame * 9) % 78);
      ctx.beginPath();
      ctx.ellipse(x + 22 + i * 14 + Math.sin(t * 2 + i) * 5, sy, 9, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    text(ctx, 'OVEN', x + 36, y + 66, 13, '#ffb347', 'center', FONT_BODY, 'bold');
  }

  function drawKnife(entity, t) {
    if (entity.phase === 'telegraph') {
      // The shadow on the ground plus a warning flash: the only
      // fair warning before the blade drops. Drawn big on
      // purpose — the shadow and "!" must read at 300 px wide.
      const pulse = 0.55 + Math.sin(t * 14) * 0.3;
      ctx.fillStyle = `rgba(20, 8, 4, ${pulse})`;
      ctx.beginPath();
      ctx.ellipse(entity.x + 17, CFG.groundY + 6, 48, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(255, 77, 46, ${pulse})`;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(entity.x + 17, CFG.groundY - 72);
      ctx.lineTo(entity.x + 17, CFG.groundY - 18);
      ctx.stroke();
      text(ctx, '!', entity.x + 17, CFG.groundY - 78, 46, P.danger, 'center', FONT_BODY, 'bold');
      return;
    }
    const x = entity.x;
    const y = entity.y;
    // Blade and handle, point down. A dark outline keeps the
    // pale blade readable against the bright dusk sky.
    ctx.fillStyle = P.knifeBlade;
    ctx.beginPath();
    ctx.moveTo(x, y + 46);
    ctx.lineTo(x + 34, y + 46);
    ctx.lineTo(x + 17, y + 120);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3a2410';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = P.knifeHandle;
    roundedRect(ctx, x + 9, y, 16, 48, 6);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(x + 6, y + 52, 4, 52);
    if (entity.phase === 'stuck') {
      ctx.fillStyle = 'rgba(20, 8, 4, 0.5)';
      ctx.beginPath();
      ctx.ellipse(x + 17, CFG.groundY + 4, 26, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCorn(entity, t) {
    const bob = Math.sin(t * 5 + entity.bob) * 4;
    const x = entity.x + 17;
    const y = entity.y + 20 + bob;
    ctx.fillStyle = P.cornHusk;
    ctx.beginPath();
    ctx.moveTo(x - 14, y + 14);
    ctx.lineTo(x - 24, y + 26);
    ctx.lineTo(x - 10, y + 22);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.corn;
    ctx.beginPath();
    ctx.ellipse(x, y, 13, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d9a400';
    ctx.lineWidth = 1.5;
    for (let row = -2; row <= 2; row += 1) {
      ctx.beginPath();
      ctx.moveTo(x - 10, y + row * 7);
      ctx.lineTo(x + 10, y + row * 7);
      ctx.stroke();
    }
  }

  function drawGravy(entity, t) {
    const bob = Math.sin(t * 4 + entity.bob) * 3;
    const x = entity.x;
    const y = entity.y + bob;
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.moveTo(x, y + 12);
    ctx.quadraticCurveTo(x + 6, y + 44, x + 26, y + 44);
    ctx.quadraticCurveTo(x + 46, y + 44, x + 52, y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = P.gravy;
    ctx.beginPath();
    ctx.ellipse(x + 26, y + 14, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2ead8';
    ctx.beginPath();
    ctx.moveTo(x + 48, y + 16);
    ctx.quadraticCurveTo(x + 62, y + 8, x + 58, y + 2);
    ctx.lineTo(x + 52, y + 12);
    ctx.closePath();
    ctx.fill();
    text(ctx, 'GRAVY', x + 26, y + 62, 12, '#ffd97a', 'center', FONT_BODY, 'bold');
  }

  function drawEntities(run, t) {
    for (const entity of run.entities) {
      if (entity.kind === KIND_OVEN) drawOven(entity, t);
      else if (entity.kind === KIND_KNIFE) drawKnife(entity, t);
      else if (entity.kind === KIND_CORN) drawCorn(entity, t);
      else if (entity.kind === KIND_GRAVY) drawGravy(entity, t);
    }
  }

  function farmerScreenX(run) {
    // The farmer is always on screen at the left, closing in as
    // the gap in metres shrinks.
    return CFG.turkeyX - 110 - run.farmerGap * 6;
  }

  function drawScene(run, t, titleMode) {
    const stage = stageForYard(run.distanceYards);
    const progress = run.distanceYards / CFG.totalYards;
    drawSky(progress, stage.skyShift);
    drawHillsAndWoods(run);
    if (titleMode) {
      drawFarmhouse(300);
    } else if (run.distanceYards < 90) {
      drawFarmhouse(300 - run.distanceYards * CFG.pxPerYard * 0.45);
    }
    drawGround(run);
    drawEntities(run, t);
    // The farmer chases from behind. On the title screen he
    // stands fully in frame at the farmhouse's left edge (x 112:
    // body, hat and net all clear of the frame edge), instead of
    // being clipped off the left side by the chase formula.
    drawFarmer(titleMode ? 112 : farmerScreenX(run), CFG.groundY, t, titleMode, run.lunging);
    // The turkey, blinking while invulnerable after a hit. On the
    // title screen it stands in front of the farmhouse door
    // (x 300), in the open left half — clear of the title panel.
    const blink = run.invulnerable > 0 && Math.floor(run.invulnerable * 10) % 2 === 0;
    const turkeyDrawX = titleMode ? 300 : CFG.turkeyX;
    if (!blink) drawTurkey(run, turkeyDrawX, run.turkeyY, t);
  }

  function drawHud(run) {
    const yardsLeft = Math.max(0, Math.ceil(CFG.totalYards - run.distanceYards));
    const stage = stageForYard(run.distanceYards);
    ctx.fillStyle = P.hudPanel;
    ctx.fillRect(0, 0, CFG.width, 92);
    ctx.fillStyle = P.hudAccent;
    ctx.fillRect(0, 92, CFG.width, 3);
    // Score, left.
    text(ctx, 'SCORE', 24, 30, 15, P.hudAccent, 'left', FONT_BODY, 'bold');
    text(ctx, String(Math.floor(run.score)), 24, 66, 34, P.hudText, 'left', FONT_BODY, 'bold');
    // Distance progress, centre.
    const barX = 330;
    const barW = 620;
    const barY = 24;
    text(ctx, 'DISTANCE TO THE WOODS', barX, 20, 14, P.hudAccent, 'left', FONT_BODY, 'bold');
    ctx.fillStyle = 'rgba(255, 233, 176, 0.25)';
    roundedRect(ctx, barX, barY, barW, 22, 11);
    ctx.fill();
    const filled = Math.min(1, run.distanceYards / CFG.totalYards);
    ctx.fillStyle = P.hudAccent;
    roundedRect(ctx, barX, barY, Math.max(22, barW * filled), 22, 11);
    ctx.fill();
    ctx.fillStyle = P.woodsEdge;
    ctx.beginPath();
    ctx.moveTo(barX + barW + 16, barY - 8);
    ctx.lineTo(barX + barW + 4, barY + 8);
    ctx.lineTo(barX + barW + 28, barY + 8);
    ctx.closePath();
    ctx.fill();
    text(ctx, `${yardsLeft} YD TO THE WOODS  ·  ${stage.name}`, barX, 72, 20, P.hudText, 'left', FONT_BODY, 'bold');
    // Lives and shield, right.
    text(ctx, 'LIVES', 1000, 30, 15, P.hudAccent, 'left', FONT_BODY, 'bold');
    for (let i = 0; i < CFG.startLives; i += 1) {
      const fx = 1000 + i * 34;
      ctx.fillStyle = i < run.lives ? P.feather : 'rgba(255, 233, 176, 0.25)';
      ctx.beginPath();
      ctx.ellipse(fx + 12, 54, 11, 17, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    if (run.shield) {
      ctx.fillStyle = '#ffd23e';
      roundedRect(ctx, 1108, 40, 84, 30, 15);
      ctx.fill();
      text(ctx, 'SHIELD', 1150, 61, 14, '#5a2e14', 'center', FONT_BODY, 'bold');
    }
    // Farmer proximity meter. The gap text sits over the pale
    // clouds, so it gets a dark outline first — without it the
    // red "0m" vanishes against a cloud at thumbnail size.
    const gapText = `FARMER ${Math.max(0, Math.round(run.farmerGap))}m BEHIND`;
    const danger = run.farmerGap < 10;
    ctx.font = `bold 20px ${FONT_BODY}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(20, 8, 4, 0.9)';
    ctx.strokeText(gapText, 24, 128);
    text(ctx, gapText, 24, 128, 20, danger ? P.danger : '#ffb347', 'left', FONT_BODY, 'bold');
    ctx.fillStyle = 'rgba(255, 233, 176, 0.25)';
    roundedRect(ctx, 250, 112, 220, 16, 8);
    ctx.fill();
    ctx.fillStyle = danger ? P.danger : '#ff7a1a';
    roundedRect(ctx, 250, 112, 220 * (1 - run.farmerGap / CFG.farmerMaxGap), 16, 8);
    ctx.fill();
    // Dash cooldown, bottom left.
    const dashReady = run.dashCooldownLeft <= 0;
    const dashFraction = dashReady ? 1 : 1 - run.dashCooldownLeft / CFG.dashCooldown;
    text(ctx, 'GOBBLE DASH  [SHIFT]', 24, 762, 16, dashReady ? '#ffd23e' : P.hudText, 'left', FONT_BODY, 'bold');
    ctx.fillStyle = 'rgba(255, 233, 176, 0.25)';
    roundedRect(ctx, 230, 746, 200, 16, 8);
    ctx.fill();
    ctx.fillStyle = dashReady ? '#ffd23e' : '#ff7a1a';
    roundedRect(ctx, 230, 746, 200 * dashFraction, 16, 8);
    ctx.fill();
    if (run.gravyTimeLeft > 0) {
      text(ctx, `GRAVY BURST ${run.gravyTimeLeft.toFixed(1)}s`, 24, 716, 18, '#ffd97a', 'left', FONT_BODY, 'bold');
    }
    text(ctx, 'SPACE jump  ·  ↓ duck  ·  SHIFT dash', CFG.width - 24, 762, 16, 'rgba(255, 233, 176, 0.75)', 'right', FONT_BODY);
  }

  function drawButton(label, x, y, w, h, enabled) {
    ctx.fillStyle = enabled ? '#ffd23e' : 'rgba(255, 210, 62, 0.4)';
    roundedRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = '#5a2e14';
    ctx.lineWidth = 3;
    roundedRect(ctx, x, y, w, h, 12);
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 9, 26, '#5a2e14', 'center', FONT_BODY, 'bold');
    return { x, y, w, h };
  }

  function drawTitle(run, t, best) {
    drawScene(run, t, true);
    // A light dim only, so the farmyard scene stays readable
    // behind the panel instead of sinking into darkness.
    ctx.fillStyle = 'rgba(20, 8, 4, 0.28)';
    ctx.fillRect(0, 0, CFG.width, CFG.height);
    // Narrow right-hand panel: 540 px = 42% of the frame, so the
    // turkey, farmer and farmhouse own the whole left half and
    // the title is an overlay, not the frame's content.
    const panelX = 690;
    const panelY = 80;
    const panelW = 540;
    const panelH = 620;
    const centreX = panelX + panelW / 2;
    ctx.fillStyle = 'rgba(28, 14, 6, 0.88)';
    roundedRect(ctx, panelX, panelY, panelW, panelH, 20);
    ctx.fill();
    ctx.strokeStyle = P.hudAccent;
    ctx.lineWidth = 3;
    roundedRect(ctx, panelX, panelY, panelW, panelH, 20);
    ctx.stroke();
    text(ctx, 'GOBBLE DASH', centreX, 188, 56, '#ffd23e', 'center', FONT_DISPLAY, 'bold');
    text(ctx, '400 yards to freedom', centreX, 230, 26, P.hudText, 'center', FONT_DISPLAY);
    text(ctx, 'Thanksgiving is coming.', centreX, 288, 20, '#ffb347', 'center', FONT_BODY);
    text(ctx, 'The farmer is coming faster.', centreX, 320, 20, '#ffb347', 'center', FONT_BODY);
    text(ctx, 'Dodge the burning oven.', centreX, 364, 20, P.hudText, 'center', FONT_BODY);
    text(ctx, 'Duck the carving knife.', centreX, 396, 20, P.hudText, 'center', FONT_BODY);
    text(ctx, 'Grab corn, gulp gravy, dash for the woods.', centreX, 428, 20, P.hudText, 'center', FONT_BODY);
    text(ctx, 'SPACE / ↑  jump      ↓  duck', centreX, 482, 20, '#cfe8a8', 'center', FONT_BODY, 'bold');
    text(ctx, 'SHIFT  Gobble Dash', centreX, 514, 20, '#cfe8a8', 'center', FONT_BODY, 'bold');
    if (best > 0) text(ctx, `Best score: ${best}`, centreX, 546, 20, P.hudText, 'center', FONT_BODY);
    buttons.start = drawButton('▶  START THE RUN', centreX - 160, 566, 320, 64, true);
    text(ctx, 'or click anywhere to start', centreX, 662, 17, 'rgba(255, 233, 176, 0.7)', 'center', FONT_BODY);
    buttons.restart = null;
  }

  function drawEndPanel(title, titleColor, lines, buttonLabel) {
    ctx.fillStyle = 'rgba(20, 8, 4, 0.55)';
    ctx.fillRect(0, 0, CFG.width, CFG.height);
    const panelX = 320;
    const panelY = 150;
    const panelW = 640;
    const panelH = 480;
    ctx.fillStyle = 'rgba(28, 14, 6, 0.92)';
    roundedRect(ctx, panelX, panelY, panelW, panelH, 20);
    ctx.fill();
    ctx.strokeStyle = titleColor;
    ctx.lineWidth = 3;
    roundedRect(ctx, panelX, panelY, panelW, panelH, 20);
    ctx.stroke();
    text(ctx, title, 640, 262, 64, titleColor, 'center', FONT_DISPLAY, 'bold');
    lines.forEach((line, index) => {
      text(ctx, line, 640, 330 + index * 38, 24, P.hudText, 'center', FONT_BODY);
    });
    buttons.restart = drawButton(buttonLabel, 470, 520, 340, 64, true);
    buttons.start = null;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(20, 8, 4, 0.55)';
    ctx.fillRect(0, 0, CFG.width, CFG.height);
    text(ctx, 'PAUSED', 640, 380, 64, P.hudText, 'center', FONT_DISPLAY, 'bold');
    text(ctx, 'Press P or click to keep running', 640, 440, 24, P.hudText, 'center', FONT_BODY);
    buttons.start = null;
    buttons.restart = null;
  }

  /** Paint one frame. `extra` carries the best score and the final time. */
  function draw(run, screen, extra) {
    const t = run.runningTime;
    ctx.clearRect(0, 0, CFG.width, CFG.height);
    if (screen === SCREEN_TITLE) {
      drawTitle(run, t, extra.best || 0);
      return;
    }
    drawScene(run, t, false);
    drawHud(run);
    if (screen === SCREEN_CAUGHT) {
      const yard = Math.floor(run.distanceYards);
      drawEndPanel('SUNDAY ROAST', P.danger, [
        `The farmer got you at yard ${yard} of 400.`,
        `Score ${Math.floor(run.score)}  ·  ${run.cornCollected} corn  ·  ${run.hazardsDodged} hazards dodged`,
        'The oven is already warm. Run again, faster.',
      ], '↻  RUN AGAIN');
    } else if (screen === SCREEN_ESCAPED) {
      drawEndPanel('FREE RANGE!', '#cfe8a8', [
        `You made the woods in ${formatTime(extra.finalTime || run.elapsed)}.`,
        `Score ${Math.floor(run.score)}  ·  ${run.cornCollected} corn  ·  ${run.gravyCollected} gravy boats`,
        'No turkey was roasted today.',
      ], '↻  RUN AGAIN');
    } else if (screen === SCREEN_PAUSED) {
      drawPaused();
    }
  }

  return { draw, buttons, formatTime };
}
