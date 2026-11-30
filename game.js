// NES Donkey Kong - Game Engine
// Faithful recreation of Level 1 (25m)

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// NES native resolution
const NES_W = 256;
const NES_H = 240;
canvas.width = NES_W;
canvas.height = NES_H;

// Scale canvas to fit window
function resizeCanvas() {
  const scaleX = window.innerWidth / NES_W;
  const scaleY = window.innerHeight / NES_H;
  const scale = Math.floor(Math.min(scaleX, scaleY));
  canvas.style.width = (NES_W * scale) + 'px';
  canvas.style.height = (NES_H * scale) + 'px';
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ─── Game Constants ───────────────────────────────────────
const GRAVITY = 0.25;
const JUMP_FORCE = -4.0;
const MOVE_SPEED = 1.2;
const CLIMB_SPEED = 1.0;
const BARREL_SPEED = 1.2;
const BARREL_FALL_SPEED = 2.0;
const FIRE_SPEED = 0.5;
const GIRDER_H = 8;
const TILE = 8;

// ─── Game State ───────────────────────────────────────────
let gameState = 'title'; // title, playing, dying, gameover, win
let score = 0;
let highScore = 0;
let lives = 3;
let level = 1;
let bonusTimer = 5000;
let bonusInterval = null;
let deathTimer = 0;
let winTimer = 0;

// ─── Input ────────────────────────────────────────────────
const keys = {};
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) {
    e.preventDefault();
  }
  if (e.code === 'Enter' || e.code === 'Space') {
    initAudio();
    if (gameState === 'title') { SFX.start(); startGame(); }
    else if (gameState === 'gameover') { gameState = 'title'; }
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });

// ─── Level Layout ─────────────────────────────────────────
// NES DK Level 1 (25m): 6 tilted girder platforms
// Each platform: { y, x1, x2, slope } (slope: pixels rise per pixel across)
// Platforms listed bottom to top
const platforms = [
  // Bottom platform (flat)
  { y: 224, x1: 0, x2: 256, slope: 0 },
  // Platform 2 - right side lower → barrel rolls RIGHT → falls off right edge
  { y: 192, x1: 16, x2: 240, slope: 0.035 },
  // Platform 3 - left side lower → barrel rolls LEFT → falls off left edge
  { y: 160, x1: 16, x2: 240, slope: -0.035 },
  // Platform 4 - right side lower → barrel rolls RIGHT
  { y: 128, x1: 16, x2: 240, slope: 0.035 },
  // Platform 5 - left side lower → barrel rolls LEFT
  { y: 96, x1: 16, x2: 240, slope: -0.035 },
  // Platform 6 - top platform (shorter, DK's platform)
  { y: 64, x1: 16, x2: 200, slope: -0.02 },
];

// Get Y position on a platform at a given X
function getPlatformY(plat, x) {
  const mid = (plat.x1 + plat.x2) / 2;
  return plat.y + (x - mid) * plat.slope;
}

// Ladders: { x, y1, y2, broken } (y1 = top, y2 = bottom)
const ladders = [
  // Between bottom and platform 2
  { x: 115, y1: 185, y2: 224, broken: false },
  { x: 200, y1: 185, y2: 224, broken: false },
  // Between platform 2 and 3
  { x: 48, y1: 153, y2: 192, broken: false },
  { x: 170, y1: 153, y2: 192, broken: true }, // broken ladder
  // Between platform 3 and 4
  { x: 200, y1: 121, y2: 160, broken: false },
  { x: 100, y1: 121, y2: 160, broken: true },
  // Between platform 4 and 5
  { x: 48, y1: 89, y2: 128, broken: false },
  { x: 155, y1: 89, y2: 128, broken: false },
  // Between platform 5 and 6
  { x: 100, y1: 57, y2: 96, broken: false },
];

// Hammer positions
const hammerPositions = [
  { x: 24, y: 155, platformIdx: 2 },
  { x: 24, y: 91, platformIdx: 4 },
];

