// ============ КОНСТАНТЫ ============
const W = 960, H = 600;
const FLOOR_Y = 500;
const HUD_H = 92;

let SPITTLE_NATIVE_LEFT = true;

const COLORS = {
  wallTop: '#252736',
  wallBottom: '#1d1f2b',
  floor: '#2b2433',
  bedFrame: '#5c3c22',
  mattress: '#e8e6e1',
  pillow: '#ffffff',
  blanket: '#426394',
  blanketFold: '#365380',
  door: '#6d4c2d',
  doorDark: '#4e351e',
  chairBack: '#9e2a22',
  chairSeat: '#c0392b',
  chairHi: '#d94b3d'
};

// ============ РАСКЛАДКА ============
const LAYOUT = {
  chairX: 250,
  chairY: 435,
  spittleHipY: 435,
  spittleTorsoTop: 348,
  spittleHeadY: 296,
  spittleHeadSize: 86,

  bedX: 600,
  bedY: 438,
  bedW: 310,
  bedH: 112,
  jenaHeadX: 700,
  jenaHeadY: 460,
  jenaHeadSize: 80,

  guestStopX: 825,
  guestStopY: 448,

  doorRightX: 890, doorRightY: 260,
  doorLeftX: 20,   doorLeftY: 260,
  doorW: 58, doorH: 175,

  bedZone: { x1: 430, y1: 340, x2: 780, y2: 560 }
};

const STICK_COLORS = {
  spittle: '#4dd0e1',
  spittleOutline: '#0b3c49',
  guests: [
    { body: '#66bb6a', outline: '#173d1a' },
    { body: '#ab47bc', outline: '#3a1040' },
    { body: '#ffa726', outline: '#543000' },
    { body: '#ef5350', outline: '#541010' },
    { body: '#42a5f5', outline: '#0d2c54' }
  ],
  jena: '#ff8a80',
  jenaOutline: '#5c1914'
};

// ============ СОСТОЯНИЕ ============
const state = {
  coins: 0,
  coinsFloat: 0,
  patience: 100,
  patienceMax: 100,
  level: 1,
  guestsServed: 0,
  guestsToNextLevel: 4,
  mouseX: W / 2,
  mouseY: H / 2,
  mouseDown: false,
  gameOver: false,
  isWiping: false,
  wipeSoundIntensity: 0,
  coinSfxTimer: 0,

  upgrades: {
    spongeLevel: 1,
    wipeSpeed: 1,
    coinMultiplier: 1,
    patienceMax: 100,
    guestInterval: 5.8
  },

  guests: [],
  particles: [],
  puddles: [],
  guestTimer: 2.2,
  time: 0,
  hintTimer: 9
};

// ============ УТИЛИТЫ ============
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function getSpongeRadius() {
  return 28 + (state.upgrades.spongeLevel - 1) * 12;
}

function isOverHUD(x, y) {
  return y <= HUD_H;
}

function isInBedZone(x, y) {
  const z = LAYOUT.bedZone;
  return !isOverHUD(x, y) && x >= z.x1 && x <= z.x2 && y >= z.y1 && y <= z.y2;
}

function drawPlaceholder(ctx, x, y, r, color, text = '') {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 3;
  ctx.stroke();
  if (text) {
    ctx.fillStyle = '#111';
    ctx.font = 'bold 11px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(text, x, y + 4);
    ctx.textAlign = 'left';
  }
}

function drawHead(ctx, key, x, y, size, angle = 0, flip = false, placeholderColor = '#ffcc99') {
  const img = Textures.get(key);
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  if (flip) ctx.scale(-1, 1);

  if (img) {
    const ratio = img.width / img.height;
    const h = size;
    const w = size * ratio;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    drawPlaceholder(ctx, 0, 0, size / 2, placeholderColor, key.split('_')[0]);
  }
  ctx.restore();
}

