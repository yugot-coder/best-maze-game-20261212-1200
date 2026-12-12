// Aurelia — all art is drawn in code on one 1280x800 canvas: the hedge maze
// with lantern light and fog-of-war on the left, and a sidebar with the
// filling-in map, the timed/counted run stats and the legend on the right.
import { LEVELS } from './maze.js';

export const W = 1280, H = 800;
const BOARD = { x: 26, y: 26, w: 872, h: 748 };
const SIDE = { x: 922, w: 332 };

export function boardGeom(maze) {
  const cell = Math.floor(Math.min(BOARD.w / maze.cols, BOARD.h / maze.rows));
  return { cell, ox: BOARD.x + (BOARD.w - cell * maze.cols) / 2, oy: BOARD.y + (BOARD.h - cell * maze.rows) / 2 };
}
export function cellAt(maze, px, py) {
  const { cell, ox, oy } = boardGeom(maze);
  const x = Math.floor((px - ox) / cell), y = Math.floor((py - oy) / cell);
  return x >= 0 && y >= 0 && x < maze.cols && y < maze.rows ? { x, y } : null;
}

const hash = (x, y, s = 0) => {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) >>> 0;
  h = (h ^ (h >> 13)) >>> 0; h = Math.imul(h, 1274126177) >>> 0;
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
};

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return m + ':' + String(s).padStart(2, '0') + '.' + Math.floor((sec % 1) * 10);
}