// ─── Entities ─────────────────────────────────────────────
let mario = {};
let barrels = [];
let fires = [];
let hammers = [];
let dk = {};
let pauline = {};
let barrelSpawnTimer = 0;
let barrelSpawnInterval = 220; // ~3.7 seconds at 60fps, closer to NES pacing
let animFrame = 0;

function initEntities() {
  mario = {
    x: 48, y: 208,
    vx: 0, vy: 0,
    w: 12, h: 16,
    onGround: false,
    climbing: false,
    climbX: 0,
    jumping: false,
    facing: 1, // 1=right, -1=left
    animTimer: 0,
    animFrame: 0,
    hasHammer: false,
    hammerTimer: 0,
    hammerSwing: 0,
    dead: false,
    platformIdx: 0,
    invincible: 90, // brief spawn protection (~1.5s)
  };

  dk = {
    x: 32, y: 32,
    throwing: false,
    throwTimer: 0,
    animTimer: 0,
  };

  pauline = {
    x: 100, y: 32,
    helpTimer: 0,
  };

  barrels = [];
  fires = [
    { x: 16, y: 210, vx: 0, vy: 0, onPlatform: 0, animTimer: 0, roaming: false },
  ];
  hammers = hammerPositions.map(h => ({ ...h, taken: false }));
  barrelSpawnTimer = 200; // give more time before first barrel
  bonusTimer = 5000;
}

// ─── Collision Helpers ────────────────────────────────────
function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

function marioRect() {
  return { x: mario.x, y: mario.y - mario.h, w: mario.w, h: mario.h };
}

// Find which platform Mario is above
function findPlatformBelow(x, y) {
  let best = -1;
  let bestY = 999;
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (x >= p.x1 && x <= p.x2) {
      const py = getPlatformY(p, x);
      if (py >= y - 2 && py < bestY) {
        bestY = py;
        best = i;
      }
    }
  }
  return best;
}

function isOnLadder(x, y) {
  for (const l of ladders) {
    if (Math.abs(x + 6 - l.x - 4) < 6 && y >= l.y1 && y <= l.y2 + 4) {
      return l;
    }
  }
  return null;
}

function isNearLadderTop(x, y) {
  for (const l of ladders) {
    if (Math.abs(x + 6 - l.x - 4) < 6 && Math.abs(y - mario.h - l.y1) < 6) {
      return l;
    }
  }
  return null;
}

function isNearLadderBottom(x, y) {
  for (const l of ladders) {
    if (l.broken) continue;
    if (Math.abs(x + 6 - l.x - 4) < 6 && Math.abs(y - l.y2) < 8) {
      return l;
    }
  }
  return null;
}