// ============ ГОСТИ ============
function spawnGuest() {
  const variant = Math.random() < 0.5 ? 'chelovek_head1' : 'chelovek_head2';
  const colorIdx = Math.floor(Math.random() * STICK_COLORS.guests.length);
  state.guests.push({
    x: LAYOUT.doorRightX,
    y: LAYOUT.doorRightY + 110,
    targetX: LAYOUT.guestStopX,
    targetY: LAYOUT.guestStopY,
    state: 'entering',
    variant,
    colors: STICK_COLORS.guests[colorIdx],
    speed: 140,
    walkPhase: 0,
    pourTimer: 2.5,
    pourDuration: 2.5,
    pourSpawnTimer: 0,
    stepTimer: 0,
    bottleAngle: 0
  });
}

function addPuddle(x, y, amount, radius) {
  state.puddles.push({
    x, y,
    amount,
    maxAmount: amount,
    r: radius,
    wobble: Math.random() * Math.PI * 2
  });
}

function getTotalMess() {
  let sum = 0;
  for (const p of state.puddles) sum += p.amount;
  return sum;
}

// ============ ОБНОВЛЕНИЕ ============
function update(dt) {
  state.time += dt;
  if (state.hintTimer > 0) state.hintTimer -= dt;
  if (state.gameOver) return;

  state.guestTimer -= dt;
  if (state.guestTimer <= 0 && state.guests.length < 3) {
    spawnGuest();
    state.guestTimer = state.upgrades.guestInterval;
  }

  let anyPouring = false;

  for (let i = state.guests.length - 1; i >= 0; i--) {
    const g = state.guests[i];

    if (g.state === 'entering') {
      const dx = g.targetX - g.x;
      const dy = g.targetY - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 5) {
        g.state = 'pouring';
        g.pourDuration = Math.max(1.4, 2.5 - (state.level - 1) * 0.15);
        g.pourTimer = g.pourDuration;
      } else {
        g.x += (dx / dist) * g.speed * dt;
        g.y += (dy / dist) * g.speed * dt;
        g.walkPhase += dt * 11;
        g.stepTimer -= dt;
        if (g.stepTimer <= 0) {
          AudioManager.playStep();
          g.stepTimer = 0.35;
        }
      }
    } else if (g.state === 'pouring') {
      anyPouring = true;
      g.pourTimer -= dt;
      g.bottleAngle = clamp(1 - g.pourTimer / g.pourDuration, 0, 1) * 0.6;
      g.pourSpawnTimer -= dt;

      if (Math.random() < 0.9) spawnMilkStreamParticle(g);
      if (Math.random() < 0.55) spawnSplashParticle();

      if (g.pourSpawnTimer <= 0) {
        g.pourSpawnTimer = 0.32;
        const px = LAYOUT.jenaHeadX - 25 + (Math.random() - 0.5) * 110;
        const py = LAYOUT.jenaHeadY + 12 + (Math.random() - 0.5) * 36;
        addPuddle(px, py, 14 + state.level * 1.5, 22 + Math.random() * 16);
      }

      if (g.pourTimer <= 0) {
        state.guestsServed++;
        if (state.guestsServed >= state.guestsToNextLevel) {
          state.level++;
          state.guestsToNextLevel += 4;
          state.upgrades.guestInterval = Math.max(2.0, state.upgrades.guestInterval - 0.45);
          AudioManager.playChime();
        }
        g.state = 'exiting_floor';
        g.targetX = LAYOUT.bedX - 60;
        g.targetY = 535;
      }
    } else if (g.state === 'exiting_floor') {
      const dx = g.targetX - g.x;
      const dy = g.targetY - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 8) {
        g.state = 'exiting_door';
        g.targetX = LAYOUT.doorLeftX + 18;
        g.targetY = LAYOUT.doorLeftY + 120;
      } else {
        g.x += (dx / dist) * g.speed * dt;
        g.y += (dy / dist) * g.speed * dt;
        g.walkPhase += dt * 11;
        g.stepTimer -= dt;
        if (g.stepTimer <= 0) {
          AudioManager.playStep();
          g.stepTimer = 0.35;
        }
      }
    } else if (g.state === 'exiting_door') {
      const dx = g.targetX - g.x;
      const dy = g.targetY - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 10) {
        state.guests.splice(i, 1);
      } else {
        g.x += (dx / dist) * g.speed * dt;
        g.y += (dy / dist) * g.speed * dt;
        g.walkPhase += dt * 11;
        g.stepTimer -= dt;
        if (g.stepTimer <= 0) {
          AudioManager.playStep();
          g.stepTimer = 0.35;
        }
      }
    }
  }

  AudioManager.setPouring(anyPouring);

  const inBed = isInBedZone(state.mouseX, state.mouseY);
  let wipingNow = false;

  if (state.mouseDown && inBed) {
    const spongeR = getSpongeRadius();
    const wipePower = (26 + state.upgrades.wipeSpeed * 14) * dt;

    for (let i = state.puddles.length - 1; i >= 0; i--) {
      const p = state.puddles[i];
      const dist = Math.hypot(state.mouseX - p.x, state.mouseY - p.y);
      const reach = spongeR + p.r * 0.75;

      if (dist < reach) {
        wipingNow = true;
        const before = p.amount;
        p.amount -= wipePower;

        const wiped = before - Math.max(0, p.amount);
        state.coinsFloat += wiped * 0.42 * state.upgrades.coinMultiplier;

        if (state.coinsFloat >= 1) {
          const add = Math.floor(state.coinsFloat);
          state.coins += add;
          state.coinsFloat -= add;
          if (state.coinSfxTimer <= 0) {
            AudioManager.playCoin();
            state.coinSfxTimer = 0.22;
          }
        }

        if (Math.random() < 0.65) {
          spawnFoamParticle(p.x + (Math.random() - 0.5) * p.r, p.y + (Math.random() - 0.5) * 16);
        }

        if (p.amount <= 0) {
          state.puddles.splice(i, 1);
        }
      }
    }
  }

  if (state.coinSfxTimer > 0) state.coinSfxTimer -= dt;
  state.isWiping = wipingNow;
  AudioManager.setWiping(wipingNow, state.upgrades.wipeSpeed);

  const totalMess = getTotalMess();
  const messFactor = clamp(totalMess / 80, 0, 2.2);
  if (messFactor > 0.05) {
    state.patience -= dt * (1.0 + messFactor * 3.4);
  } else {
    state.patience += dt * 1.5;
  }
  state.patience = clamp(state.patience, 0, state.patienceMax);

  if (state.patience <= 0) {
    state.gameOver = true;
    AudioManager.setPouring(false);
    AudioManager.setWiping(false);
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  const canvas = document.getElementById('game');
  if (inBed && !state.gameOver) {
    canvas.style.cursor = 'none';
  } else if (isOverHUD(state.mouseX, state.mouseY)) {
    canvas.style.cursor = 'default';
  } else {
    canvas.style.cursor = 'crosshair';
  }
}

