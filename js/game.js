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

  bedZone: { x1: 430, y1: 340, x2: 780, y2: 560 },
  spittleZone: { x1: 150, y1: 200, x2: 360, y2: 420 }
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
  coinSfxTimer: 0,

  // Жёны: каждая со своими лужами и позицией
  wives: [
    { id: 0, x: 700, y: 460, puddles: [] }
  ],

  upgrades: {
    spongeLevel: 1,
    wipeSpeed: 1,
    coinMultiplier: 1,
    patienceMax: 100,
    guestInterval: 5.8
  },

  guests: [],
  particles: [],
  faceSplash: 0, // 0..1 забрызганность лица Spittle11
  guestTimer: 2.2,
  time: 0,
  hintTimer: 12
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

function isInSpittleZone(x, y) {
  const z = LAYOUT.spittleZone;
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

  // Тип объёма молока
  const volumeRoll = Math.random();
  let volume = 1; // 1 = обычный
  if (volumeRoll < 0.25) volume = 0.6;      // малый
  else if (volumeRoll > 0.75) volume = 1.6; // большой

  const targetWifeIdx = Math.floor(Math.random() * state.wives.length);
  const wife = state.wives[targetWifeIdx];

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
    volume,
    targetWifeIdx,
    willFaceSplash: Math.random() < 0.15 + (state.level - 1) * 0.03,
    pourTimer: 2.5 / volume,
    pourDuration: 2.5 / volume,
    pourSpawnTimer: 0,
    stepTimer: 0,
    bottleAngle: 0
  });
}

function getTotalMess() {
  let sum = 0;
  for (const w of state.wives) {
    for (const p of w.puddles) sum += p.amount;
  }
  return sum;
}

