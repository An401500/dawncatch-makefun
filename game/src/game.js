import { SPECIES, pickSpecies, rollWeight } from './species.js';
import { drawFish } from './fish.js';
import { Sound } from './sound.js';
import { makeRng, clamp, lerp } from './random.js';

const W = 960;
const H = 600;
const SURFACE = 302;          // waterline
const BED = 566;              // lake bed
const DOCK_X = 238;           // end of the dock / where a catch lands
const ROD_TIP = { x: 272, y: 196 };
const DAY_SECONDS = 180;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const sound = new Sound();

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const rng = makeRng(Number(params.get('seed')) || (Date.now() % 2147483647));

const SHOP = [
  { key: '1', id: 'rod', name: 'Willow Rod', base: 40, desc: 'Tension climbs slower' },
  { key: '2', id: 'line', name: 'Long Line', base: 35, desc: 'Cast farther, deeper water' },
  { key: '3', id: 'lure', name: 'Amber Lure', base: 30, desc: 'Faster bites, rarer fish' },
  { key: '4', id: 'thermos', name: 'Hot Thermos', base: 25, desc: '+30 seconds of daylight' },
];

const G = {
  state: 'title', // title ready charging casting waiting bite reeling caught dayend
  t: 0,
  timeLeft: DAY_SECONDS,
  coins: 20,
  earnings: 0,
  catches: 0,
  log: [],
  levels: { rod: 0, line: 0, lure: 0, thermos: 0 },
  ledger: false,
  paused: false,
  message: '',
  messageT: 0,
  power: 0,
  powerDir: 1,
  bobber: { x: ROD_TIP.x, y: ROD_TIP.y },
  castFrom: { x: 0, y: 0 },
  castTo: { x: 0, y: 0 },
  castT: 0,
  lureDepth: 0.45, // fraction of the water column
  waitT: 0,
  nibblesLeft: 0,
  nibbleT: 0,
  biteT: 0,
  pendingSpecies: null,
  hooked: null,
  lastCatch: null,
  ambient: [],
  ripples: [],
  particles: [],
  birds: [],
  birdT: 4,
  shake: 0,
};

function say(text) { statusEl.textContent = text; }
function toast(text, seconds = 2.6) { G.message = text; G.messageT = seconds; say(text); }

function spawnAmbient() {
  G.ambient = [];
  for (let i = 0; i < 15; i++) {
    const species = SPECIES[Math.floor(rng() * SPECIES.length)];
    G.ambient.push({
      species,
      x: 280 + rng() * 660,
      y: SURFACE + 26 + species.depth * (BED - SURFACE - 60) + (rng() - 0.5) * 36,
      dir: rng() < 0.5 ? -1 : 1,
      speed: 9 + rng() * 20,
      wag: rng() * Math.PI * 2,
      scale: 0.55 + rng() * 0.5,
    });
  }
}

function resetDay() {
  G.state = 'ready';
  G.timeLeft = DAY_SECONDS;
  G.coins = 20;
  G.earnings = 0;
  G.catches = 0;
  G.log = [];
  G.levels = { rod: 0, line: 0, lure: 0, thermos: 0 };
  G.ledger = false;
  G.hooked = null;
  G.lastCatch = null;
  spawnAmbient();
  toast('First light. Hold SPACE to charge your cast, release to throw.', 4);
}

function splash(x, y, n = 16, spread = 1) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y,
      vx: (rng() - 0.5) * 130 * spread,
      vy: -(40 + rng() * 130) * spread,
      life: 0.45 + rng() * 0.4,
      r: 1.4 + rng() * 2.6,
    });
  }
  G.ripples.push({ x, y: SURFACE + 3, r: 4, life: 1 });
}

function lurePos() {
  return { x: G.bobber.x, y: SURFACE + 24 + G.lureDepth * (BED - SURFACE - 70) };
}

function startCast() {
  const maxX = 760 + G.levels.line * 45;
  const targetX = 330 + (G.power / 100) * (maxX - 330);
  G.castFrom = { ...ROD_TIP };
  G.castTo = { x: targetX, y: SURFACE };
  G.castT = 0;
  G.state = 'casting';
  sound.cast();
}

function landCast() {
  G.bobber = { ...G.castTo };
  G.state = 'waiting';
  G.waitT = (2.2 + rng() * 3.4) / (1 + G.levels.lure * 0.35);
  G.nibblesLeft = Math.floor(rng() * 3);
  G.nibbleT = 0;
  splash(G.bobber.x, SURFACE, 14);
  sound.splash();
  toast('Lure down. W/S sets depth — deeper water, different fish.', 2.4);
}

function startBite() {
  G.pendingSpecies = pickSpecies(rng, G.lureDepth, G.levels.lure * 0.3);
  G.state = 'bite';
  G.biteT = 0.95;
  splash(G.bobber.x, SURFACE, 10, 0.7);
  sound.bite();
  say('A fish is biting. Press Space now.');
}

function hookFish() {
  const species = G.pendingSpecies;
  const kg = rollWeight(rng, species);
  const pos = lurePos();
  G.hooked = {
    species, kg,
    value: Math.max(2, Math.round(kg * species.value)),
    x: pos.x, y: pos.y,
    dist: Math.max(90, G.bobber.x - DOCK_X),
    tension: 18,
    surgeT: 1.4 + rng() * 1.4,
    surge: 0, // seconds left in the current surge
    surgeDir: 1, // -1 thrashes up, +1 dives; counter with W / S
    wag: 0,
    jumpT: 0,
  };
  G.state = 'reeling';
  splash(pos.x, SURFACE, 22, 1.2);
  sound.hook();
  toast(`Hooked a ${species.name}! Hold to reel — ease off when tension runs red.`, 3);
}