function spawnMilkStreamParticle(g) {
  const sx = g.x - 24;
  const sy = g.y - 26 - g.bottleAngle * 14;
  const tx = LAYOUT.jenaHeadX + 6;
  const ty = LAYOUT.jenaHeadY - 4;

  const t = Math.random() * 0.55;
  const cx = (sx + tx) / 2;
  const cy = Math.min(sy, ty) - 38;

  const x = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cx + t * t * tx;
  const y = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cy + t * t * ty;

  state.particles.push({
    x, y,
    vx: -40 - Math.random() * 30,
    vy: -10 + Math.random() * 25,
    gravity: 180,
    life: 0.4,
    maxLife: 0.4,
    r: 2.5 + Math.random() * 2.5,
    type: 'stream',
    color: '255,255,255'
  });
}

function spawnSplashParticle() {
  const cx = LAYOUT.jenaHeadX + (Math.random() - 0.5) * 60;
  const cy = LAYOUT.jenaHeadY + (Math.random() - 0.5) * 30;
  state.particles.push({
    x: cx,
    y: cy,
    vx: (Math.random() - 0.5) * 150,
    vy: -55 - Math.random() * 100,
    gravity: 280,
    life: 0.6,
    maxLife: 0.6,
    r: 2.2 + Math.random() * 3.5,
    type: 'splash',
    color: '255,255,255'
  });
}