// ============ ОБНОВЛЕНИЕ ============
function update(dt) {
  state.time += dt;
  if (state.hintTimer > 0) state.hintTimer -= dt;
  if (state.gameOver) return;

  state.guestTimer -= dt;
  if (state.guestTimer <= 0 && state.guests.length < 3 + (state.wives.length - 1)) {
    spawnGuest();
    state.guestTimer = state.upgrades.guestInterval;
  }

  let anyPouring = false;

  for (let i = state.guests.length - 1; i >= 0; i--) {
    const g = state.guests[i];
    const wife = state.wives[g.targetWifeIdx] || state.wives[0];

    if (g.state === 'entering') {
      const dx = g.targetX - g.x;
      const dy = g.targetY - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 5) {
        g.state = 'pouring';
        g.pourDuration = Math.max(1.2, 2.5 / g.volume - (state.level - 1) * 0.15);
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

      if (Math.random() < 0.9) spawnMilkStreamParticle(g, wife);
      if (Math.random() < 0.55) spawnSplashParticle(wife);

      if (g.pourSpawnTimer <= 0) {
        g.pourSpawnTimer = 0.32 / g.volume;
        const px = wife.x - 25 + (Math.random() - 0.5) * 110;
        const py = wife.y + 12 + (Math.random() - 0.5) * 36;
        addPuddle(wife, px, py, (14 + state.level * 1.5) * g.volume, 22 + Math.random() * 16);
      }

      if (g.pourTimer <= 0) {
        state.guestsServed++;
        if (state.guestsServed >= state.guestsToNextLevel) {
          state.level++;
          state.guestsToNextLevel += 4;
          state.upgrades.guestInterval = Math.max(2.0, state.upgrades.guestInterval - 0.45);
          AudioManager.playChime();
        }

        // Случайный пролив в лицо Spittle11
        if (g.willFaceSplash && Math.random() < 0.5) {
          g.state = 'face_splash';
          g.targetX = LAYOUT.chairX + 60;
          g.targetY = LAYOUT.spittleHeadY + 70;
          g.faceTimer = 1.4;
          g.faceSpawnTimer = 0;
        } else {
          g.state = 'exiting_floor';
          g.targetX = LAYOUT.bedX - 60;
          g.targetY = 535;
        }
      }
    } else if (g.state === 'face_splash') {
      // Гость подбегает к Spittle11 и льёт ему в лицо
      const dx = g.targetX - g.x;
      const dy = g.targetY - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 8) {
        g.x += (dx / dist) * g.speed * dt;
        g.y += (dy / dist) * g.speed * dt;
        g.walkPhase += dt * 11;
      } else {
        g.faceTimer -= dt;
        g.faceSpawnTimer -= dt;
        if (g.faceSpawnTimer <= 0) {
          g.faceSpawnTimer = 0.12;
          state.faceSplash = clamp(state.faceSplash + 0.12, 0, 1);
          state.patience -= 3;
          for (let k = 0; k < 6; k++) {
            state.particles.push({
              x: LAYOUT.chairX + (Math.random() - 0.5) * 40,
              y: LAYOUT.spittleHeadY + (Math.random() - 0.5) * 40,
              vx: (Math.random() - 0.5) * 160,
              vy: -60 - Math.random() * 120,
              gravity: 300,
              life: 0.7,
              maxLife: 0.7,
              r: 3 + Math.random() * 4,
              type: 'splash',
              color: '255,255,255'
            });
          }
        }
        if (g.faceTimer <= 0) {
          g.state = 'exiting_floor';
          g.targetX = LAYOUT.bedX - 60;
          g.targetY = 535;
        }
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

  // Вытирание губкой: кровати/жён + лицо Spittle11
  const inBed = isInBedZone(state.mouseX, state.mouseY);
  const inSpittle = isInSpittleZone(state.mouseX, state.mouseY);
  let wipingNow = false;

  if (state.mouseDown && (inBed || inSpittle)) {
    const spongeR = getSpongeRadius();
    const wipePower = (26 + state.upgrades.wipeSpeed * 14) * dt;

    if (inBed) {
      for (const wife of state.wives) {
        for (let i = wife.puddles.length - 1; i >= 0; i--) {
          const p = wife.puddles[i];
          const dist = Math.hypot(state.mouseX - p.x, state.mouseY - p.y);
          const reach = spongeR + p.r * 0.75;
          if (dist < reach) {
            wipingNow = true;
            const before = p.amount;
            p.amount -= wipePower;
            const wiped = before - Math.max(0, p.amount);
            addCoins(wiped * 0.42);
            if (Math.random() < 0.65) spawnFoamParticle(p.x, p.y);
            if (p.amount <= 0) wife.puddles.splice(i, 1);
          }
        }
      }
    }

    if (inSpittle && state.faceSplash > 0) {
      wipingNow = true;
      const before = state.faceSplash;
      state.faceSplash = Math.max(0, state.faceSplash - dt * 0.8);
      addCoins((before - state.faceSplash) * 20);
      if (Math.random() < 0.5) {
        spawnFoamParticle(
          LAYOUT.chairX + (Math.random() - 0.5) * 50,
          LAYOUT.spittleHeadY + (Math.random() - 0.5) * 40
        );
      }
    }
  }

  function addCoins(amount) {
    state.coinsFloat += amount * state.upgrades.coinMultiplier;
    if (state.coinsFloat >= 1) {
      const add = Math.floor(state.coinsFloat);
      state.coins += add;
      state.coinsFloat -= add;
      if (state.coinSfxTimer <= 0) {
        AudioManager.playCoin();
        state.coinSfxTimer = 0.22;
      }
    }
  }

  if (state.coinSfxTimer > 0) state.coinSfxTimer -= dt;
  state.isWiping = wipingNow;
  AudioManager.setWiping(wipingNow, state.upgrades.wipeSpeed);

  // Терпение: падает от грязи на жёнах + от лица Spittle11
  const totalMess = getTotalMess();
  const messFactor = clamp(totalMess / (80 * state.wives.length), 0, 2.2);
  const faceFactor = state.faceSplash * 2.2;
  if (messFactor > 0.05 || faceFactor > 0.05) {
    state.patience -= dt * (0.8 + messFactor * 3.0 + faceFactor * 2.2);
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
  if ((inBed || inSpittle) && !state.gameOver) {
    canvas.style.cursor = 'none';
  } else if (isOverHUD(state.mouseX, state.mouseY)) {
    canvas.style.cursor = 'default';
  } else {
    canvas.style.cursor = 'crosshair';
  }
}

function addPuddle(wife, x, y, amount, radius) {
  wife.puddles.push({
    x, y,
    amount,
    maxAmount: amount,
    r: radius,
    wobble: Math.random() * Math.PI * 2
  });
}

function spawnMilkStreamParticle(g, wife) {
  const sx = g.x - 24;
  const sy = g.y - 26 - g.bottleAngle * 14;
  const tx = wife.x + 6;
  const ty = wife.y - 4;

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

function spawnSplashParticle(wife) {
  const cx = wife.x + (Math.random() - 0.5) * 60;
  const cy = wife.y + (Math.random() - 0.5) * 30;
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
  drawBedAndWives(ctx);
  drawChair(ctx);
  drawSpittle11(ctx);

  for (const g of state.guests) drawGuest(ctx, g);

  drawAllPuddles(ctx);
  drawParticles(ctx);
  drawHUD(ctx);

  if ((isInBedZone(state.mouseX, state.mouseY) || isInSpittleZone(state.mouseX, state.mouseY)) && !state.gameOver) {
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

function drawBedAndWives(ctx) {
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

  // Подушки под каждую жену
  const count = state.wives.length;
  const slotW = (LAYOUT.bedW - 30) / count;

  for (let i = 0; i < count; i++) {
    const wife = state.wives[i];
    const px = bx + 15 + slotW * i;
    ctx.fillStyle = COLORS.pillow;
    ctx.beginPath();
    ctx.roundRect(px, by + 6, slotW - 10, 46, 10);
    ctx.fill();
  }

  // Тела жён и одеяло
  const bodyY = by + 48;
  const jenaCol = STICK_COLORS.jena;
  const jenaOut = STICK_COLORS.jenaOutline;

  for (let i = 0; i < count; i++) {
    const wife = state.wives[i];
    drawOutlinedLine(ctx, wife.x - 18, bodyY, wife.x - 60, bodyY, 9, jenaCol, jenaOut);
    drawOutlinedLine(ctx, wife.x - 42, bodyY, wife.x - 42, by + 22, 7, jenaCol, jenaOut);
  }

  const covH = LAYOUT.bedH - 42;
  ctx.fillStyle = COLORS.blanket;
  ctx.beginPath();
  ctx.roundRect(bx + 6, by + 42, LAYOUT.bedW - 126, covH, 8);
  ctx.fill();
  ctx.fillStyle = COLORS.blanketFold;
  ctx.fillRect(bx + 6, by + 54, LAYOUT.bedW - 126, 10);

  // Головы жён
  for (let i = 0; i < count; i++) {
    const wife = state.wives[i];
    drawHead(ctx, 'jena', wife.x, wife.y, LAYOUT.jenaHeadSize * (count > 1 ? 0.78 : 1), -0.14, false, '#ffb3a7');
  }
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

  // Забрызганное лицо
  if (state.faceSplash > 0.02) {
    const r = LAYOUT.spittleHeadSize * 0.55;
    ctx.fillStyle = `rgba(255,255,255,${0.55 * state.faceSplash})`;
    ctx.beginPath();
    ctx.ellipse(bx - r * 0.1, headY - r * 0.05, r * 1.05, r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();

    // Капли
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + state.time * 0.5;
      const rr = r * (0.5 + 0.4 * state.faceSplash);
      ctx.fillStyle = `rgba(255,255,255,${0.8 * state.faceSplash})`;
      ctx.beginPath();
      ctx.arc(bx + Math.cos(a) * rr, headY + Math.sin(a) * rr * 0.8, 4 + (i % 2) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawGuest(ctx, g) {
  const bodyCol = g.colors.body;
  const outCol = g.colors.outline;
  const walking = g.state !== 'pouring' && g.state !== 'face_splash';
  const isPouring = g.state === 'pouring' || g.state === 'face_splash';

  const hipY = g.y;
  const torsoTop = g.y - 68;
  const headSize = 100;
  const headY = torsoTop - headSize * 0.45;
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

  drawOutlinedLine(ctx, g.x, torsoTop, g.x, headY + headSize * 0.25, 5, bodyCol, outCol);

  drawHead(ctx, g.variant, g.x, headY, headSize, 0, true, '#bcd6ff');

  // Индикатор объёма — маленькая бутылка-иконка рядом с головой
  if (g.volume > 1.2) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#4a90e2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(g.x + 45, headY - 45, 14, 22, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#4a90e2';
    ctx.fillRect(g.x + 48, headY - 38, 8, 8);
  }

  if (isPouring) {
    const wife = state.wives[g.targetWifeIdx] || state.wives[0];
    const toFace = g.state === 'face_splash';
    const tx = toFace ? LAYOUT.chairX + 10 : wife.x + 4;
    const ty = toFace ? LAYOUT.spittleHeadY : wife.y - 2;

    const bottleX = toFace ? g.x - 26 : g.x - 28;
    const bottleY = toFace ? g.y - 70 : g.y - 40 - g.bottleAngle * 6;

    ctx.save();
    ctx.translate(bottleX, bottleY);
    ctx.rotate(toFace ? -0.8 : -0.4 - g.bottleAngle);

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
    ctx.quadraticCurveTo(cx, cy - 2, tx, ty - 2);
    ctx.stroke();
  }
}

function drawAllPuddles(ctx) {
  for (const wife of state.wives) {
    for (const p of wife.puddles) {
      const ratio = clamp(p.amount / p.maxAmount, 0.15, 1);
      const wobble = Math.sin(state.time * 5 + p.wobble) * 1.5;
      const rx = p.r * (0.65 + ratio * 0.5) + wobble;
      const ry = p.r * 0.42 * (0.65 + ratio * 0.5);

      ctx.fillStyle = `rgba(255,255,255,${0.72 * ratio})`;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(200,235,255,${0.9 * ratio})`;
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = `rgba(255,255,255,${0.9 * ratio})`;
      ctx.beginPath();
      ctx.ellipse(p.x - rx * 0.25, p.y - ry * 0.2, rx * 0.25, ry * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawParticles(ctx) {
  for (const p of state.particles) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = `rgba(${p.color},${alpha * 0.95})`;
    ctx.beginPath();
    if (p.type === 'splash' || p.type === 'foam') {
      ctx.ellipse(p.x, p.y, p.r * 1.25, p.r * 0.85, 0, 0, Math.PI * 2);
    } else {
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

function drawSpongeCursor(ctx) {
  const r = getSpongeRadius();
  const img = Textures.get('gubka');

  ctx.save();
  ctx.strokeStyle = state.isWiping ? 'rgba(120, 255, 180, 0.75)' : 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = state.isWiping ? 2.5 : 1.5;
  ctx.setLineDash([6, 4]);
  ctx.beginPath();
  ctx.arc(state.mouseX, state.mouseY, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(state.mouseX, state.mouseY);
  ctx.rotate(-0.32);

  const size = r * 2.1;
  if (img) {
    const ratio = img.width / img.height;
    const h = size;
    const w = size * ratio;
    ctx.drawImage(img, -w / 2, -h / 2, w, h);
  } else {
    ctx.fillStyle = '#ffeb3b';
    ctx.strokeStyle = '#b7950b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size / 3, size, size * 0.66, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#29b6f6';
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size / 3, size, size * 0.25, 6);
    ctx.fill();
  }
  ctx.restore();
}

// ============ HUD И ПРОКАЧКА ============
const upgradeButtons = [];

function drawHUD(ctx) {
  ctx.fillStyle = 'rgba(12, 14, 20, 0.88)';
  ctx.fillRect(0, 0, W, HUD_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.moveTo(0, HUD_H);
  ctx.lineTo(W, HUD_H);
  ctx.stroke();

  ctx.fillStyle = '#ffd54f';
  ctx.font = 'bold 18px Segoe UI, Arial';
  ctx.fillText(`🪙 Монеты: ${state.coins}`, 16, 26);

  ctx.fillStyle = '#fff';
  ctx.fillText(`Терпение: ${Math.floor(state.patience)}/${state.patienceMax}`, 180, 26);
  const barX = 180, barY = 34, barW = 150, barH = 10;
  ctx.fillStyle = '#333';
  ctx.fillRect(barX, barY, barW, barH);
  const ratio = clamp(state.patience / state.patienceMax, 0, 1);
  ctx.fillStyle = ratio > 0.5 ? '#4caf50' : ratio > 0.25 ? '#ff9800' : '#f44336';
  ctx.fillRect(barX, barY, barW * ratio, barH);

  ctx.fillStyle = '#fff';
  ctx.fillText(`Уровень: ${state.level}`, 350, 26);
  ctx.fillText(`Гости: ${state.guestsServed}/${state.guestsToNextLevel}`, 470, 26);
  ctx.fillText(`Жёны: ${state.wives.length}/3`, 625, 26);

  const mess = getTotalMess();
  ctx.fillStyle = mess > 5 ? '#ffab91' : '#a5d6a7';
  ctx.font = 'bold 14px Segoe UI, Arial';
  ctx.fillText(
    mess > 5 ? `🧽 Пятна: ${Math.floor(mess)}` : '✨ Чисто!',
    755, 25
  );

  // Кнопки прокачки
  drawUpgradeButton(ctx, 12, 52, 'Губка', 25, 'sponge');
  drawUpgradeButton(ctx, 184, 52, 'Терпение +30', 35, 'patience');
  drawUpgradeButton(ctx, 356, 52, 'Гости чаще', 45, 'guestInterval');
  drawUpgradeButton(ctx, 528, 52, 'Цена x1.5', 50, 'coinMultiplier');
  drawUpgradeButton(ctx, 700, 52, 'Скорость мытья', 40, 'wipeSpeed');

  // Кнопка покупки жены
  const wifeCost = 120 * state.wives.length;
  const canBuyWife = state.wives.length < 3 && state.coins >= wifeCost;
  ctx.fillStyle = state.wives.length >= 3 ? '#1b5e20' : canBuyWife ? '#6a1b9a' : '#353540';
  ctx.fillRect(12, 80, 932, 10);
  ctx.fillStyle = '#fff';
  ctx.font = '11px Segoe UI, Arial';
  ctx.textAlign = 'center';
  const wifeText = state.wives.length >= 3
    ? 'Максимум жён (3)'
    : `Купить жену (${wifeCost} монет) — клик по этой полоске`;
  ctx.fillText(wifeText, 480, 89);
  ctx.textAlign = 'left';

  upgradeButtons = upgradeButtons.filter(b => b.key !== 'buyWife');
  upgradeButtons.push({ x: 12, y: 80, w: 932, h: 10, key: 'buyWife', cost: wifeCost });

  if (state.hintTimer > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.68)';
    ctx.beginPath();
    ctx.roundRect(150, 552, 660, 34, 8);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = '13px Segoe UI, Arial';
    ctx.textAlign = 'center';
    ctx.fillText('Губка: три пятна над кроватью или лицо Spittle11. Гости иногда льют в лицо! Покупай жён за монеты.', 480, 574);
    ctx.textAlign = 'left';
  }
}

function drawUpgradeButton(ctx, x, y, label, cost, key) {
  const w = 166, h = 24;
  const canBuy = state.coins >= cost;
  ctx.fillStyle = canBuy ? '#2e7d32' : '#353540';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = canBuy ? '#81c784' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);

  ctx.fillStyle = canBuy ? '#fff' : '#aaa';
  ctx.font = '12px Segoe UI, Arial';
  ctx.textAlign = 'center';
  ctx.fillText(`${label} (${cost})`, x + w / 2, y + 16);
  ctx.textAlign = 'left';

  const existing = upgradeButtons.find(b => b.key === key);
  if (existing) {
    existing.x = x; existing.y = y; existing.w = w; existing.h = h; existing.cost = cost;
  } else {
    upgradeButtons.push({ x, y, w, h, key, cost });
  }
}

function drawGameOver(ctx) {
  if (!state.gameOver) return;
  ctx.fillStyle = 'rgba(0,0,0,0.78)';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#ff5252';
  ctx.font = 'bold 58px Segoe UI, Arial';
  ctx.textAlign = 'center';
  ctx.fillText('ТЕРПЕНИЕ ЛОПНУЛО', W / 2, H / 2 - 30);

  ctx.fillStyle = '#fff';
  ctx.font = '24px Segoe UI, Arial';
  ctx.fillText(`Обслужено гостей: ${state.guestsServed}`, W / 2, H / 2 + 30);
  ctx.fillText(`Заработано монет: ${state.coins}`, W / 2, H / 2 + 66);
  ctx.fillText(`Жён куплено: ${state.wives.length}`, W / 2, H / 2 + 102);
  ctx.font = '18px Segoe UI, Arial';
  ctx.fillText('Нажми R, чтобы начать заново', W / 2, H / 2 + 148);
  ctx.textAlign = 'left';
}

// ============ ВВОД ============
function updateMousePos(e) {
  const rect = e.target.getBoundingClientRect();
  const scaleX = W / rect.width;
  const scaleY = H / rect.height;
  state.mouseX = (e.clientX - rect.left) * scaleX;
  state.mouseY = (e.clientY - rect.top) * scaleY;
}

function handleMouseMove(e) {
  updateMousePos(e);
}

function handleMouseDown(e) {
  if (e.button !== 0) return;
  updateMousePos(e);

  if (isOverHUD(state.mouseX, state.mouseY)) {
    for (const b of upgradeButtons) {
      if (state.mouseX >= b.x && state.mouseX <= b.x + b.w &&
          state.mouseY >= b.y && state.mouseY <= b.y + b.h) {
        if (b.key === 'buyWife') {
          buyWife();
        } else {
          buyUpgrade(b.key, b.cost);
        }
        return;
      }
    }
    return;
  }

  if (isInBedZone(state.mouseX, state.mouseY) || isInSpittleZone(state.mouseX, state.mouseY)) {
    state.mouseDown = true;
  }
}

function handleMouseUp(e) {
  if (e.button === 0) {
    state.mouseDown = false;
  }
}

function handleMouseLeave() {
  state.mouseDown = false;
}

function buyWife() {
  if (state.wives.length >= 3) return;
  const cost = 120 * state.wives.length;
  if (state.coins < cost) return;
  state.coins -= cost;

  const bx = LAYOUT.bedX - LAYOUT.bedW / 2;
  const slotW = (LAYOUT.bedW - 30) / (state.wives.length + 1);
  const idx = state.wives.length;
  const newX = bx + 15 + slotW * idx + slotW * 0.5;

  state.wives.push({
    id: idx,
    x: newX,
    y: LAYOUT.jenaHeadY,
    puddles: []
  });

  // Пересчитываем позиции всех жён под новую раскладку
  const count = state.wives.length;
  const newSlotW = (LAYOUT.bedW - 30) / count;
  for (let i = 0; i < count; i++) {
    state.wives[i].x = bx + 15 + newSlotW * i + newSlotW * 0.5;
  }

  AudioManager.playChime();
}

function buyUpgrade(key, cost) {
  if (state.coins < cost) return;
  state.coins -= cost;

  switch (key) {
    case 'sponge':
      state.upgrades.spongeLevel++;
      break;
    case 'patience':
      state.upgrades.patienceMax += 30;
      state.patienceMax = state.upgrades.patienceMax;
      state.patience = Math.min(state.patienceMax, state.patience + 30);
      break;
    case 'guestInterval':
      state.upgrades.guestInterval = Math.max(1.8, state.upgrades.guestInterval - 0.45);
      break;
    case 'coinMultiplier':
      state.upgrades.coinMultiplier += 0.5;
      break;
    case 'wipeSpeed':
      state.upgrades.wipeSpeed += 0.35;
      break;
  }
  AudioManager.playChime();
}

function handleKey(e) {
  if (e.key === 'f' || e.key === 'F' || e.key === 'а' || e.key === 'А') {
    SPITTLE_NATIVE_LEFT = !SPITTLE_NATIVE_LEFT;
    console.log('[Game] SPITTLE_NATIVE_LEFT =', SPITTLE_NATIVE_LEFT);
  }
  if (state.gameOver && (e.key === 'r' || e.key === 'R' || e.key === 'к' || e.key === 'К')) {
    restartGame();
  }
}

function restartGame() {
  state.coins = 0;
  state.coinsFloat = 0;
  state.patience = 100;
  state.patienceMax = 100;
  state.level = 1;
  state.guestsServed = 0;
  state.guestsToNextLevel = 4;
  state.gameOver = false;
  state.guests = [];
  state.particles = [];
  state.faceSplash = 0;
  state.guestTimer = 2.2;
  state.hintTimer = 12;
  state.mouseDown = false;
  state.isWiping = false;
  state.wives = [{ id: 0, x: 700, y: 460, puddles: [] }];
  state.upgrades = {
    spongeLevel: 1,
    wipeSpeed: 1,
    coinMultiplier: 1,
    patienceMax: 100,
    guestInterval: 5.8
  };
  AudioManager.setPouring(false);
  AudioManager.setWiping(false);
}

// ============ ЦИКЛ ============
let lastTime = 0;

function loop(timestamp) {
  if (!lastTime) lastTime = timestamp;
  const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
  lastTime = timestamp;

  update(dt);
  draw();
  requestAnimationFrame(loop);
}

function init() {
  const canvas = document.getElementById('game');
  canvas.addEventListener('mousemove', handleMouseMove);
  canvas.addEventListener('mousedown', handleMouseDown);
  window.addEventListener('mouseup', handleMouseUp);
  canvas.addEventListener('mouseleave', handleMouseLeave);
  window.addEventListener('keydown', handleKey);
  canvas.addEventListener('mousedown', () => AudioManager.init(), { once: true });

  Textures.loadAll().then(() => {
    console.log('[Game] Готово. Запуск...');
    requestAnimationFrame(loop);
  });
}

window.addEventListener('load', init);