function landCatch() {
  const h = G.hooked;
  G.catches += 1;
  G.coins += h.value;
  G.earnings += h.value;
  G.lastCatch = { species: h.species, kg: h.kg, value: h.value };
  G.log.push(G.lastCatch);
  G.hooked = null;
  G.state = 'caught';
  splash(DOCK_X + 26, SURFACE, 30, 1.4);
  sound.catchJingle(h.species.weight < 10);
  say(`Caught a ${h.species.name}, ${h.kg.toFixed(2)} kilograms, worth ${h.value} coins.`);
}

function loseFish(reason) {
  const name = G.hooked ? G.hooked.species.name : 'fish';
  G.hooked = null;
  G.state = 'ready';
  if (reason === 'snap') { sound.snap(); toast(`The line snapped — the ${name} is gone. Watch the red zone.`, 3); }
  else { sound.escape(); toast(`The ${name} shook the hook and slipped away.`, 3); }
  G.shake = 0.25;
}

function shopCost(item) { return item.base + G.levels[item.id] * 25; }

function buy(item) {
  const cost = shopCost(item);
  if (G.coins < cost) { sound.deny(); toast(`Not enough coins for the ${item.name} (${cost}).`, 2); return; }
  G.coins -= cost;
  G.levels[item.id] += 1;
  if (item.id === 'thermos') G.timeLeft += 30;
  sound.buy();
  toast(`${item.name} bought. ${item.desc}.`, 2.4);
}

// ---- input ---------------------------------------------------------------
const keys = new Set();
let holding = false;

function pressAction() {
  sound.ensure();
  if (G.paused) { G.paused = false; return; }
  if (G.ledger) return;
  switch (G.state) {
    case 'title': resetDay(); break;
    case 'ready': G.state = 'charging'; G.power = 0; G.powerDir = 1; break;
    case 'waiting':
      G.state = 'ready';
      toast('Too soon — you reeled in an empty lure and scared them off.', 2.4);
      sound.escape();
      break;
    case 'bite': hookFish(); break;
    case 'caught':
      G.state = G.timeLeft <= 0 ? 'dayend' : 'ready';
      if (G.state === 'dayend') G.ledger = true;
      break;
    case 'dayend': resetDay(); break;
    default: break;
  }
}

function releaseAction() {
  if (G.state === 'charging') startCast();
}

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (k === ' ' || k === 'enter') {
    e.preventDefault();
    if (!holding) { holding = true; pressAction(); }
  } else if (k === 'l' || k === 'tab') {
    e.preventDefault();
    if (G.state !== 'title') { G.ledger = !G.ledger; sound.ensure(); }
  } else if (k === 'p') {
    G.paused = !G.paused;
  } else if (k === 'm') {
    sound.muted = !sound.muted;
    toast(sound.muted ? 'Sound off.' : 'Sound on.', 1.4);
  } else if (k === 'r' && G.state !== 'title') {
    resetDay();
  } else if (G.ledger) {
    const item = SHOP.find((s) => s.key === k);
    if (item && G.state !== 'dayend') buy(item);
  }
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  keys.delete(k);
  if ((k === ' ' || k === 'enter') && holding) { holding = false; releaseAction(); }
});
canvas.addEventListener('pointerdown', () => { if (!holding) { holding = true; pressAction(); } });
window.addEventListener('pointerup', () => { if (holding) { holding = false; releaseAction(); } });