// ─── Mario Update ─────────────────────────────────────────
function updateMario() {
  if (mario.dead) return;

  // Invincibility countdown after respawn
  if (mario.invincible > 0) mario.invincible--;

  const left = keys['ArrowLeft'];
  const right = keys['ArrowRight'];
  const up = keys['ArrowUp'];
  const down = keys['ArrowDown'];
  const jump = keys['Space'];

  // Hammer timer
  if (mario.hasHammer) {
    mario.hammerTimer--;
    mario.hammerSwing = (mario.hammerSwing + 1) % 16;
    if (mario.hammerTimer <= 0) {
      mario.hasHammer = false;
    }
  }

  if (mario.climbing) {
    mario.vx = 0;
    mario.vy = 0;

    if (up) {
      mario.y -= CLIMB_SPEED;
      mario.animTimer++;
    }
    if (down) {
      mario.y += CLIMB_SPEED;
      mario.animTimer++;
    }

    // Check if reached top of ladder
    const ladder = isOnLadder(mario.x, mario.y);
    if (!ladder || mario.y - mario.h <= ladder.y1 - 8) {
      mario.climbing = false;
      mario.onGround = true;
      mario.y = ladder ? ladder.y1 : mario.y;
    }
    // Check if reached bottom
    if (ladder && mario.y >= ladder.y2) {
      mario.climbing = false;
      mario.onGround = true;
      mario.y = ladder.y2;
    }
    return;
  }

  // Horizontal movement
  if (left) {
    mario.vx = -MOVE_SPEED;
    mario.facing = -1;
    mario.animTimer++;
  } else if (right) {
    mario.vx = MOVE_SPEED;
    mario.facing = 1;
    mario.animTimer++;
  } else {
    mario.vx = 0;
    mario.animTimer = 0;
    mario.animFrame = 0;
  }

  // Jump
  if (jump && mario.onGround && !mario.jumping) {
    mario.vy = JUMP_FORCE;
    mario.onGround = false;
    mario.jumping = true;
    SFX.jump();
  }

  // Try to climb - up near a ladder base
  if (up && mario.onGround) {
    const ladder = isNearLadderBottom(mario.x, mario.y) || isOnLadder(mario.x, mario.y);
    if (ladder && !ladder.broken) {
      mario.climbing = true;
      mario.x = ladder.x - 2;
      mario.climbX = ladder.x;
      return;
    }
  }

  // Try to climb down
  if (down && mario.onGround) {
    // Look for ladder top below
    for (const l of ladders) {
      if (l.broken) continue;
      if (Math.abs(mario.x + 6 - l.x - 4) < 8 && Math.abs(mario.y - l.y1) < 10) {
        mario.climbing = true;
        mario.x = l.x - 2;
        mario.y = l.y1 + 4;
        return;
      }
    }
  }

  // Gravity
  if (!mario.onGround) {
    mario.vy += GRAVITY;
  }

  // Apply velocity
  mario.x += mario.vx;
  mario.y += mario.vy;

  // Platform collision
  mario.onGround = false;
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (mario.x + mario.w > p.x1 && mario.x < p.x2) {
      const py = getPlatformY(p, mario.x + mario.w / 2);
      if (mario.y >= py - 2 && mario.y <= py + 4 && mario.vy >= 0) {
        mario.y = py;
        mario.vy = 0;
        mario.onGround = true;
        mario.jumping = false;
        mario.platformIdx = i;
      }
    }
  }

  // Screen bounds
  if (mario.x < 0) mario.x = 0;
  if (mario.x + mario.w > NES_W) mario.x = NES_W - mario.w;

  // Fall off screen
  if (mario.y > NES_H + 20) {
    killMario();
  }

  // Anim frame
  if (mario.vx !== 0 && mario.onGround) {
    if (mario.animTimer % 8 === 0) {
      mario.animFrame = (mario.animFrame + 1) % 3;
    }
  }

  // Check hammer pickup
  for (const h of hammers) {
    if (!h.taken && Math.abs(mario.x - h.x) < 12 && Math.abs(mario.y - mario.h - h.y) < 12) {
      h.taken = true;
      mario.hasHammer = true;
      mario.hammerTimer = 600;
      SFX.hammer();
    }
  }

  // Check win condition - reach Pauline's platform
  if (mario.platformIdx === 5 && mario.x > 70 && mario.x < 140 && mario.y < 68) {
    gameState = 'win';
    winTimer = 180;
    score += bonusTimer;
    SFX.win();
  }
}

function killMario() {
  mario.dead = true;
  gameState = 'dying';
  deathTimer = 120;
  SFX.death();
}

