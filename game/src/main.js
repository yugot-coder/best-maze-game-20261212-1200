// Aurelia — The Gilded Labyrinth. Game state, input, the run loop and the
// staged screenshot scenes (?shot=menu|start|deep|win), which play the real
// rules forward with an autopilot and freeze, so every shot is a genuine
// render of this code.
import { LEVELS, generate, findPath } from './maze.js';
import { draw, cellAt, fmtTime } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const SPEED = 7.5; // cells per second

let g = null;         // current run
let screen = 'menu';  // menu | play | win
let chosenLevel = 0;
let keys = {};
let lastTs = 0, clock = 0;

function bestFor(level) {
  try { return JSON.parse(localStorage.getItem('aurelia-best-' + level)); } catch { return null; }
}

function newRun(level, seed) {
  const maze = generate(LEVELS[level], seed);
  const seen = Array.from({ length: maze.cols }, () => Array(maze.rows).fill(false));
  g = {
    level, maze, seen, seenCount: 0,
    px: maze.start.x, py: maze.start.y, face: 1, moving: false,
    queue: [], trail: [], particles: [],
    time: 0, steps: 0, score: 0, gemsGot: 0, hasKey: false,
    hintPath: null, hintUntil: 0, message: '', messageUntil: 0,
    paused: false, won: false, best: bestFor(level), lastCell: { ...maze.start },
  };
  reveal();
  return g;
}

function reveal() {
  const cx = Math.round(g.px), cy = Math.round(g.py), R = 3;
  for (let x = Math.max(0, cx - R); x <= Math.min(g.maze.cols - 1, cx + R); x++)
    for (let y = Math.max(0, cy - R); y <= Math.min(g.maze.rows - 1, cy + R); y++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= R * R + 1 && !g.seen[x][y]) { g.seen[x][y] = true; g.seenCount++; }
    }
}

function say(text, secs = 3.2) { g.message = text; g.messageUntil = clock + secs; }

function burst(x, y, color, n = 16) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 2.2;
    g.particles.push({ x: x + .5, y: y + .5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - .6,
                       life: 1, r: 2 + Math.random() * 3, color });
  }
}

function arrive(cell) {
  g.steps++;
  g.trail.push({ ...cell });
  if (g.trail.length > 90) g.trail.shift();
  reveal();
  const gem = g.maze.gems.find(m => !m.taken && m.x === cell.x && m.y === cell.y);
  if (gem) {
    gem.taken = true; g.gemsGot++; g.score += 250;
    burst(cell.x, cell.y, '#6ee6ff'); sfx.gem(g.gemsGot);
    say(`◆ Sun-gem claimed!  ${g.gemsGot} of ${g.maze.gems.length}  (+250)`);
  }
  if (!g.hasKey && cell.x === g.maze.key.x && cell.y === g.maze.key.y) {
    g.hasKey = true; g.score += 500;
    burst(cell.x, cell.y, '#ffd75e', 26); sfx.key();
    say('🗝 The golden key is yours — the EXIT gate is open!  (+500)', 4);
  }
  if (cell.x === g.maze.exit.x && cell.y === g.maze.exit.y) {
    if (g.hasKey) win();
    else { sfx.locked(); say('🔒 The gate is locked — find the golden key first!'); }
  }
}

function win() {
  g.won = true;
  const par = LEVELS[g.level].par;
  const timeBonus = Math.max(0, Math.round((par * 2 - g.time) * 10));
  g.score += 1000 + timeBonus;
  burst(g.maze.exit.x, g.maze.exit.y, '#ffe98a', 42);
  sfx.win();
  const stars = g.time <= par ? 3 : g.time <= par * 1.7 ? 2 : 1;
  const prev = bestFor(g.level);
  if (!prev || g.score > prev.score) {
    try { localStorage.setItem('aurelia-best-' + g.level, JSON.stringify({ time: g.time, score: g.score })); } catch {}
  }
  $('winStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('winStats').innerHTML =
    `<span class="big">${g.score.toLocaleString()} points</span><br>` +
    `⏱ ${fmtTime(g.time)} &nbsp;·&nbsp; 👣 ${g.steps} steps &nbsp;·&nbsp; ◆ ${g.gemsGot}/${g.maze.gems.length} sun-gems<br>` +
    `${LEVELS[g.level].name} escaped — time bonus +${timeBonus}`;
  screen = 'win';
  setTimeout(() => { $('win').hidden = false; }, shot ? 0 : 650);
}

function tryStep(dx, dy) {
  const cx = Math.round(g.px), cy = Math.round(g.py);
  const nx = cx + dx, ny = cy + dy;
  if (g.maze.wall[nx]?.[ny] !== false) { sfx.bump(); return; }
  g.queue = [{ x: nx, y: ny }];
  if (dx) g.face = dx;
}

function walkTo(cell) {
  const path = findPath(g.maze, { x: Math.round(g.px), y: Math.round(g.py) }, cell);
  if (path && path.length) { g.queue = path; say('', 0); }
}

function hint() {
  const from = { x: Math.round(g.px), y: Math.round(g.py) };
  const target = g.hasKey ? g.maze.exit : g.maze.key;
  const path = findPath(g.maze, from, target);
  if (!path) return;
  g.hintPath = path.slice(0, 26);
  g.hintUntil = clock + 4;
  g.score = Math.max(0, g.score - 150);
  sfx.hint();
  say(g.hasKey ? '✦ The fireflies light the way to the gate  (−150)' : '✦ The fireflies drift toward the key  (−150)');
}

function update(dt) {
  if (screen !== 'play' || g.paused || g.won) return;
  g.time += dt;
  // held keys queue one step at a time (smooth, cell-locked walking)
  if (!g.queue.length) {
    if (keys.left) tryStep(-1, 0);
    else if (keys.right) tryStep(1, 0);
    else if (keys.up) tryStep(0, -1);
    else if (keys.down) tryStep(0, 1);
  }
  g.moving = g.queue.length > 0;
  let budget = SPEED * dt;
  while (budget > 0 && g.queue.length) {
    const t = g.queue[0];
    const dx = t.x - g.px, dy = t.y - g.py;
    const d = Math.hypot(dx, dy);
    if (dx) g.face = Math.sign(dx);
    if (d <= budget) {
      g.px = t.x; g.py = t.y; budget -= d;
      g.queue.shift();
      sfx.step();
      arrive(t);
      if (g.won) break;
    } else {
      g.px += dx / d * budget; g.py += dy / d * budget;
      budget = 0;
      reveal();
    }
  }
  for (const p of g.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.4 * dt; p.life -= dt * 1.1; }
  g.particles = g.particles.filter(p => p.life > 0);
}

function frame(ts) {
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0);
  lastTs = ts;
  if (!shot) clock += dt;
  update(dt);
  draw(ctx, g, clock);
  requestAnimationFrame(frame);
}