// ---- simulation ----------------------------------------------------------
function update(dt) {
  G.t += dt;
  if (G.messageT > 0) G.messageT -= dt;
  if (G.shake > 0) G.shake -= dt;

  for (const f of G.ambient) {
    f.x += f.dir * f.speed * dt;
    f.wag += dt * (4 + f.speed * 0.12);
    f.y += Math.sin(G.t * 0.7 + f.wag * 0.3) * 3 * dt;
    if (f.x > 985) f.dir = -1;
    if (f.x < 255) f.dir = 1;
  }
  G.ripples = G.ripples.filter((r) => (r.life -= dt * 0.7) > 0 && (r.r += dt * 46) > 0);
  G.particles = G.particles.filter((p) => {
    p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 420 * dt;
    return p.life > 0;
  });
  G.birdT -= dt;
  if (G.birdT <= 0) {
    G.birdT = 5 + rng() * 8;
    G.birds.push({ x: -30, y: 52 + rng() * 80, vx: 34 + rng() * 26, flap: rng() * 6 });
    if (G.state !== 'title' && rng() < 0.6) sound.bird();
  }
  G.birds = G.birds.filter((b) => { b.x += b.vx * dt; b.flap += dt * 9; return b.x < 1000; });

  const playing = ['ready', 'charging', 'casting', 'waiting', 'bite', 'reeling'].includes(G.state);
  if (playing && !G.ledger) {
    G.timeLeft -= dt;
    if (G.timeLeft <= 0) {
      G.timeLeft = 0;
      if (G.state !== 'reeling') { G.state = 'dayend'; G.ledger = true; say('The day is done.'); }
    }
  }
  if (G.ledger || G.paused) return;

  switch (G.state) {
    case 'charging': {
      G.power += G.powerDir * dt * 95;
      if (G.power >= 100) { G.power = 100; G.powerDir = -1; }
      if (G.power <= 0) { G.power = 0; G.powerDir = 1; }
      break;
    }
    case 'casting': {
      G.castT += dt / 0.85;
      const t = Math.min(1, G.castT);
      G.bobber.x = lerp(G.castFrom.x, G.castTo.x, t);
      G.bobber.y = lerp(G.castFrom.y, G.castTo.y, t) - Math.sin(t * Math.PI) * 120;
      if (G.castT >= 1) landCast();
      break;
    }
    case 'waiting': {
      if (keys.has('w') || keys.has('arrowup')) G.lureDepth = clamp(G.lureDepth - dt * 0.55, 0, 1);
      if (keys.has('s') || keys.has('arrowdown')) G.lureDepth = clamp(G.lureDepth + dt * 0.55, 0, 1);
      if (keys.has('a') || keys.has('arrowleft')) G.bobber.x = clamp(G.bobber.x - dt * 60, 300, 905);
      if (keys.has('d') || keys.has('arrowright')) G.bobber.x = clamp(G.bobber.x + dt * 60, 300, 905);
      G.waitT -= dt;
      if (G.nibbleT > 0) G.nibbleT -= dt;
      if (G.waitT <= 0) {
        if (G.nibblesLeft > 0) {
          G.nibblesLeft -= 1;
          G.nibbleT = 0.45;
          G.waitT = 0.8 + rng() * 1.6;
          G.ripples.push({ x: G.bobber.x, y: SURFACE + 3, r: 3, life: 0.8 });
          sound.nibble();
        } else startBite();
      }
      break;
    }
    case 'bite': {
      G.biteT -= dt;
      if (G.biteT <= 0) {
        G.state = 'ready';
        G.pendingSpecies = null;
        sound.escape();
        toast('It spat the lure out. Strike the moment the bobber dives.', 2.6);
      }
      break;
    }
    case 'reeling': {
      const h = G.hooked;
      h.wag += dt * (7 + h.species.strength * 5);
      h.surgeT -= dt;
      if (h.surgeT <= 0 && h.surge <= 0) {
        h.surge = 0.75;
        h.surgeDir = rng() < 0.5 ? -1 : 1;
        h.surgeT = 1.5 + rng() * 1.5;
      }
      if (h.surge > 0) h.surge -= dt;
      const countering =
        (h.surgeDir < 0 && (keys.has('w') || keys.has('arrowup'))) ||
        (h.surgeDir > 0 && (keys.has('s') || keys.has('arrowdown')));
      const rodEase = 1 - G.levels.rod * 0.14;
      if (holding) {
        const pull = (46 + G.levels.rod * 7) * (h.surge > 0 ? 0.45 : 1);
        h.dist -= pull * dt;
        h.tension += (13 + h.species.strength * 15 + (h.surge > 0 ? 24 : 0)) * rodEase * dt;
        sound.reelClick();
      } else {
        h.tension -= 36 * dt;
        h.dist += (h.surge > 0 ? 30 : 7) * h.species.strength * dt;
      }
      if (h.surge > 0) h.tension += (countering ? -13 : 7) * dt;
      h.tension = clamp(h.tension, 0, 105);
      h.x = DOCK_X + h.dist;
      const depthY = SURFACE + 30 + h.species.depth * 150;
      h.y = lerp(depthY, SURFACE + 16, clamp(1 - h.dist / 420, 0, 1)) + Math.sin(h.wag * 0.7) * 7;
      if (h.dist < 200 && h.jumpT <= 0 && rng() < dt * 0.55) {
        h.jumpT = 0.65;
        splash(h.x, SURFACE, 18, 1.1);
        sound.splash(true);
      }
      if (h.jumpT > 0) h.jumpT -= dt;
      if (h.tension >= 100) loseFish('snap');
      else if (h.dist > 690) loseFish('escape');
      else if (h.dist <= 14) landCatch();
      break;
    }
    default: break;
  }
}