// ─── Barrel Update ────────────────────────────────────────
function updateBarrels() {
  // DK throws barrels
  barrelSpawnTimer--;
  if (barrelSpawnTimer <= 0) {
    barrelSpawnTimer = barrelSpawnInterval + Math.random() * 60;
    dk.throwing = true;
    dk.throwTimer = 30;
    SFX.barrelThrow();

    barrels.push({
      x: dk.x + 20,
      y: dk.y + 20,
      vx: BARREL_SPEED,
      vy: 0,
      w: 12, h: 10,
      onPlatform: 5,
      falling: false,
      rotation: 0,
      active: true,
      thrown: true, // keep initial right direction on DK's platform
    });
  }

  // DK animation
  if (dk.throwing) {
    dk.throwTimer--;
    if (dk.throwTimer <= 0) dk.throwing = false;
  }

  for (let i = barrels.length - 1; i >= 0; i--) {
    const b = barrels[i];
    if (!b.active) continue;

    if (b.falling) {
      b.vy += GRAVITY * 0.5;
      b.y += b.vy;
      b.x += b.vx * 0.1;

      // Check landing on platform
      for (let pi = 0; pi < platforms.length; pi++) {
        const p = platforms[pi];
        if (b.x + b.w > p.x1 && b.x < p.x2) {
          const py = getPlatformY(p, b.x + b.w / 2);
          if (b.y + b.h >= py && b.y + b.h <= py + 8 && b.vy > 0) {
            b.y = py - b.h;
            b.vy = 0;
            b.falling = false;
            b.onPlatform = pi;
            // Direction: always roll downhill (follow the slope)
            if (b.thrown) {
              // DK's barrel keeps going right until it falls
              b.vx = BARREL_SPEED;
            } else if (pi === 0) {
              // Bottom platform: always roll left toward oil drum
              b.vx = -BARREL_SPEED;
            } else if (p.slope > 0) {
              b.vx = BARREL_SPEED;      // right side lower → go right
            } else if (p.slope < 0) {
              b.vx = -BARREL_SPEED;     // left side lower → go left
            } else {
              b.vx = (b.x < NES_W / 2) ? BARREL_SPEED : -BARREL_SPEED;
            }
          }
        }
      }
    } else {
      // Rolling on platform
      const p = platforms[b.onPlatform];
      if (p) {
        b.x += b.vx;
        b.y = getPlatformY(p, b.x + b.w / 2) - b.h;

        // Random chance to go down a ladder
        for (const l of ladders) {
          if (!l.broken && Math.abs(b.x + 6 - l.x) < 4 && Math.random() < 0.02) {
            b.falling = true;
            b.vy = BARREL_FALL_SPEED;
            b.vx = 0;
            break;
          }
        }

        // Fall off platform edge
        if (b.x + b.w < p.x1 - 4 || b.x > p.x2 + 4) {
          if (b.onPlatform === 0) {
            // Bottom platform: barrel rolls into oil drum or off edge
            if (b.x < 24) {
              // Reached oil drum - chance to spawn fire
              if (Math.random() < 0.4) {
                fires.push({
                  x: 16, y: 210,
                  vx: FIRE_SPEED,
                  vy: 0,
                  onPlatform: 0,
                  animTimer: 0,
                  roaming: true,
                });
              }
            }
            b.active = false;
          } else {
            b.falling = true;
            b.vy = 0;
            b.thrown = false; // no longer DK's initial throw
          }
        }
      }
    }

    b.rotation += 0.2;

    // Barrel-Mario collision
    if (!mario.dead && mario.invincible <= 0) {
      const mr = marioRect();
      const br = { x: b.x + 2, y: b.y + 2, w: b.w - 4, h: b.h - 4 };
      if (rectsOverlap(mr, br)) {
        if (mario.hasHammer) {
          b.active = false;
          score += 300;
          SFX.hammerSmash();
        } else {
          killMario();
        }
      }

      // Jump over barrel bonus
      if (!mario.onGround && mario.vy >= 0 &&
          Math.abs((mario.x + 6) - (b.x + 6)) < 14 &&
          mario.y - mario.h < b.y && mario.y > b.y + b.h) {
        if (!b.jumped) {
          b.jumped = true;
          score += 100;
          SFX.score();
        }
      }
    }
  }

  // Clean up inactive barrels
  barrels = barrels.filter(b => b.active && b.y < NES_H + 50);
}