function start(level, seed = (Date.now() % 100000) + 1) {
  chosenLevel = level;
  newRun(level, seed);
  screen = 'play';
  $('menu').hidden = true; $('win').hidden = true;
  say('Find the 🗝 golden key, gather ◆ sun-gems, escape through the gate!', 4);
  sfx.start();
}

// ---- input ----
const KEYMAP = { arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
                 arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down' };
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (KEYMAP[k]) { keys[KEYMAP[k]] = true; e.preventDefault(); }
  if (screen === 'menu' && (k === 'enter' || k === ' ')) start(chosenLevel);
  else if (screen === 'play') {
    if (k === 'h') hint();
    if (k === 'r') start(g.level);
    if (k === 'p') g.paused = !g.paused;
    if (k === 'm') { setMuted(!isMuted()); say(isMuted() ? '🔇 Sound off' : '🔊 Sound on', 1.6); }
    if (k === 'escape') { screen = 'menu'; $('menu').hidden = false; }
  }
});
addEventListener('keyup', e => { const k = KEYMAP[e.key.toLowerCase()]; if (k) keys[k] = false; });
cv.addEventListener('pointerdown', e => {
  if (screen !== 'play' || g.paused) return;
  const r = cv.getBoundingClientRect();
  const cell = cellAt(g.maze, (e.clientX - r.left) * 1280 / r.width, (e.clientY - r.top) * 800 / r.height);
  if (cell) walkTo(cell);
});
$('levels').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  chosenLevel = +b.dataset.level;
  document.querySelectorAll('#levels button').forEach(x => x.classList.toggle('on', x === b));
  newRun(chosenLevel, 7); // preview the chosen labyrinth behind the menu
});
$('startBtn').onclick = () => start(chosenLevel);
$('againBtn').onclick = () => start(g.level);
$('menuBtn').onclick = () => { screen = 'menu'; $('win').hidden = true; $('menu').hidden = false; newRun(chosenLevel, 7); };
$('nextBtn').onclick = () => start((g.level + 1) % 3);

// ---- staged screenshot scenes: autopilot plays the real rules, then freezes ----
function autopilot(targets, maxSteps) {
  // Walk target to target through findPath/arrive, exactly as a player would,
  // advancing the run clock by the walking time. Stops after maxSteps cells.
  let walked = 0;
  for (const target of targets) {
    const path = findPath(g.maze, { x: Math.round(g.px), y: Math.round(g.py) }, target);
    if (!path) continue;
    for (const cell of path) {
      if (walked >= maxSteps || g.won) return;
      if (cell.x !== Math.round(g.px)) g.face = Math.sign(cell.x - g.px);
      g.px = cell.x; g.py = cell.y; walked++;
      g.time += 1 / 2.4; // a human walking pace, for honest shot clocks
      arrive(cell);
    }
  }
}

function stageShot() {
  clock = 12.4; // fixed, pretty phase for glows and fireflies
  if (shot === 'menu') {
    newRun(0, 7);
    screen = 'menu';
    autopilot([g.maze.gems[0], g.maze.key], 32); // explored garden behind the title
    g.message = '';
  } else if (shot === 'start') {
    start(0, 7);
    autopilot([g.maze.gems[0]], 9);
    say('Find the 🗝 golden key, gather ◆ sun-gems, escape through the gate!', 99);
  } else if (shot === 'deep') {
    start(0, 7);
    const near = [...g.maze.gems].sort((a, b) => (a.x + a.y) - (b.x + b.y));
    autopilot([near[0], near[1], g.maze.key], 400);
    autopilot([g.maze.exit], 14); // key in hand, heading for the open gate
    hint(); g.score += 150;      // show the firefly hint trail in the shot
    say('🗝 Key claimed — follow the fireflies to the EXIT gate!', 99);
  } else if (shot === 'win') {
    start(0, 7);
    const near = [...g.maze.gems].sort((a, b) => (a.x + a.y) - (b.x + b.y));
    autopilot([near[0], near[1], near[2], g.maze.key, g.maze.exit], 9999);
    g.particles = [];
    $('win').hidden = false;
  }
  draw(ctx, g, clock);
}

newRun(0, 7);
if (shot) stageShot();
requestAnimationFrame(frame);