function drawBoard(ctx, g, now) {
  const { maze } = g, lvl = LEVELS[g.level];
  const { cell, ox, oy } = boardGeom(maze);
  // golden frame
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 24;
  rr(ctx, ox - 10, oy - 10, cell * maze.cols + 20, cell * maze.rows + 20, 16);
  ctx.fillStyle = '#2a1f08'; ctx.fill();
  ctx.restore();
  rr(ctx, ox - 10, oy - 10, cell * maze.cols + 20, cell * maze.rows + 20, 16);
  ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 2.5; ctx.stroke();

  for (let x = 0; x < maze.cols; x++) for (let y = 0; y < maze.rows; y++) {
    const px = ox + x * cell, py = oy + y * cell;
    if (!maze.wall[x][y]) {
      ctx.fillStyle = (x + y) % 2 ? lvl.path : lvl.pathAlt;
      ctx.fillRect(px, py, cell, cell);
      // worn stone speckle
      ctx.fillStyle = 'rgba(120,90,40,.18)';
      for (let i = 0; i < 3; i++) ctx.fillRect(px + hash(x, y, i) * cell, py + hash(y, x, i + 7) * cell, 3, 2);
    } else {
      const grad = ctx.createLinearGradient(px, py, px, py + cell);
      grad.addColorStop(0, lvl.hedgeHi); grad.addColorStop(0.45, lvl.hedge); grad.addColorStop(1, '#0a2e18');
      ctx.fillStyle = grad;
      rr(ctx, px + 1, py + 1, cell - 2, cell - 2, Math.min(11, cell / 3)); ctx.fill();
      // leafy blobs + occasional gold blossom
      for (let i = 0; i < 4; i++) {
        const bx = px + 5 + hash(x, y, i + 20) * (cell - 10), by = py + 5 + hash(y, x, i + 30) * (cell - 10);
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.16)';
        ctx.beginPath(); ctx.arc(bx, by, cell * 0.16, 0, 7); ctx.fill();
      }
      if (hash(x, y, 99) > 0.82) {
        ctx.fillStyle = '#ffd75e';
        ctx.beginPath(); ctx.arc(px + cell * (0.3 + hash(x, y, 5) * 0.4), py + cell * 0.35, 2.6, 0, 7); ctx.fill();
      }
    }
  }

  // breadcrumb trail
  ctx.fillStyle = 'rgba(255,240,190,.55)';
  for (const c of g.trail) { ctx.beginPath(); ctx.arc(ox + (c.x + .5) * cell, oy + (c.y + .5) * cell, 3, 0, 7); ctx.fill(); }

  drawExit(ctx, g, ox, oy, cell, now);
  if (!g.hasKey) drawKey(ctx, ox + (maze.key.x + .5) * cell, oy + (maze.key.y + .5) * cell, cell, now);
  for (const gem of maze.gems) if (!gem.taken)
    drawGem(ctx, ox + (gem.x + .5) * cell, oy + (gem.y + .5) * cell, cell, now + gem.x);

  // fog-of-war: unexplored cells are dimmed (the maze still reads), explored shine
  for (let x = 0; x < maze.cols; x++) for (let y = 0; y < maze.rows; y++) {
    if (!g.seen[x][y]) { ctx.fillStyle = 'rgba(4,18,10,.58)'; ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell); }
  }
  // hint path (dotted gold)
  if (g.hintPath && now < g.hintUntil) {
    ctx.fillStyle = 'rgba(255,190,40,.95)';
    for (const c of g.hintPath) {
      ctx.beginPath();
      ctx.arc(ox + (c.x + .5) * cell, oy + (c.y + .5) * cell, 4.5 + Math.sin(now * 6) * 1.2, 0, 7);
      ctx.fill();
    }
  }
  // lantern glow around the keeper
  const px = ox + (g.px + .5) * cell, py = oy + (g.py + .5) * cell;
  const glow = ctx.createRadialGradient(px, py, 8, px, py, cell * 3.4);
  glow.addColorStop(0, 'rgba(255,214,110,.38)'); glow.addColorStop(1, 'rgba(255,214,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - cell * 3.4, py - cell * 3.4, cell * 6.8, cell * 6.8);

  drawKeeper(ctx, px, py, cell, g, now);

  // particles + fireflies
  for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(ox + p.x * cell, oy + p.y * cell, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const fx = ox + ((hash(i, 3) * maze.cols + Math.sin(now * .4 + i * 2.1) * .8 + maze.cols) % maze.cols) * cell;
    const fy = oy + ((hash(i, 8) * maze.rows + Math.cos(now * .33 + i * 1.7) * .8 + maze.rows) % maze.rows) * cell;
    ctx.globalAlpha = .35 + .6 * Math.abs(Math.sin(now * 1.6 + i));
    ctx.fillStyle = '#ffe98a';
    ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawExit(ctx, g, ox, oy, cell, now) {
  const { exit } = g.maze;
  const cx = ox + (exit.x + .5) * cell, cy = oy + (exit.y + .5) * cell;
  const pulse = 1 + Math.sin(now * 3.2) * 0.08;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.7);
  glow.addColorStop(0, g.hasKey ? 'rgba(255,220,120,.95)' : 'rgba(150,200,255,.55)');
  glow.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = glow; ctx.fillRect(cx - cell * 1.7, cy - cell * 1.7, cell * 3.4, cell * 3.4);
  // stone arch + door
  ctx.save(); ctx.translate(cx, cy); ctx.scale(pulse, pulse);
  ctx.fillStyle = g.hasKey ? '#8a5a12' : '#3c4a55';
  rr(ctx, -cell * .34, -cell * .42, cell * .68, cell * .84, cell * .3); ctx.fill();
  ctx.fillStyle = g.hasKey ? '#ffdf8a' : '#9fc6e8';
  rr(ctx, -cell * .24, -cell * .33, cell * .48, cell * .75, cell * .22); ctx.fill();
  ctx.fillStyle = '#5a3c08';
  ctx.beginPath(); ctx.arc(cell * .13, 0, 3.2, 0, 7); ctx.fill();
  ctx.restore();
  ctx.font = `bold ${Math.max(11, cell * .3)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff3c4'; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 3;
  const label = g.hasKey ? 'EXIT ✦ OPEN' : 'EXIT 🔒';
  ctx.strokeText(label, cx, cy - cell * .58); ctx.fillText(label, cx, cy - cell * .58);
}

function drawKey(ctx, cx, cy, cell, now) {
  const bob = Math.sin(now * 2.6) * 3;
  const glow = ctx.createRadialGradient(cx, cy + bob, 2, cx, cy + bob, cell * .9);
  glow.addColorStop(0, 'rgba(255,215,94,.85)'); glow.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = glow; ctx.fillRect(cx - cell, cy - cell, cell * 2, cell * 2);
  ctx.save(); ctx.translate(cx, cy + bob); ctx.rotate(-0.6);
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = Math.max(3, cell * .1); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-cell * .16, 0, cell * .17, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(cell * .36, 0);
  ctx.moveTo(cell * .24, 0); ctx.lineTo(cell * .24, cell * .16);
  ctx.moveTo(cell * .36, 0); ctx.lineTo(cell * .36, cell * .2); ctx.stroke();
  ctx.restore();
}

function drawGem(ctx, cx, cy, cell, t) {
  const bob = Math.sin(t * 2.4) * 2.5, s = cell * .21;
  const glow = ctx.createRadialGradient(cx, cy + bob, 1, cx, cy + bob, cell * .62);
  glow.addColorStop(0, 'rgba(110,230,255,.75)'); glow.addColorStop(1, 'rgba(110,230,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(cx - cell * .7, cy - cell * .7, cell * 1.4, cell * 1.4);
  ctx.save(); ctx.translate(cx, cy + bob);
  ctx.fillStyle = '#37c8e8';
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * .75, 0); ctx.lineTo(0, s); ctx.lineTo(-s * .75, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * .38, -s * .1); ctx.lineTo(0, s * .25); ctx.lineTo(-s * .38, -s * .1); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawKeeper(ctx, px, py, cell, g, now) {
  const bob = g.moving ? Math.abs(Math.sin(now * 14)) * 2.5 : Math.sin(now * 2) * 1;
  ctx.save(); ctx.translate(px, py - bob);
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(0, cell * .34 + bob, cell * .3, cell * .1, 0, 0, 7); ctx.fill();
  // cloak
  const cloak = ctx.createLinearGradient(0, -cell * .4, 0, cell * .4);
  cloak.addColorStop(0, '#b8324a'); cloak.addColorStop(1, '#6e1226');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -cell * .42);
  ctx.quadraticCurveTo(cell * .36, -cell * .1, cell * .3, cell * .38);
  ctx.quadraticCurveTo(0, cell * .48, -cell * .3, cell * .38);
  ctx.quadraticCurveTo(-cell * .36, -cell * .1, 0, -cell * .42);
  ctx.fill();
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 2; ctx.stroke();
  // hood + face
  ctx.fillStyle = '#8e1f38';
  ctx.beginPath(); ctx.arc(0, -cell * .22, cell * .21, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd9b0';
  ctx.beginPath(); ctx.arc(g.face * cell * .05, -cell * .2, cell * .13, 0, 7); ctx.fill();
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath(); ctx.arc(g.face * cell * .09, -cell * .21, 1.9, 0, 7); ctx.fill();
  // lantern in hand
  const lx = g.face * cell * .34, ly = cell * .08;
  const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, cell * .55);
  lg.addColorStop(0, 'rgba(255,230,150,.95)'); lg.addColorStop(1, 'rgba(255,230,150,0)');
  ctx.fillStyle = lg; ctx.fillRect(lx - cell * .55, ly - cell * .55, cell * 1.1, cell * 1.1);
  ctx.fillStyle = '#3a2a08'; rr(ctx, lx - 5, ly - 7, 10, 14, 3); ctx.fill();
  ctx.fillStyle = '#ffe98a'; rr(ctx, lx - 3, ly - 4, 6, 8, 2); ctx.fill();
  ctx.restore();
}

function statBox(ctx, x, y, w, label, value, color = '#ffe9a8') {
  rr(ctx, x, y, w, 58, 10);
  ctx.fillStyle = 'rgba(0,0,0,.38)'; ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,.45)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a9cbb2'; ctx.font = '12px Georgia, serif';
  ctx.fillText(label, x + w / 2, y + 19);
  ctx.fillStyle = color; ctx.font = 'bold 25px Georgia, serif';
  ctx.fillText(value, x + w / 2, y + 47);
}

function drawSidebar(ctx, g, now) {
  const lvl = LEVELS[g.level], x = SIDE.x, w = SIDE.w;
  rr(ctx, x, 26, w, 748, 16);
  ctx.fillStyle = 'rgba(5,22,13,.82)'; ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,.55)'; ctx.lineWidth = 2; ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#d4af37'; ctx.font = '13px Georgia, serif';
  ctx.fillText('✦  T H E   G I L D E D   L A B Y R I N T H  ✦', x + w / 2, 58);
  ctx.fillStyle = '#ffe9a8'; ctx.font = '44px Georgia, serif';
  ctx.fillText('AURELIA', x + w / 2, 102);
  ctx.fillStyle = '#bfe3c8'; ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText(`${lvl.name} · level ${g.level + 1} of 3`, x + w / 2, 128);

  // objective banner
  rr(ctx, x + 16, 142, w - 32, 46, 10);
  ctx.fillStyle = g.hasKey ? 'rgba(212,175,55,.28)' : 'rgba(55,200,232,.16)'; ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,.6)'; ctx.stroke();
  ctx.fillStyle = '#fff3c4'; ctx.font = 'bold 16.5px Georgia, serif';
  ctx.fillText(g.hasKey ? '🗝  Key claimed — reach the EXIT gate!' : '🗝  Find the golden key, then escape', x + w / 2, 170);

  const bw = (w - 44) / 2;
  statBox(ctx, x + 16, 200, bw, '⏱  TIME', fmtTime(g.time));
  statBox(ctx, x + 28 + bw, 200, bw, '★  SCORE', String(g.score));
  statBox(ctx, x + 16, 268, bw, '👣  STEPS', String(g.steps));
  statBox(ctx, x + 28 + bw, 268, bw, '◆  SUN-GEMS', `${g.gemsGot} / ${g.maze.gems.length}`, '#8fe8ff');

  // progress: explored %
  const pct = Math.round(100 * g.seenCount / (g.maze.cols * g.maze.rows));
  ctx.textAlign = 'left'; ctx.fillStyle = '#a9cbb2'; ctx.font = '13px Georgia, serif';
  ctx.fillText(`MAP EXPLORED  ${pct}%`, x + 18, 356);
  rr(ctx, x + 16, 364, w - 32, 12, 6); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fill();
  rr(ctx, x + 16, 364, (w - 32) * pct / 100, 12, 6); ctx.fillStyle = '#d4af37'; ctx.fill();

  drawMinimap(ctx, g, x + 16, 388, w - 32, 196);

  ctx.textAlign = 'left'; ctx.font = '15px Georgia, serif'; ctx.fillStyle = '#e8dcb4';
  const lines = [
    ['◆', '#37c8e8', 'sun-gem  +250'],
    ['🗝', '#ffd75e', 'golden key unlocks the gate'],
    ['✦', '#ffe9a8', 'exit gate — escape to win'],
  ];
  lines.forEach(([icon, color, text], i) => {
    ctx.fillStyle = color; ctx.fillText(icon, x + 22, 618 + i * 26);
    ctx.fillStyle = '#e8dcb4'; ctx.fillText(text, x + 52, 618 + i * 26);
  });
  ctx.fillStyle = '#8fb89c'; ctx.font = '13.5px Georgia, serif';
  ctx.fillText('WASD / arrows walk · click a path to go there', x + 22, 706);
  ctx.fillText('H hint (−150) · R restart · P pause · M mute', x + 22, 728);
  if (g.best) { ctx.fillStyle = '#d4af37'; ctx.fillText(`Best ${lvl.name}: ${fmtTime(g.best.time)} · ${g.best.score} pts`, x + 22, 752); }

  if (g.message && now < g.messageUntil) {
    ctx.textAlign = 'center';
    rr(ctx, 250, 716, 680, 52, 26);
    ctx.fillStyle = 'rgba(10,30,18,.92)'; ctx.fill();
    ctx.strokeStyle = '#d4af37'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#fff3c4'; ctx.font = 'bold 20px Georgia, serif';
    ctx.fillText(g.message, 590, 749);
  }
  if (g.paused) {
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(3,13,7,.55)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffe9a8'; ctx.font = '52px Georgia, serif';
    ctx.fillText('❚❚  Paused', W / 2, H / 2);
  }
}

function drawMinimap(ctx, g, x, y, w, h) {
  const { maze } = g, lvl = LEVELS[g.level];
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fill();
  ctx.strokeStyle = 'rgba(212,175,55,.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.textAlign = 'left'; ctx.fillStyle = '#a9cbb2'; ctx.font = '12px Georgia, serif';
  ctx.fillText('YOUR MAP — FILLS AS YOU EXPLORE', x + 10, y + 18);
  const cw = (w - 16) / maze.cols, ch = (h - 34) / maze.rows, c = Math.min(cw, ch);
  const ox = x + (w - c * maze.cols) / 2, oy = y + 26 + (h - 34 - c * maze.rows) / 2;
  for (let i = 0; i < maze.cols; i++) for (let j = 0; j < maze.rows; j++) {
    if (!g.seen[i][j]) continue;
    ctx.fillStyle = maze.wall[i][j] ? lvl.hedge : lvl.path;
    ctx.fillRect(ox + i * c, oy + j * c, c - .5, c - .5);
  }
  const dot = (cell, color, r = 4) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cell.x + .5) * c, oy + (cell.y + .5) * c, r, 0, 7); ctx.fill();
  };
  for (const gem of maze.gems) if (!gem.taken && g.seen[gem.x][gem.y]) dot(gem, '#37c8e8', 3);
  if (!g.hasKey && g.seen[maze.key.x][maze.key.y]) dot(maze.key, '#ffd75e', 4.5);
  if (g.seen[maze.exit.x][maze.exit.y]) dot(maze.exit, '#ffdf8a', 5);
  dot({ x: Math.round(g.px), y: Math.round(g.py) }, '#ff5470', 5);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(ox + (Math.round(g.px) + .5) * c, oy + (Math.round(g.py) + .5) * c, 5, 0, 7); ctx.stroke();
}

export function draw(ctx, g, now) {
  const lvl = LEVELS[g.level];
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, lvl.sky[0]); bg.addColorStop(1, lvl.sky[1]);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // drifting mist bands
  ctx.fillStyle = 'rgba(255,255,255,.035)';
  for (let i = 0; i < 4; i++) {
    const yy = 90 + i * 190 + Math.sin(now * .25 + i * 2) * 14;
    ctx.beginPath(); ctx.ellipse(460 + Math.sin(now * .12 + i) * 60, yy, 520, 34, 0, 0, 7); ctx.fill();
  }
  drawBoard(ctx, g, now);
  drawSidebar(ctx, g, now);
}