// ---- rendering -----------------------------------------------------------
function mixColor(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return `rgb(${pa.map((v, i) => Math.round(lerp(v, pb[i], t))).join(',')})`;
}
function skyColor(progress, dawn, day, dusk) {
  return progress < 0.5 ? mixColor(dawn, day, progress * 2) : mixColor(day, dusk, (progress - 0.5) * 2);
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function panel(x, y, w, h, alpha = 0.88) {
  ctx.fillStyle = `rgba(16, 30, 42, ${alpha})`;
  roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 214, 150, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
function text(str, x, y, size = 16, color = '#f4ead2', align = 'left', font = 'system-ui, sans-serif', weight = 600) {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function drawPine(x, baseY, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x - 2, baseY - h * 0.18, 4, h * 0.18);
  for (let i = 0; i < 3; i++) {
    const w = h * (0.42 - i * 0.1);
    const y = baseY - h * (0.16 + i * 0.26);
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x, y - h * 0.34);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
    ctx.fill();
  }
}

function drawScene() {
  const progress = clamp(1 - G.timeLeft / DAY_SECONDS, 0, 1);
  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, SURFACE);
  sky.addColorStop(0, skyColor(progress, '#5d7fa8', '#7fb2d9', '#5a5f8f'));
  sky.addColorStop(0.65, skyColor(progress, '#e8a56b', '#cfe3ec', '#e07f5a'));
  sky.addColorStop(1, skyColor(progress, '#f7c873', '#eaf0e2', '#f2a65a'));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, SURFACE);
  // Sun travelling its arc
  const sunX = lerp(150, 830, progress);
  const sunY = 238 - Math.sin(progress * Math.PI) * 165;
  const sunGlow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 95);
  sunGlow.addColorStop(0, 'rgba(255, 224, 150, 0.85)');
  sunGlow.addColorStop(1, 'rgba(255, 224, 150, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(sunX - 100, sunY - 100, 200, 200);
  ctx.fillStyle = '#ffe9b0';
  ctx.beginPath(); ctx.arc(sunX, sunY, 24, 0, Math.PI * 2); ctx.fill();
  // Clouds
  ctx.fillStyle = 'rgba(255, 246, 230, 0.75)';
  for (let i = 0; i < 5; i++) {
    const cx = ((i * 230 + G.t * (4 + i)) % 1120) - 80;
    const cy = 46 + i * 26;
    for (const [dx, dy, r] of [[0, 0, 26], [30, 4, 20], [-30, 6, 18], [8, -10, 18]]) {
      ctx.beginPath(); ctx.arc(cx + dx, cy + dy, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Birds
  ctx.strokeStyle = 'rgba(40, 55, 75, 0.8)';
  ctx.lineWidth = 2;
  for (const b of G.birds) {
    const f = Math.sin(b.flap) * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 9, b.y + f);
    ctx.quadraticCurveTo(b.x, b.y - 3, b.x + 2, b.y);
    ctx.quadraticCurveTo(b.x + 6, b.y - 3, b.x + 13, b.y + f);
    ctx.stroke();
  }
  // Far mountains and pine shore
  ctx.fillStyle = skyColor(progress, '#6d7f9e', '#8aa7b8', '#665f83');
  ctx.beginPath();
  ctx.moveTo(0, SURFACE);
  for (const [x, y] of [[0, 238], [140, 168], [260, 226], [410, 142], [545, 218], [690, 156], [820, 222], [960, 176], [960, SURFACE]]) ctx.lineTo(x, y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [x, y] of [[140, 168], [410, 142], [690, 156]]) {
    ctx.beginPath();
    ctx.moveTo(x - 22, y + 24); ctx.lineTo(x, y); ctx.lineTo(x + 22, y + 24);
    ctx.lineTo(x + 8, y + 17); ctx.lineTo(x, y + 24); ctx.lineTo(x - 9, y + 16);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = skyColor(progress, '#3f5a52', '#4d7263', '#3a4a52');
  ctx.beginPath();
  ctx.moveTo(0, SURFACE);
  ctx.quadraticCurveTo(300, SURFACE - 34, 620, SURFACE - 20);
  ctx.quadraticCurveTo(830, SURFACE - 12, 960, SURFACE - 26);
  ctx.lineTo(960, SURFACE);
  ctx.closePath(); ctx.fill();
  for (let i = 0; i < 26; i++) {
    const x = 330 + i * 25 + Math.sin(i * 7.3) * 6;
    drawPine(x, SURFACE - 12 - Math.sin(i * 2.1) * 5, 34 + ((i * 37) % 30), 'rgba(34, 58, 50, 0.9)');
  }

  // Water column (side view, so the fish are part of the show)
  const water = ctx.createLinearGradient(0, SURFACE, 0, H);
  water.addColorStop(0, 'rgba(64, 150, 160, 0.92)');
  water.addColorStop(0.45, 'rgba(30, 104, 128, 0.96)');
  water.addColorStop(1, 'rgba(13, 55, 82, 0.98)');
  ctx.fillStyle = water;
  ctx.fillRect(0, SURFACE, W, H - SURFACE);
  // Sun glitter path
  ctx.fillStyle = 'rgba(255, 220, 150, 0.13)';
  for (let i = 0; i < 26; i++) {
    const gy = SURFACE + 8 + i * 9;
    const gw = 10 + i * 2.1;
    const gx = sunX + Math.sin(G.t * 2.2 + i * 1.7) * (8 + i * 0.7);
    ctx.fillRect(gx - gw / 2, gy, gw, 2.4);
  }
  // Light rays
  ctx.fillStyle = 'rgba(200, 240, 235, 0.06)';
  for (let i = 0; i < 5; i++) {
    const rx = 380 + i * 130 + Math.sin(G.t * 0.3 + i) * 14;
    ctx.beginPath();
    ctx.moveTo(rx, SURFACE); ctx.lineTo(rx + 44, SURFACE);
    ctx.lineTo(rx + 110, BED); ctx.lineTo(rx + 30, BED);
    ctx.closePath(); ctx.fill();
  }
  // Lake bed, rocks, weed
  ctx.fillStyle = '#274b52';
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.quadraticCurveTo(240, BED - 6, 520, BED + 8);
  ctx.quadraticCurveTo(780, BED + 18, 960, BED - 2);
  ctx.lineTo(960, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3d6468';
  for (let i = 0; i < 12; i++) {
    const x = 270 + i * 60 + Math.sin(i * 9.1) * 14;
    ctx.beginPath(); ctx.ellipse(x, BED + 16 + (i % 3) * 6, 20 + (i % 4) * 6, 9, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(74, 140, 105, 0.85)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 20; i++) {
    const x = 285 + i * 35 + Math.sin(i * 5.7) * 9;
    const sway = Math.sin(G.t * 1.1 + i * 1.3) * 7;
    ctx.beginPath();
    ctx.moveTo(x, BED + 22);
    ctx.quadraticCurveTo(x + sway, BED - 18, x + sway * 1.7, BED - 42 - (i % 4) * 9);
    ctx.stroke();
  }
  // Ambient fish
  for (const f of G.ambient) drawFish(ctx, f.species, f.x, f.y, f.scale, f.dir, f.wag, 0.88);
  // Bubbles
  ctx.strokeStyle = 'rgba(220, 245, 250, 0.5)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 16; i++) {
    const bx = 300 + ((i * 97) % 620);
    const by = BED - ((G.t * (14 + i * 2) + i * 53) % (BED - SURFACE - 30));
    ctx.beginPath(); ctx.arc(bx + Math.sin(G.t * 2 + i) * 3, by, 2 + (i % 3), 0, Math.PI * 2); ctx.stroke();
  }
  // Surface line, lily pads, reeds
  ctx.fillStyle = 'rgba(240, 252, 248, 0.55)';
  ctx.fillRect(0, SURFACE - 1.5, W, 3);
  for (const [x, s] of [[430, 1], [612, 0.8], [812, 1.1], [905, 0.7]]) {
    ctx.fillStyle = '#4d8a5f';
    ctx.beginPath(); ctx.ellipse(x, SURFACE + 2, 26 * s, 6 * s, 0, 0.25, Math.PI * 2 - 0.25); ctx.fill();
  }
  ctx.fillStyle = '#e88ca0';
  ctx.beginPath(); ctx.arc(812, SURFACE - 4, 6, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(52, 96, 66, 0.95)';
  ctx.lineWidth = 3.4;
  for (let i = 0; i < 9; i++) {
    const x = 928 + i * 4;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE + 26);
    ctx.quadraticCurveTo(x + Math.sin(G.t + i) * 4, SURFACE - 34, x + Math.sin(G.t * 0.8 + i * 2) * 8, SURFACE - 66 - (i % 3) * 14);
    ctx.stroke();
  }
  // Ripples and splash particles
  ctx.strokeStyle = 'rgba(240, 252, 248, 0.7)';
  for (const r of G.ripples) {
    ctx.globalAlpha = Math.max(0, r.life) * 0.8;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.24, 0, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(235, 250, 252, 0.92)';
  for (const p of G.particles) {
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
}

function drawDockAndAngler() {
  // Dock
  ctx.fillStyle = '#6d4a2f';
  ctx.fillRect(0, SURFACE - 6, DOCK_X + 22, 12);
  ctx.fillStyle = '#815a38';
  for (let x = 4; x < DOCK_X + 18; x += 34) ctx.fillRect(x, SURFACE - 6, 28, 5);
  ctx.fillStyle = '#54381f';
  for (const x of [26, 118, 218]) ctx.fillRect(x, SURFACE, 13, 92);
  // Bucket and lantern
  ctx.fillStyle = '#7d8a94';
  ctx.beginPath();
  ctx.moveTo(52, SURFACE - 26); ctx.lineTo(84, SURFACE - 26); ctx.lineTo(79, SURFACE - 6); ctx.lineTo(57, SURFACE - 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#aeb9c2'; ctx.fillRect(50, SURFACE - 29, 36, 5);
  if (G.catches > 0) {
    const f = G.log[G.log.length - 1];
    drawFish(ctx, f.species, 68, SURFACE - 30, 0.42, 1, G.t * 6);
  }
  ctx.strokeStyle = '#3c2c1c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(24, SURFACE - 6); ctx.lineTo(24, SURFACE - 64); ctx.lineTo(44, SURFACE - 64); ctx.stroke();
  const lamp = ctx.createRadialGradient(46, SURFACE - 50, 2, 46, SURFACE - 50, 34);
  lamp.addColorStop(0, 'rgba(255, 205, 110, 0.9)');
  lamp.addColorStop(1, 'rgba(255, 205, 110, 0)');
  ctx.fillStyle = lamp; ctx.fillRect(10, SURFACE - 86, 72, 72);
  ctx.fillStyle = '#ffd98a'; roundRect(39, SURFACE - 59, 14, 18, 3); ctx.fill();
  ctx.strokeStyle = '#3c2c1c'; ctx.lineWidth = 1.6; ctx.stroke();

  // Angler
  const ax = 178;
  const ay = SURFACE - 6;
  const lean = G.state === 'charging' ? -G.power * 0.05 : G.state === 'reeling' ? G.hooked.tension * 0.045 : Math.sin(G.t * 1.4) * 1.2;
  ctx.strokeStyle = '#33414f'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay - 44); ctx.lineTo(ax - 12, ay); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(ax, ay - 44); ctx.lineTo(ax + 15, ay); ctx.stroke();
  ctx.strokeStyle = '#b8542f'; ctx.lineWidth = 17;
  ctx.beginPath(); ctx.moveTo(ax, ay - 42); ctx.lineTo(ax + lean, ay - 86); ctx.stroke();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(ax + lean + 2, ay - 100, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9a441';
  ctx.beginPath(); ctx.ellipse(ax + lean + 2, ay - 108, 21, 6, -0.08, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(ax + lean + 2, ay - 110, 12, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(ax + lean - 10, ay - 112, 24, 5);
  // Arms to the rod handle
  const hand = { x: ax + 34 + lean, y: ay - 72 };
  ctx.strokeStyle = '#a34a28'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(ax + lean, ay - 80); ctx.quadraticCurveTo(ax + 24, ay - 66, hand.x, hand.y); ctx.stroke();
  ctx.fillStyle = '#e8b48c';
  ctx.beginPath(); ctx.arc(hand.x, hand.y, 5.5, 0, Math.PI * 2); ctx.fill();

  // Rod, bent by charge or tension, and the line
  const bend = G.state === 'charging' ? G.power * 0.35
    : G.state === 'reeling' ? G.hooked.tension * 0.42
    : G.state === 'bite' ? 26 : 6;
  const tip = { x: ROD_TIP.x, y: ROD_TIP.y + bend * 0.55 };
  ctx.strokeStyle = '#4a3421'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(hand.x - 14, hand.y + 8);
  ctx.quadraticCurveTo(lerp(hand.x, tip.x, 0.55), lerp(hand.y, tip.y, 0.55) - 12 + bend * 0.3, tip.x, tip.y);
  ctx.stroke();
  ctx.fillStyle = '#c9ced4';
  ctx.beginPath(); ctx.arc(hand.x + 2, hand.y + 7, 6, 0, Math.PI * 2); ctx.fill();

  let lineEnd = null;
  if (['casting', 'waiting', 'bite'].includes(G.state)) lineEnd = { x: G.bobber.x, y: G.bobber.y };
  if (G.state === 'reeling') lineEnd = { x: G.hooked.x + 26 * G.hooked.species.size, y: hookY() };
  if (lineEnd) {
    ctx.strokeStyle = 'rgba(250, 250, 245, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    const sag = G.state === 'reeling' ? 2 : 26;
    ctx.quadraticCurveTo((tip.x + lineEnd.x) / 2, Math.max(tip.y, lineEnd.y) + sag, lineEnd.x, lineEnd.y);
    ctx.stroke();
  }
  return tip;
}

function hookY() {
  const h = G.hooked;
  if (!h) return SURFACE;
  if (h.jumpT > 0) return h.y - Math.sin((0.65 - h.jumpT) / 0.65 * Math.PI) * 64;
  return h.y;
}

function drawTackle() {
  if (G.state === 'casting' || G.state === 'waiting' || G.state === 'bite') {
    const dip = G.state === 'bite' ? 9 : G.nibbleT > 0 ? 5 : Math.sin(G.t * 2.4) * 2;
    const by = G.state === 'casting' ? G.bobber.y : SURFACE + dip;
    if (G.state !== 'casting') {
      const lure = lurePos();
      ctx.strokeStyle = 'rgba(250,250,245,0.65)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(G.bobber.x, by); ctx.lineTo(lure.x, lure.y); ctx.stroke();
      const glow = ctx.createRadialGradient(lure.x, lure.y, 1, lure.x, lure.y, 17);
      glow.addColorStop(0, 'rgba(255, 190, 80, 0.85)');
      glow.addColorStop(1, 'rgba(255, 190, 80, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lure.x, lure.y, 17, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f2a93b';
      ctx.beginPath(); ctx.ellipse(lure.x, lure.y, 7, 4, 0.5, 0, Math.PI * 2); ctx.fill();
      text('lure', lure.x + 12, lure.y, 11, 'rgba(255,240,210,0.85)');
    }
    ctx.fillStyle = '#e8e4da';
    ctx.beginPath(); ctx.arc(G.bobber.x, by, 7, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#d8433a';
    ctx.beginPath(); ctx.arc(G.bobber.x, by, 7, Math.PI, 0); ctx.fill();
    ctx.fillRect(G.bobber.x - 1.2, by - 13, 2.4, 7);
  }
  if (G.state === 'bite') {
    const bx = G.bobber.x;
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.arc(bx + 26, SURFACE - 46, 17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx + 14, SURFACE - 34); ctx.lineTo(bx + 4, SURFACE - 14); ctx.lineTo(bx + 26, SURFACE - 30);
    ctx.closePath(); ctx.fill();
    text('!', bx + 26, SURFACE - 45, 26, '#c93a2e', 'center', 'Georgia, serif', 800);
  }
  if (G.state === 'reeling' && G.hooked) {
    const h = G.hooked;
    drawFish(ctx, h.species, h.x, hookY(), 1.05, -1, h.wag);
    if (h.surge > 0) {
      const arrow = h.surgeDir < 0 ? '▲ hold W' : '▼ hold S';
      panel(h.x - 52, hookY() - 78, 104, 30, 0.78);
      text(arrow, h.x, hookY() - 62, 15, '#ffd98a', 'center');
    }
  }
}

function meter(x, y, w, frac, label, zones) {
  text(label, x, y - 13, 12, '#f4ead2');
  ctx.fillStyle = 'rgba(10, 22, 32, 0.72)';
  roundRect(x, y, w, 15, 7); ctx.fill();
  if (zones) {
    for (const [from, to, color] of zones) {
      ctx.fillStyle = color;
      ctx.fillRect(x + from * w, y + 2, (to - from) * w, 11);
    }
  }
  ctx.fillStyle = '#fff7e0';
  const mx = x + clamp(frac, 0, 1) * w;
  ctx.beginPath();
  ctx.moveTo(mx, y - 3); ctx.lineTo(mx - 6, y - 12); ctx.lineTo(mx + 6, y - 12);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(mx - 1.5, y, 3, 15);
}

function drawHud() {
  ctx.fillStyle = 'rgba(13, 26, 38, 0.66)';
  ctx.fillRect(0, 0, W, 44);
  text('DAWNCATCH', 18, 22, 17, '#ffd98a', 'left', 'Georgia, serif', 800);
  const mins = Math.floor(G.timeLeft / 60);
  const secs = Math.floor(G.timeLeft % 60);
  text(`daylight ${mins}:${String(secs).padStart(2, '0')}`, 178, 22, 16, G.timeLeft < 20 ? '#ff9d8a' : '#f4ead2');
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(300, 16, 140, 11, 5); ctx.fill();
  ctx.fillStyle = '#f2b950';
  roundRect(300, 16, 140 * clamp(G.timeLeft / DAY_SECONDS, 0, 1), 11, 5); ctx.fill();
  text(`coins ${G.coins}`, 462, 22, 16);
  text(`catches ${G.catches}`, 562, 22, 16);
  text(`day's worth ${G.earnings}`, 668, 22, 16, '#ffe9b0');
  text('L log & shop', 942, 22, 13, 'rgba(244,234,210,0.8)', 'right');

  const hints = {
    title: 'SPACE / click — start the morning',
    ready: 'Hold SPACE to charge the cast · L log & shop · M sound · P pause',
    charging: 'Release to throw — farther water, bigger shadows',
    casting: '…',
    waiting: 'W/S lure depth · A/D nudge · strike only when the bobber dives',
    bite: 'NOW! SPACE to strike!',
    reeling: 'Hold SPACE to reel · release to ease tension · counter surges with W/S',
    caught: 'SPACE — back to the dock',
    dayend: 'SPACE — a new morning',
  };
  ctx.fillStyle = 'rgba(13, 26, 38, 0.55)';
  ctx.fillRect(0, H - 34, W, 34);
  text(hints[G.state] || '', W / 2, H - 17, 14.5, '#f4ead2', 'center');

  if (G.state === 'charging') {
    panel(316, 88, 328, 48, 0.55);
    meter(330, 110, 300, G.power / 100, 'CAST POWER', [[0, 0.55, '#5da86b'], [0.55, 0.85, '#e5b84e'], [0.85, 1, '#d86a4a']]);
  }
  if (G.state === 'reeling' && G.hooked) {
    panel(316, 88, 328, 88, 0.55);
    meter(330, 110, 300, G.hooked.tension / 100, `LINE TENSION — ${G.hooked.species.name}`, [[0, 0.55, '#5da86b'], [0.55, 0.8, '#e5b84e'], [0.8, 1, '#d8433a']]);
    const near = clamp(1 - G.hooked.dist / 640, 0, 1);
    meter(330, 150, 300, near, 'TO THE DOCK', [[0, 1, 'rgba(120,190,220,0.55)']]);
  }
  if (G.messageT > 0 && G.state !== 'title') {
    ctx.font = '600 15px system-ui, sans-serif';
    const w = ctx.measureText(G.message).width + 34;
    panel((W - w) / 2, 52, w, 34, 0.8);
    text(G.message, W / 2, 69, 15, '#fff3d6', 'center');
  }
  if (G.paused) {
    panel(360, 250, 240, 74);
    text('Paused', W / 2, 278, 24, '#ffd98a', 'center', 'Georgia, serif', 800);
    text('P or SPACE to resume', W / 2, 306, 14, '#f4ead2', 'center');
  }
}

function drawTitle() {
  panel(228, 60, 504, 342, 0.82);
  text('DAWNCATCH', W / 2, 118, 52, '#ffd98a', 'center', 'Georgia, serif', 800);
  text('a small lake, one good morning', W / 2, 154, 17, '#cfe3ec', 'center', 'Georgia, serif', 400);
  const lines = [
    'Hold SPACE to charge, release to cast.',
    'Set the lure depth with W/S — each fish keeps its own water.',
    'Strike when the bobber dives, then reel against the tension:',
    'hold to gain line, ease off in the red, counter surges with W/S.',
    'Sell the catch, buy better tackle, fill the log before dusk.',
  ];
  lines.forEach((line, i) => text(line, W / 2, 192 + i * 25, 15.5, '#f4ead2', 'center'));
  SPECIES.forEach((s, i) => {
    drawFish(ctx, s, 292 + i * 54, 336, 0.52, 1, G.t * 5 + i);
  });
  text('8 species · 180 seconds of daylight · SPACE to begin', W / 2, 386, 14, '#ffe9b0', 'center');
}

function drawCaught() {
  const c = G.lastCatch;
  if (!c) return;
  panel(268, 104, 424, 330, 0.92);
  text('CAUGHT!', W / 2, 142, 30, '#ffd98a', 'center', 'Georgia, serif', 800);
  drawFish(ctx, c.species, W / 2, 216, 2.1, 1, G.t * 7);
  text(c.species.name, W / 2, 288, 27, '#fff3d6', 'center', 'Georgia, serif', 700);
  text(`${c.kg.toFixed(2)} kg · sells for ${c.value} coins`, W / 2, 320, 17, '#ffe9b0', 'center');
  text(c.species.note, W / 2, 350, 14.5, '#cfe3ec', 'center', 'Georgia, serif', 400);
  const seen = new Set(G.log.map((e) => e.species.id)).size;
  text(`catch #${G.catches} · ${seen} of 8 species in the log · day's worth ${G.earnings} coins`, W / 2, 382, 14, '#f4ead2', 'center');
  text('SPACE — keep fishing', W / 2, 412, 14, 'rgba(244,234,210,0.85)', 'center');
}

function grade() {
  const seen = new Set(G.log.map((e) => e.species.id)).size;
  const score = G.earnings + seen * 15;
  if (score >= 420) return ['Legend of the Lake', score];
  if (score >= 300) return ['Master Angler', score];
  if (score >= 200) return ['Steady Hand', score];
  if (score >= 110) return ['Promising Beginner', score];
  return ['The Fish Send Their Regards', score];
}

function drawLedger() {
  panel(150, 58, 660, 472, 0.94);
  const done = G.state === 'dayend';
  text(done ? 'THE DAY\'S LEDGER' : 'CATCH LOG & TACKLE SHOP', W / 2, 92, 25, '#ffd98a', 'center', 'Georgia, serif', 800);
  // Log column
  text(`Catches (${G.catches}) — worth ${G.earnings} coins`, 186, 128, 15, '#ffe9b0');
  if (G.log.length === 0) text('Nothing yet. The lake is patient; be likewise.', 186, 158, 14, '#cfe3ec');
  G.log.slice(-9).forEach((entry, i) => {
    const y = 156 + i * 30;
    drawFish(ctx, entry.species, 214, y, 0.5, 1, i * 1.7);
    text(entry.species.name, 248, y, 14.5);
    text(`${entry.kg.toFixed(2)} kg`, 354, y, 13.5, '#cfe3ec');
    text(`${entry.value} coins`, 466, y, 14, '#ffe9b0', 'right');
  });
  const seen = new Set(G.log.map((e) => e.species.id));
  text(`Species found ${seen.size}/8`, 186, 442, 14.5, '#ffe9b0');
  SPECIES.forEach((s, i) => {
    drawFish(ctx, s, 196 + i * 34, 472, 0.42, 1, i, seen.has(s.id) ? 1 : 0.22);
  });
  // Shop column
  ctx.strokeStyle = 'rgba(255,214,150,0.3)';
  ctx.beginPath(); ctx.moveTo(486, 116); ctx.lineTo(486, 492); ctx.stroke();
  text(done ? 'Tackle owned' : `Shop — you have ${G.coins} coins`, 516, 128, 15, '#ffe9b0');
  SHOP.forEach((item, i) => {
    const y = 168 + i * 66;
    const cost = shopCost(item);
    text(`${item.key}`, 528, y, 15, '#ffd98a', 'center');
    ctx.strokeStyle = 'rgba(255,214,150,0.5)';
    roundRect(516, y - 13, 24, 26, 5); ctx.stroke();
    text(item.name, 552, y - 8, 15.5);
    text(item.desc, 552, y + 12, 12.5, '#cfe3ec');
    text(`lv ${G.levels[item.id]}`, 778, y - 8, 13, '#cfe3ec', 'right');
    if (!done) text(`${cost} coins`, 778, y + 12, 14, G.coins >= cost ? '#ffe9b0' : '#ff9d8a', 'right');
  });
  if (done) {
    const [title, score] = grade();
    text(`${title} · score ${score}`, W / 2, 502, 17, '#ffd98a', 'center', 'Georgia, serif', 700);
  } else {
    text('Number keys buy · L closes · the clock waits while you shop', W / 2, 502, 13.5, 'rgba(244,234,210,0.85)', 'center');
  }
}

function render() {
  ctx.save();
  if (G.shake > 0) ctx.translate((rng() - 0.5) * 7, (rng() - 0.5) * 7);
  drawScene();
  drawDockAndAngler();
  drawTackle();
  ctx.restore();
  drawHud();
  if (G.state === 'title') drawTitle();
  if (G.state === 'caught') drawCaught();
  if (G.ledger) drawLedger();
}

// ---- screenshot scenes ---------------------------------------------------
// ?shot=reel|dawn|catch|ledger&seed=N freezes a representative moment so the
// entry screenshots are real renders of this code.
function setupShot(name) {
  spawnAmbient();
  G.t = 12.4;
  if (name === 'dawn') {
    G.state = 'title';
    G.timeLeft = DAY_SECONDS;
    return;
  }
  G.coins = 86;
  G.earnings = 168;
  G.catches = 4;
  G.log = [
    { species: SPECIES[1], kg: 0.52, value: 11 },
    { species: SPECIES[2], kg: 1.08, value: 37 },
    { species: SPECIES[3], kg: 2.21, value: 57 },
    { species: SPECIES[6], kg: 0.74, value: 63 },
  ];
  G.levels = { rod: 1, line: 1, lure: 1, thermos: 0 };
  if (name === 'reel') {
    G.state = 'reeling';
    G.timeLeft = 112;
    G.hooked = {
      species: SPECIES[4], kg: 2.3, value: 101,
      x: 548, y: SURFACE + 26, dist: 310, tension: 63,
      surgeT: 9, surge: 0.6, surgeDir: -1, wag: 2.2, jumpT: 0.42,
    };
    splash(548, SURFACE, 22, 1.15);
    G.ripples.push({ x: 548, y: SURFACE + 3, r: 30, life: 0.9 });
    toast('Hooked a Lantern Pike! Hold to reel — ease off when tension runs red.', 99);
  } else if (name === 'catch') {
    G.state = 'caught';
    G.timeLeft = 74;
    G.lastCatch = { species: SPECIES[7], kg: 2.64, value: 422 };
    G.log.push(G.lastCatch);
    G.catches = 5;
    G.earnings = 590;
    G.coins = 508;
  } else if (name === 'ledger') {
    G.state = 'ready';
    G.timeLeft = 48;
    G.ledger = true;
  }
}

if (shot) {
  setupShot(shot);
  render();
} else {
  spawnAmbient();
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!G.paused) update(dt);
    render();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