// ─── Fire Update ──────────────────────────────────────────
function updateFires() {
  for (const f of fires) {
    if (!f.roaming) continue;
    f.animTimer++;

    f.x += f.vx;
    const p = platforms[f.onPlatform];
    if (p) {
      f.y = getPlatformY(p, f.x) - 12;

      // Randomly try ladders
      for (const l of ladders) {
        if (!l.broken && Math.abs(f.x - l.x) < 4) {
          if (Math.random() < 0.01 && f.onPlatform > 0) {
            // Go up
            f.onPlatform--;
            f.y = platforms[f.onPlatform].y - 12;
          } else if (Math.random() < 0.01 && f.onPlatform < platforms.length - 1) {
            // Go down
            f.onPlatform++;
            f.y = platforms[f.onPlatform].y - 12;
          }
        }
      }

      // Reverse at edges
      if (f.x < p.x1 + 4 || f.x > p.x2 - 10) {
        f.vx = -f.vx;
      }

      // Pursue Mario somewhat
      if (Math.random() < 0.005) {
        f.vx = mario.x > f.x ? FIRE_SPEED : -FIRE_SPEED;
      }
    }

    // Fire-Mario collision
    if (!mario.dead && mario.invincible <= 0) {
      const mr = marioRect();
      const fr = { x: f.x, y: f.y, w: 10, h: 12 };
      if (rectsOverlap(mr, fr)) {
        if (mario.hasHammer) {
          f.roaming = false;
          score += 300;
          SFX.hammerSmash();
        } else {
          killMario();
        }
      }
    }
  }
  fires = fires.filter(f => !f.roaming || f.y < NES_H + 20);
}

// ─── Bonus Timer ──────────────────────────────────────────
let bonusTick = 0;
function updateBonus() {
  bonusTick++;
  if (bonusTick >= 60) { // roughly every second
    bonusTick = 0;
    if (bonusTimer > 0) bonusTimer -= 100;
  }
}

// ─── Drawing ──────────────────────────────────────────────
function drawGirders() {
  for (const p of platforms) {
    for (let x = p.x1; x < p.x2; x += TILE) {
      const y = getPlatformY(p, x + TILE / 2);
      // Girder pattern: red with cross-hatch
      ctx.fillStyle = COLORS.red;
      ctx.fillRect(x, y, TILE, GIRDER_H);
      // Cross pattern
      ctx.fillStyle = COLORS.darkRed;
      ctx.fillRect(x + 1, y + 1, 2, 2);
      ctx.fillRect(x + 5, y + 4, 2, 2);
    }
  }
}

function drawLadders() {
  for (const l of ladders) {
    const segments = l.broken ? 3 : Math.floor((l.y2 - l.y1) / 4);
    ctx.fillStyle = COLORS.cyan;
    // Rails
    ctx.fillRect(l.x, l.y1, 1, l.y2 - l.y1);
    ctx.fillRect(l.x + 7, l.y1, 1, l.y2 - l.y1);
    // Rungs
    const rungCount = l.broken ? 3 : 8;
    const rungSpacing = (l.y2 - l.y1) / rungCount;
    for (let i = 0; i < rungCount; i++) {
      const ry = l.y1 + i * rungSpacing + rungSpacing / 2;
      if (l.broken && i > 2) continue;
      ctx.fillRect(l.x, ry, 8, 1);
    }
  }
}

