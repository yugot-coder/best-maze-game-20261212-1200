// Aurelia — maze generation, pathfinding and the seeded random source.
// A maze is a grid of cells; wall[x][y] is true for hedge. Carving uses an
// iterative recursive-backtracker over odd coordinates, then a few extra
// walls are knocked down to make loops (a garden, not a corridor).

export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const LEVELS = [
  { name: 'The Garden', cols: 21, rows: 15, gems: 8, loops: 14, par: 75,
    sky: ['#0d3320', '#071a10'], hedge: '#1e6b3c', hedgeHi: '#3fae62', path: '#e8d9a8', pathAlt: '#dcc98f' },
  { name: 'The Temple', cols: 25, rows: 17, gems: 10, loops: 20, par: 110,
    sky: ['#2a2140', '#120e24'], hedge: '#4b3a75', hedgeHi: '#7a63b8', path: '#e6d7c3', pathAlt: '#d5c2a8' },
  { name: 'The Abyss', cols: 29, rows: 19, gems: 12, loops: 28, par: 150,
    sky: ['#06222e', '#03121a'], hedge: '#0e4a5e', hedgeHi: '#1f87a8', path: '#cfe8dd', pathAlt: '#b7d8c8' },
];

export function generate(level, seed) {
  const { cols, rows } = level;
  const rand = rng(seed);
  const wall = Array.from({ length: cols }, () => Array(rows).fill(true));
  const stack = [[1, 1]];
  wall[1][1] = false;
  const dirs = [[2, 0], [-2, 0], [0, 2], [0, -2]];
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = dirs.filter(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && wall[nx][ny];
    });
    if (!opts.length) { stack.pop(); continue; }
    const [dx, dy] = opts[Math.floor(rand() * opts.length)];
    wall[x + dx / 2][y + dy / 2] = false;
    wall[x + dx][y + dy] = false;
    stack.push([x + dx, y + dy]);
  }
  // Knock down extra hedges so the garden has loops and shortcuts.
  let knocked = 0, guard = 0;
  while (knocked < level.loops && guard++ < 4000) {
    const x = 1 + Math.floor(rand() * (cols - 2));
    const y = 1 + Math.floor(rand() * (rows - 2));
    if (!wall[x][y]) continue;
    const horiz = !wall[x - 1][y] && !wall[x + 1][y];
    const vert = !wall[x][y - 1] && !wall[x][y + 1];
    if (horiz !== vert) { wall[x][y] = false; knocked++; }
  }

  const start = { x: 1, y: 1 };
  const exit = { x: cols - 2, y: rows - 2 };
  const dist = distances(wall, cols, rows, start);
  // The golden key hides at a far dead-end-ish cell, off the direct route.
  let key = start, bestKey = -1;
  for (let x = 1; x < cols - 1; x++) for (let y = 1; y < rows - 1; y++) {
    if (wall[x][y] || (x === exit.x && y === exit.y)) continue;
    const d = dist[x][y] + Math.abs(x - exit.x) + Math.abs(y - exit.y);
    if (d > bestKey && rand() < 0.9) { bestKey = d; key = { x, y }; }
  }
  // Sun-gems scattered on open cells, spread out and away from the start.
  const open = [];
  for (let x = 1; x < cols - 1; x++) for (let y = 1; y < rows - 1; y++) {
    if (!wall[x][y] && dist[x][y] > 5 && !(x === key.x && y === key.y) && !(x === exit.x && y === exit.y)) open.push({ x, y });
  }
  open.sort(() => rand() - 0.5);
  const gems = [];
  for (const c of open) {
    if (gems.length >= level.gems) break;
    if (gems.every(g => Math.abs(g.x - c.x) + Math.abs(g.y - c.y) >= 4)) gems.push({ ...c, taken: false });
  }
  return { wall, cols, rows, start, exit, key, gems, seed };
}

export function distances(wall, cols, rows, from) {
  const dist = Array.from({ length: cols }, () => Array(rows).fill(Infinity));
  const q = [[from.x, from.y]];
  dist[from.x][from.y] = 0;
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || wall[nx][ny] || dist[nx][ny] !== Infinity) continue;
      dist[nx][ny] = dist[x][y] + 1;
      q.push([nx, ny]);
    }
  }
  return dist;
}

/** Shortest path (list of cells, excluding `from`) or null. */
export function findPath(maze, from, to) {
  const { wall, cols, rows } = maze;
  if (wall[to.x]?.[to.y]) return null;
  const prev = new Map();
  const q = [[from.x, from.y]];
  prev.set(from.x + ',' + from.y, null);
  for (let i = 0; i < q.length; i++) {
    const [x, y] = q[i];
    if (x === to.x && y === to.y) {
      const path = [];
      let cur = [x, y];
      while (cur && !(cur[0] === from.x && cur[1] === from.y)) {
        path.unshift({ x: cur[0], y: cur[1] });
        cur = prev.get(cur[0] + ',' + cur[1]);
      }
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = nx + ',' + ny;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || wall[nx][ny] || prev.has(k)) continue;
      prev.set(k, [x, y]);
      q.push([nx, ny]);
    }
  }
  return null;
}