function spawnFoamParticle(x, y) {
  state.particles.push({
    x,
    y,
    vx: (Math.random() - 0.5) * 55,
    vy: -20 - Math.random() * 45,
    gravity: -20,
    life: 0.55,
    maxLife: 0.55,
    r: 3 + Math.random() * 4,
    type: 'foam',
    color: '220,245,255'
  });
}

// ============ ОТРИСОВКА ============
function draw() {
  const ctx = document.getElementById('game').getContext('2d');
  ctx.clearRect(0, 0, W, H);

  drawRoom(ctx);
  drawDoors(ctx);
  drawBedAndJena(ctx);
  drawChair(ctx);
  drawSpittle11(ctx);

  for (const g of state.guests) drawGuest(ctx, g);

  drawPuddles(ctx);
  drawParticles(ctx);
  drawHUD(ctx);

  if (isInBedZone(state.mouseX, state.mouseY) && !state.gameOver) {
    drawSpongeCursor(ctx);
  }

  drawGameOver(ctx);
}

function drawRoom(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  grad.addColorStop(0, COLORS.wallTop);
  grad.addColorStop(1, COLORS.wallBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, FLOOR_Y);

  ctx.strokeStyle = 'rgba(255,255,255,0.025)';
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, HUD_H);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
  }

  ctx.fillStyle = '#181a22';
  ctx.fillRect(0, FLOOR_Y - 14, W, 14);

  const floorGrad = ctx.createLinearGradient(0, FLOOR_Y, 0, H);
  floorGrad.addColorStop(0, '#332a3d');
  floorGrad.addColorStop(1, '#1f1a26');
  ctx.fillStyle = floorGrad;
  ctx.fillRect(0, FLOOR_Y, W, H - FLOOR_Y);

  ctx.fillStyle = 'rgba(90, 45, 65, 0.55)';
  ctx.beginPath();
  ctx.ellipse(520, 548, 320, 42, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3a2d22';
  ctx.fillRect(420, 165, 105, 76);
  ctx.fillStyle = '#6c8ebf';
  ctx.fillRect(428, 173, 89, 60);
  ctx.fillStyle = '#d9b36c';
  ctx.beginPath();
  ctx.arc(460, 200, 13, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ddd';
  ctx.beginPath();
  ctx.arc(568, 195, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#333';
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawDoors(ctx) {
  drawDoor(ctx, LAYOUT.doorRightX, LAYOUT.doorRightY, 'ВХОД');
  drawDoor(ctx, LAYOUT.doorLeftX, LAYOUT.doorLeftY, 'ВЫХОД');
}

function drawDoor(ctx, x, y, label) {
  ctx.fillStyle = COLORS.doorDark;
  ctx.fillRect(x - 4, y - 4, LAYOUT.doorW + 8, LAYOUT.doorH + 8);
  ctx.fillStyle = COLORS.door;
  ctx.fillRect(x, y, LAYOUT.doorW, LAYOUT.doorH);
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 8, y + 10, LAYOUT.doorW - 16, 68);
  ctx.strokeRect(x + 8, y + 88, LAYOUT.doorW - 16, 74);
  ctx.fillStyle = '#e0c070';
  ctx.beginPath();
  ctx.arc(x + LAYOUT.doorW - 12, y + LAYOUT.doorH / 2, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px Segoe UI, Arial';
  ctx.textAlign = 'center';
  ctx.fillText(label, x + LAYOUT.doorW / 2, y - 12);
  ctx.textAlign = 'left';
}

function drawBedAndJena(ctx) {
  const bx = LAYOUT.bedX - LAYOUT.bedW / 2;
  const by = LAYOUT.bedY;

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(LAYOUT.bedX, by + LAYOUT.bedH + 6, LAYOUT.bedW / 2 + 10, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = COLORS.bedFrame;
  ctx.fillRect(bx + LAYOUT.bedW - 20, by - 58, 20, 76);

  ctx.fillStyle = COLORS.bedFrame;
  ctx.fillRect(bx - 8, by - 8, LAYOUT.bedW + 16, LAYOUT.bedH + 20);

  ctx.fillStyle = COLORS.mattress;
  ctx.fillRect(bx, by, LAYOUT.bedW, LAYOUT.bedH);

  ctx.fillStyle = COLORS.pillow;
  ctx.beginPath();
  ctx.roundRect(bx + LAYOUT.bedW - 104, by + 6, 92, 50, 12);
  ctx.fill();

  const bodyY = by + 48;
  const jenaCol = STICK_COLORS.jena;
  const jenaOut = STICK_COLORS.jenaOutline;

  drawOutlinedLine(ctx, LAYOUT.jenaHeadX - 18, bodyY, bx + 38, bodyY, 11, jenaCol, jenaOut);
  drawOutlinedLine(ctx, LAYOUT.jenaHeadX - 55, bodyY, LAYOUT.jenaHeadX - 55, by + 22, 8, jenaCol, jenaOut);
  drawOutlinedLine(ctx, bx + 38, bodyY, bx + 18, bodyY - 14, 8, jenaCol, jenaOut);
  drawOutlinedLine(ctx, bx + 38, bodyY, bx + 18, bodyY + 14, 8, jenaCol, jenaOut);

  const covH = LAYOUT.bedH - 42;
  ctx.fillStyle = COLORS.blanket;
  ctx.beginPath();
  ctx.roundRect(bx + 6, by + 42, LAYOUT.bedW - 126, covH, 8);
  ctx.fill();
  ctx.fillStyle = COLORS.blanketFold;
  ctx.fillRect(bx + 6, by + 54, LAYOUT.bedW - 126, 10);

  drawHead(ctx, 'jena', LAYOUT.jenaHeadX, LAYOUT.jenaHeadY, LAYOUT.jenaHeadSize, -0.14, false, '#ffb3a7');
}

function drawOutlinedLine(ctx, x1, y1, x2, y2, width, color, outlineColor) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = width + 5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawOutlinedPoly(ctx, points, width, color, outlineColor) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = outlineColor;
  ctx.lineWidth = width + 5;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();

  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.stroke();
}

function drawChair(ctx) {
  const cx = LAYOUT.chairX;
  const cy = LAYOUT.chairY;

  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 66, 58, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#3d2314';
  ctx.fillRect(cx - 42, cy + 20, 10, 44);
  ctx.fillRect(cx + 32, cy + 20, 10, 44);

  ctx.fillStyle = COLORS.chairBack;
  ctx.beginPath();
  ctx.roundRect(cx - 52, cy - 78, 104, 90, 16);
  ctx.fill();

  ctx.fillStyle = COLORS.chairSeat;
  ctx.beginPath();
  ctx.roundRect(cx - 56, cy - 10, 112, 42, 10);
  ctx.fill();

  ctx.fillStyle = COLORS.chairHi;
  ctx.beginPath();
  ctx.roundRect(cx - 42, cy - 70, 84, 18, 8);
  ctx.fill();

  ctx.fillStyle = COLORS.chairBack;
  ctx.beginPath();
  ctx.roundRect(cx - 66, cy - 20, 16, 34, 6);
  ctx.roundRect(cx + 50, cy - 20, 16, 34, 6);
  ctx.fill();
}

function drawSpittle11(ctx) {
  const bx = LAYOUT.chairX;
  const hipY = LAYOUT.spittleHipY;
  const torsoTop = LAYOUT.spittleTorsoTop;
  const headY = LAYOUT.spittleHeadY;
  const bodyCol = STICK_COLORS.spittle;
  const outCol = STICK_COLORS.spittleOutline;

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(bx, hipY + 72, 42, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  drawOutlinedLine(ctx, bx, torsoTop, bx, hipY, 8, bodyCol, outCol);

  drawOutlinedPoly(ctx, [[bx, torsoTop + 22], [bx - 42, torsoTop + 52], [bx - 52, hipY - 16]], 7, bodyCol, outCol);
  drawOutlinedPoly(ctx, [[bx, torsoTop + 22], [bx + 42, torsoTop + 52], [bx + 52, hipY - 16]], 7, bodyCol, outCol);

  drawOutlinedPoly(ctx, [[bx, hipY], [bx - 28, hipY + 30], [bx - 28, hipY + 72]], 7, bodyCol, outCol);
  drawOutlinedPoly(ctx, [[bx, hipY], [bx + 28, hipY + 30], [bx + 28, hipY + 72]], 7, bodyCol, outCol);

  drawOutlinedLine(ctx, bx, torsoTop, bx, headY + 30, 6, bodyCol, outCol);

  const nickY = headY - LAYOUT.spittleHeadSize / 2 - 14;
  ctx.save();
  ctx.font = 'bold 18px Segoe UI, Arial';
  ctx.textAlign = 'center';
  const text = 'spittle11';
  const tw = ctx.measureText(text).width;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.beginPath();
  ctx.roundRect(bx - tw / 2 - 10, nickY - 18, tw + 20, 26, 8);
  ctx.fill();
  ctx.strokeStyle = '#4dd0e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#80deea';
  ctx.fillText(text, bx, nickY);
  ctx.restore();

  const dx = state.mouseX - bx;
  const dy = state.mouseY - headY;
  const lookRight = dx >= 0;

  const flip = SPITTLE_NATIVE_LEFT ? lookRight : !lookRight;
  const localAngle = clamp(Math.atan2(dy, Math.abs(dx)), -0.5, 0.5);

  drawHead(ctx, 'spittle11_head', bx, headY, LAYOUT.spittleHeadSize, localAngle, flip, '#ffd6b0');
}

function drawGuest(ctx, g) {
  const bodyCol = g.colors.body;
  const outCol = g.colors.outline;
  const walking = g.state !== 'pouring';
  const isPouring = g.state === 'pouring';

  const hipY = g.y;
  const torsoTop = g.y - 68;
  const headY = torsoTop - 34;
  const legSwing = walking ? Math.sin(g.walkPhase) * 16 : 0;
  const armSwing = walking ? Math.sin(g.walkPhase + Math.PI) * 14 : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(g.x, g.y + 54, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  drawOutlinedLine(ctx, g.x, torsoTop, g.x, hipY, 7, bodyCol, outCol);

  drawOutlinedPoly(
    ctx,
    [[g.x, hipY], [g.x - 10 + legSwing, hipY + 26], [g.x - 14 + legSwing * 1.2, hipY + 52]],
    6, bodyCol, outCol
  );
  drawOutlinedPoly(
    ctx,
    [[g.x, hipY], [g.x + 10 - legSwing, hipY + 26], [g.x + 14 - legSwing * 1.2, hipY + 52]],
    6, bodyCol, outCol
  );

  if (isPouring) {
    drawOutlinedLine(ctx, g.x, torsoTop + 16, g.x - 24, torsoTop + 28, 6, bodyCol, outCol);
    drawOutlinedLine(ctx, g.x, torsoTop + 16, g.x + 18, torsoTop + 46, 6, bodyCol, outCol);
  } else {
    drawOutlinedLine(ctx, g.x, torsoTop + 16, g.x - 18 - armSwing, torsoTop + 42, 6, bodyCol, outCol);
    drawOutlinedLine(ctx, g.x, torsoTop + 16, g.x + 18 + armSwing, torsoTop + 42, 6, bodyCol, outCol);
  }

  drawOutlinedLine(ctx, g.x, torsoTop, g.x, headY + 22, 5, bodyCol, outCol);

  drawHead(ctx, g.variant, g.x, headY, 70, 0, true, '#bcd6ff');

  if (isPouring) {
    const bottleX = g.x - 28;
    const bottleY = g.y - 40 - g.bottleAngle * 6;

    ctx.save();
    ctx.translate(bottleX, bottleY);
    ctx.rotate(-0.4 - g.bottleAngle);

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#4a90e2';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-9, -14, 18, 28, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4a90e2';
    ctx.fillRect(-6, -4, 12, 10);
    ctx.restore();

    const sx = bottleX - 6;
    const sy = bottleY - 8;
    const tx = LAYOUT.jenaHeadX + 4;
    const ty = LAYOUT.jenaHeadY - 2;
    const cx = (sx + tx) / 2;
    const cy = Math.min(sy, ty) - 40 + Math.sin(state.time * 18) * 3;

    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cx, cy, tx, ty);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(200,235,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 2);
    ctx