function drawMario() {
  if (mario.dead) {
    drawSprite(ctx, mario.x, mario.y - mario.h, MARIO_DEATH, MARIO_PALETTE);
    return;
  }

  // Blink during invincibility
  if (mario.invincible > 0 && Math.floor(mario.invincible / 4) % 2 === 0) return;

  let sprite;
  if (mario.climbing) {
    sprite = (Math.floor(mario.animTimer / 8) % 2 === 0) ? MARIO_CLIMB1 : MARIO_CLIMB2;
    drawSprite(ctx, mario.x, mario.y - mario.h, sprite, MARIO_PALETTE);
  } else if (!mario.onGround) {
    sprite = MARIO_JUMP;
    drawSprite(ctx, mario.x, mario.y - mario.h, sprite, MARIO_PALETTE, 1, mario.facing < 0);
  } else if (mario.vx !== 0) {
    const frames = [MARIO_RUN1, MARIO_STAND, MARIO_RUN2];
    sprite = frames[mario.animFrame % 3];
    drawSprite(ctx, mario.x, mario.y - mario.h, sprite, MARIO_PALETTE, 1, mario.facing < 0);
  } else {
    drawSprite(ctx, mario.x, mario.y - mario.h, MARIO_STAND, MARIO_PALETTE, 1, mario.facing < 0);
  }

  // Draw hammer if held
  if (mario.hasHammer) {
    const swingUp = mario.hammerSwing < 8;
    if (swingUp) {
      drawSprite(ctx, mario.x + mario.facing * 8, mario.y - 24, HAMMER_SPRITE, HAMMER_PALETTE);
    } else {
      drawSprite(ctx, mario.x + mario.facing * 10, mario.y - 8, HAMMER_SPRITE, HAMMER_PALETTE);
    }
    // Flashing warning when about to expire
    if (mario.hammerTimer < 120 && Math.floor(mario.hammerTimer / 8) % 2 === 0) {
      mario.hasHammer = mario.hammerTimer > 0;
    }
  }
}

function drawDK() {
  const sprite = dk.throwing ? DK_THROW : DK_STAND;
  drawSprite(ctx, dk.x, dk.y, sprite, DK_PALETTE);

  // Barrel stack next to DK
  drawSprite(ctx, dk.x - 4, dk.y + 16, BARREL_SIDE, BARREL_PALETTE);
  drawSprite(ctx, dk.x - 4, dk.y + 6, BARREL_SIDE, BARREL_PALETTE);
}

function drawPauline() {
  drawSprite(ctx, pauline.x, pauline.y, PAULINE_SPRITE, PAULINE_PALETTE);

  // "HELP!" text above Pauline - flashing
  pauline.helpTimer++;
  if (Math.floor(pauline.helpTimer / 40) % 2 === 0) {
    drawText(ctx, 'HELP!', pauline.x - 4, pauline.y - 10, COLORS.cyan, 1);
  } else {
    // Draw heart
    drawSprite(ctx, pauline.x + 14, pauline.y - 2, HEART_SPRITE, HEART_PALETTE);
  }
}

function drawBarrels() {
  for (const b of barrels) {
    if (!b.active) continue;
    const frame = (Math.floor(b.rotation) % 2 === 0) ? BARREL_SIDE : BARREL_FRONT;
    drawSprite(ctx, b.x, b.y, frame, BARREL_PALETTE);
  }
}

function drawFires() {
  for (const f of fires) {
    drawSprite(ctx, f.x, f.y, FIRE_SPRITE, FIRE_PALETTE);
  }
  // Oil drum (always at bottom left)
  drawSprite(ctx, 8, 208, OIL_DRUM, OIL_PALETTE);
}

function drawHammers() {
  for (const h of hammers) {
    if (!h.taken) {
      drawSprite(ctx, h.x, h.y, HAMMER_SPRITE, HAMMER_PALETTE);
    }
  }
}

function drawHUD() {
  // "1UP" and score
  drawText(ctx, '1UP', 16, 4, COLORS.red, 1);
  drawText(ctx, String(score).padStart(6, '0'), 8, 12, COLORS.white, 1);

  // HIGH SCORE
  drawText(ctx, 'HIGH SCORE', 80, 4, COLORS.red, 1);
  drawText(ctx, String(highScore).padStart(6, '0'), 96, 12, COLORS.white, 1);

  // Bonus
  drawText(ctx, 'BONUS', 180, 4, COLORS.cyan, 1);
  drawText(ctx, String(bonusTimer).padStart(4, '0'), 180, 12, COLORS.white, 1);

  // Level indicator
  drawText(ctx, 'L=' + level, 220, 4, COLORS.cyan, 1);

  // Lives (draw small Mario icons)
  for (let i = 0; i < lives - 1; i++) {
    // Simple life indicator
    ctx.fillStyle = COLORS.red;
    ctx.fillRect(8 + i * 10, 230, 6, 6);
    ctx.fillStyle = COLORS.blue;
    ctx.fillRect(8 + i * 10, 233, 6, 3);
  }
}

function drawTitleScreen() {
  ctx.fillStyle = COLORS.black;
  ctx.fillRect(0, 0, NES_W, NES_H);

  drawText(ctx, 'DONKEY KONG', 68, 50, COLORS.red, 2);

  // Draw DK
  drawSprite(ctx, 108, 85, DK_STAND, DK_PALETTE);

  // Draw Mario
  drawSprite(ctx, 122, 130, MARIO_STAND, MARIO_PALETTE);

  drawText(ctx, 'PUSH START', 88, 160, COLORS.cyan, 1);
  drawText(ctx, 'SPACE OR ENTER', 72, 172, COLORS.white, 1);

  drawText(ctx, 'CONTROLS', 92, 195, COLORS.yellow, 1);
  drawText(ctx, 'ARROWS  MOVE', 68, 207, COLORS.white, 1);
  drawText(ctx, 'SPACE   JUMP', 68, 217, COLORS.white, 1);

  if (highScore > 0) {
    drawText(ctx, 'HIGH SCORE ' + String(highScore).padStart(6, '0'), 56, 230, COLORS.yellow, 1);
  }
}

function drawGameOver() {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.fillRect(0, 0, NES_W, NES_H);
  drawText(ctx, 'GAME OVER', 80, 100, COLORS.red, 2);
  drawText(ctx, 'SCORE ' + String(score).padStart(6, '0'), 76, 140, COLORS.white, 1);
  drawText(ctx, 'PUSH START', 88, 170, COLORS.cyan, 1);
}

function drawWinScreen() {
  drawText(ctx, 'STAGE CLEAR!', 72, 100, COLORS.yellow, 2);
  drawText(ctx, 'BONUS ' + String(bonusTimer), 84, 140, COLORS.cyan, 1);
}

// ─── Main Game Loop ───────────────────────────────────────
function startGame() {
  gameState = 'playing';
  score = 0;
  lives = 3;
  level = 1;
  initEntities();
}

function update() {
  animFrame++;

  switch (gameState) {
    case 'title':
      break;

    case 'playing':
      updateMario();
      updateBarrels();
      updateFires();
      updateBonus();
      break;

    case 'dying':
      deathTimer--;
      if (deathTimer <= 0) {
        lives--;
        if (lives <= 0) {
          gameState = 'gameover';
          if (score > highScore) highScore = score;
          SFX.gameOver();
        } else {
          initEntities();
          gameState = 'playing';
        }
      }
      break;

    case 'win':
      winTimer--;
      if (winTimer <= 0) {
        level++;
        barrelSpawnInterval = Math.max(80, barrelSpawnInterval - 20);
        initEntities();
        gameState = 'playing';
      }
      break;

    case 'gameover':
      break;
  }
}

function draw() {
  ctx.fillStyle = COLORS.black;
  ctx.fillRect(0, 0, NES_W, NES_H);

  switch (gameState) {
    case 'title':
      drawTitleScreen();
      break;

    case 'playing':
    case 'dying':
      drawGirders();
      drawLadders();
      drawFires();
      drawHammers();
      drawBarrels();
      drawPauline();
      drawDK();
      drawMario();
      drawHUD();
      break;

    case 'win':
      drawGirders();
      drawLadders();
      drawPauline();
      drawDK();
      drawMario();
      drawHUD();
      drawWinScreen();
      break;

    case 'gameover':
      drawGirders();
      drawLadders();
      drawFires();
      drawBarrels();
      drawPauline();
      drawDK();
      drawMario();
      drawHUD();
      drawGameOver();
      break;
  }
}

function gameLoop() {
  update();
  draw();
  requestAnimationFrame(gameLoop);
}

gameLoop();
