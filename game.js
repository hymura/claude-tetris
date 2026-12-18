'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#90caf9', // J - azul pálido
  '#ffb74d', // L - orange
  '#b0bec5', // N - tuerca (gris metálico)
  '#ffffff', // P - power-up (solo marcador: se dibuja con drawPowerBlock y nunca queda en el tablero)
];

// Índice de la pieza "T" (para detectar T-spins)
const T_PIECE = 3;
// Índice de la pieza "tuerca": anillo 3×3 con el centro vacío (pieza reto)
const NUT = 8;
// Índice de celda de los power-ups: está en COLORS pero NO en PIECES,
// así randomPiece() nunca lo sortea.
const POWER_CELL = 9;

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
  [[8,8,8],[8,0,8],[8,8,8]],                  // N (tuerca)
];

const LINE_SCORES = [0, 100, 300, 500, 800];
// Puntos de T-spin según líneas eliminadas (0, 1, 2 o 3)
const TSPIN_SCORES = [400, 800, 1200, 1600];
const LINE_NAMES = ['', 'SINGLE', 'DOUBLE', 'TRIPLE', 'TETRIS'];
const B2B_MULTIPLIER = 1.5;
const PERFECT_CLEAR_BONUS = 2000;

// Power-ups: aparece uno cada POWER_EVERY líneas
const POWER_EVERY = 5;
const FREEZE_MS = 5000;
const POWER_CELL_POINTS = 10; // puntos por bloque destruido con un power-up
// '︎' pide la variante de texto (no emoji a color) del glifo
const POWERUPS = {
  bomb:    { name: 'BOMBA',    icon: '✸',       color: '#ff7043' },
  ray:     { name: 'RAYO',     icon: '⚡︎', color: '#fff176' },
  tint:    { name: 'TINTE',    icon: '◐',       color: '#f06292' },
  gravity: { name: 'GRAVEDAD', icon: '▼',       color: '#9fa8da' },
  freeze:  { name: 'CONGELAR', icon: '❄︎', color: '#80deea' },
};
const POWER_TYPES = Object.keys(POWERUPS);

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const comboEl = document.getElementById('combo');
const powerEl = document.getElementById('power');
const soundStateEl = document.getElementById('sound-state');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeToggle = document.getElementById('theme-toggle');
const themeLabel = document.getElementById('theme-label');

const THEME_KEY = 'tetris-theme';
const MUTED_KEY = 'tetris-muted';
let gridColor = '#22222e';
let ghostAlpha = 0.2;

function readThemeColors() {
  const styles = getComputedStyle(document.documentElement);
  gridColor = styles.getPropertyValue('--grid').trim() || gridColor;
  ghostAlpha = parseFloat(styles.getPropertyValue('--ghost-alpha')) || ghostAlpha;
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isLight = theme === 'light';
  themeToggle.setAttribute('aria-checked', String(isLight));
  themeToggle.setAttribute('aria-label', isLight ? 'Activar modo oscuro' : 'Activar modo claro');
  themeLabel.textContent = isLight ? 'Claro' : 'Oscuro';
  readThemeColors();
  // Redibujar para que el cambio se vea también con el juego en pausa o terminado
  if (current) { draw(); drawNext(); }
}

function loadTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === 'light' ? 'light' : 'dark';
  } catch (e) {
    return 'dark';
  }
}

function toggleTheme() {
  const theme = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(theme);
  try { localStorage.setItem(THEME_KEY, theme); } catch (e) { /* sin persistencia */ }
}

// ---- Sonido (Web Audio, sintetizado, sin archivos) ----
let audioCtx = null;
let muted = loadMuted();

function loadMuted() {
  try { return localStorage.getItem(MUTED_KEY) === '1'; } catch (e) { return false; }
}

// El AudioContext solo puede arrancar tras un gesto del usuario (política de autoplay)
function ensureAudio() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
}

function playTone(freq, ms, type = 'square', delay = 0, vol = 0.06) {
  if (muted || !audioCtx) return;
  const t = audioCtx.currentTime + delay / 1000;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  osc.connect(gain).connect(audioCtx.destination);
  osc.start(t);
  osc.stop(t + ms / 1000);
}

function playArpeggio(freqs, step, type) {
  freqs.forEach((f, i) => playTone(f, step * 1.6, type, i * step));
}

const sfx = {
  clear: n => playTone(392 + n * 60, 140, 'square'),
  // El tono sube un tono entero por cada eslabón del combo
  combo: c => playArpeggio([523, 659].map(f => f * Math.pow(2, Math.min(c, 10) * 2 / 12)), 70, 'square'),
  big: () => playArpeggio([523, 659, 784, 1047], 70, 'square'),
  perfect: () => playArpeggio([523, 659, 784, 1047, 1319, 1568], 80, 'triangle'),
  bomb: () => { playTone(140, 350, 'sawtooth', 0, 0.09); playTone(70, 400, 'square', 40, 0.07); },
  ray: () => playArpeggio([1568, 1319, 1047, 784], 40, 'sawtooth'),
  tint: () => playArpeggio([440, 554, 659, 880], 60, 'triangle'),
  gravity: () => playArpeggio([523, 392, 330, 262], 70, 'triangle'),
  freeze: () => playArpeggio([1760, 2093, 2637], 60, 'sine'),
};

function toggleMute() {
  muted = !muted;
  try { localStorage.setItem(MUTED_KEY, muted ? '1' : '0'); } catch (e) { /* sin persistencia */ }
  updateSoundState();
}

function updateSoundState() {
  soundStateEl.textContent = muted ? '(off)' : '(on)';
}

// ---- Estado del juego ----
let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
// Combos y bonus
let combo, b2b, lastMoveRotate;
// Power-ups
let nextPowerAt, pendingPower, freezeMs;
// Efectos visuales
let popups, flashes;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * (PIECES.length - 1)) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function powerPiece() {
  const power = POWER_TYPES[Math.floor(Math.random() * POWER_TYPES.length)];
  return { type: POWER_CELL, power, shape: [[POWER_CELL]], x: Math.floor(COLS / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      lastMoveRotate = true;
      return;
    }
  }
}

function moveHorizontal(dir) {
  if (!collide(current.shape, current.x + dir, current.y)) {
    current.x += dir;
    lastMoveRotate = false;
  }
}

// T-spin: la T se fijó justo tras rotar y al menos 3 de las 4 esquinas
// de su caja 3×3 están ocupadas (o fuera del tablero)
function isTSpin() {
  if (current.type !== T_PIECE || !lastMoveRotate) return false;
  let filled = 0;
  for (const [r, c] of [[0, 0], [0, 2], [2, 0], [2, 2]]) {
    const x = current.x + c, y = current.y + r;
    if (x < 0 || x >= COLS || y >= ROWS || (y >= 0 && board[y][x])) filled++;
  }
  return filled >= 3;
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

// Elimina las filas completas y devuelve cuántas eran
function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      // Destello en la posición original de la fila (las de arriba ya bajaron `cleared` filas)
      flashes.push({ cells: Array.from({ length: COLS }, (_, x) => [x, r - cleared]), ttl: 250, max: 250 });
      cleared++;
      r++;
    }
  }
  return cleared;
}

// Puntuación con combo, T-spin, Back-to-Back y Perfect Clear
function scoreClear(cleared, tSpin) {
  if (!cleared) {
    combo = -1;
    if (tSpin) {
      score += TSPIN_SCORES[0] * level;
      showPopups([{ text: 'T-SPIN', color: COLORS[T_PIECE] }]);
      sfx.big();
    }
    updateHUD();
    return;
  }

  combo++;
  const difficult = cleared === 4 || tSpin;
  const b2bActive = difficult && b2b;
  b2b = difficult; // una limpieza normal de 1–3 líneas rompe el B2B

  let points = (tSpin ? (TSPIN_SCORES[cleared] || 0) : (LINE_SCORES[cleared] || 0)) * level;
  if (b2bActive) points *= B2B_MULTIPLIER;
  points *= combo + 1;
  const perfect = board.every(row => row.every(v => v === 0));
  if (perfect) points += PERFECT_CLEAR_BONUS * level;
  points = Math.round(points);
  score += points;

  lines += cleared;
  level = Math.floor(lines / 10) + 1;
  dropInterval = Math.max(100, 1000 - (level - 1) * 90);
  while (lines >= nextPowerAt) {
    pendingPower = true;
    nextPowerAt += POWER_EVERY;
  }

  // Textos flotantes
  const msgs = [];
  if (tSpin) msgs.push({ text: `T-SPIN ${LINE_NAMES[cleared]}`, color: COLORS[T_PIECE], size: 24 });
  else if (cleared === 4) msgs.push({ text: 'TETRIS!', color: COLORS[1], size: 26 });
  if (b2bActive) msgs.push({ text: 'B2B ×1.5', color: '#ffb74d' });
  if (combo >= 1) msgs.push({ text: `COMBO x${combo + 1}`, color: '#ffd54f', size: 20 + Math.min(combo, 6) * 2 });
  if (perfect) msgs.push({ text: 'PERFECT CLEAR!', color: '#ffffff', size: 26 });
  msgs.push({ text: `+${points.toLocaleString()}`, color: '#81c784', size: 16 });
  showPopups(msgs);

  // Sonido
  if (perfect) sfx.perfect();
  else if (tSpin || cleared === 4) sfx.big();
  else if (combo >= 1) sfx.combo(combo);
  else sfx.clear(cleared);

  if (perfect || cleared === 4 || tSpin || combo >= 2) shakeBoard();
  updateHUD();
}

// Aplica el efecto del power-up que se fija en (px, py)
function applyPower(power, px, py) {
  const cells = [];
  let destroyed = 0;
  const clearCell = (x, y) => {
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return;
    if (board[y][x]) destroyed++;
    board[y][x] = 0;
    cells.push([x, y]);
  };

  switch (power) {
    case 'bomb':
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          clearCell(px + dx, py + dy);
      break;
    case 'ray':
      for (let x = 0; x < COLS; x++) clearCell(x, py);
      for (let y = 0; y < ROWS; y++) if (y !== py) clearCell(px, y);
      break;
    case 'tint': {
      // Color del bloque sobre el que cae; si cae al suelo, el más abundante
      let color = py + 1 < ROWS ? board[py + 1][px] : 0;
      if (!color) color = mostCommonColor();
      if (color)
        for (let y = 0; y < ROWS; y++)
          for (let x = 0; x < COLS; x++)
            if (board[y][x] === color) clearCell(x, y);
      break;
    }
    case 'gravity':
      // Compacta cada columna hacia abajo
      for (let x = 0; x < COLS; x++) {
        const col = [];
        for (let y = ROWS - 1; y >= 0; y--) if (board[y][x]) col.push(board[y][x]);
        for (let y = ROWS - 1, i = 0; y >= 0; y--, i++) board[y][x] = col[i] || 0;
      }
      break;
    case 'freeze':
      freezeMs = FREEZE_MS;
      break;
  }

  score += destroyed * POWER_CELL_POINTS * level;
  if (cells.length) flashes.push({ cells, ttl: 350, max: 350 });
  const p = POWERUPS[power];
  showPopups([{ text: `${p.name}!`, color: p.color, size: 24 }]);
  sfx[power]();
  if (power === 'bomb' || power === 'ray') shakeBoard();
}

function mostCommonColor() {
  const counts = {};
  let best = 0, bestCount = 0;
  for (const row of board)
    for (const v of row)
      if (v && (counts[v] = (counts[v] || 0) + 1) > bestCount) { best = v; bestCount = counts[v]; }
  return best;
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  if (gy > current.y) lastMoveRotate = false;
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    lastMoveRotate = false;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  if (current.power) {
    applyPower(current.power, current.x, current.y);
    const cleared = clearLines();
    // Un power-up sin líneas no rompe ni suma combo
    if (cleared) scoreClear(cleared, false);
    else updateHUD();
  } else {
    const tSpin = isTSpin();
    merge();
    scoreClear(clearLines(), tSpin);
  }
  lastMoveRotate = false;
  spawn();
}

function spawn() {
  current = next;
  next = pendingPower ? powerPiece() : randomPiece();
  pendingPower = false;
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
  updatePowerHUD();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
  comboEl.textContent = combo >= 1 ? `x${combo + 1}` : '—';
  comboEl.classList.toggle('active', combo >= 1);
}

function updatePowerHUD() {
  let text;
  if (freezeMs > 0) text = `❄︎ ${(freezeMs / 1000).toFixed(1)}s`;
  else if (current && current.power) text = `${POWERUPS[current.power].icon} ${POWERUPS[current.power].name}`;
  else if (next && next.power) text = `${POWERUPS[next.power].icon} ¡próximo!`;
  else text = `en ${nextPowerAt - lines} líneas`;
  if (powerEl.textContent !== text) powerEl.textContent = text;
}

// ---- Efectos visuales ----
function showPopups(msgs) {
  const baseY = ROWS * BLOCK * 0.38;
  msgs.forEach((m, i) => popups.push({
    text: m.text,
    color: m.color,
    size: m.size || 20,
    y: baseY + i * 30,
    ttl: 1300,
    max: 1300,
  }));
}

function shakeBoard() {
  canvas.classList.remove('shake');
  void canvas.offsetWidth; // reinicia la animación CSS
  canvas.classList.add('shake');
}

function updateEffects(dt) {
  for (const p of popups) p.ttl -= dt;
  popups = popups.filter(p => p.ttl > 0);
  for (const f of flashes) f.ttl -= dt;
  flashes = flashes.filter(f => f.ttl > 0);
}

function drawEffects() {
  for (const f of flashes) {
    ctx.globalAlpha = 0.6 * (f.ttl / f.max);
    ctx.fillStyle = '#ffffff';
    for (const [x, y] of f.cells) ctx.fillRect(x * BLOCK, y * BLOCK, BLOCK, BLOCK);
  }
  ctx.globalAlpha = 1;

  if (freezeMs > 0) {
    ctx.fillStyle = 'rgba(128, 222, 234, 0.12)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  for (const p of popups) {
    const progress = 1 - p.ttl / p.max;
    ctx.globalAlpha = Math.min(1, p.ttl / 400);
    ctx.font = `800 ${p.size}px system-ui, sans-serif`;
    const y = p.y - progress * 40;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
    ctx.strokeText(p.text, canvas.width / 2, y);
    ctx.fillStyle = p.color;
    ctx.fillText(p.text, canvas.width / 2, y);
  }
  ctx.globalAlpha = 1;
}

// ---- Dibujo ----
function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = COLORS[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

// Dibuja el agujero circular de la tuerca en la celda (x, y), que queda vacía
function drawNutHole(context, x, y, size, alpha) {
  context.globalAlpha = alpha ?? 1;
  context.strokeStyle = COLORS[NUT];
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x * size + size / 2, y * size + size / 2, size * 0.32, 0, Math.PI * 2);
  context.stroke();
  context.globalAlpha = 1;
}

// Bloque de power-up: color propio, borde blanco e icono
function drawPowerBlock(context, x, y, power, size, alpha) {
  const p = POWERUPS[power];
  const px = x * size, py = y * size;
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = p.color;
  context.fillRect(px + 1, py + 1, size - 2, size - 2);
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  context.fillStyle = '#1a1a25';
  context.font = `700 ${Math.round(size * 0.55)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(p.icon, px + size / 2, py + size / 2 + 1);
  context.globalAlpha = 1;
}

// Dibuja una pieza completa (normal, tuerca o power-up) en (px, py)
function drawPiece(context, piece, px, py, size, alpha) {
  if (piece.power) {
    drawPowerBlock(context, px, py, piece.power, size, alpha);
    return;
  }
  for (let r = 0; r < piece.shape.length; r++)
    for (let c = 0; c < piece.shape[r].length; c++)
      drawBlock(context, px + c, py + r, piece.shape[r][c], size, alpha);
  if (piece.type === NUT) drawNutHole(context, px + 1, py + 1, size, alpha);
}

function drawGrid() {
  ctx.strokeStyle = gridColor;
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost + pieza actual
  drawPiece(ctx, current, current.x, ghostY(), BLOCK, ghostAlpha);
  drawPiece(ctx, current, current.x, current.y, BLOCK);

  drawEffects();
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  // El power-up (1×1) se centra exacto; el resto se alinea a la rejilla 4×4
  const offX = next.power ? 1.5 : Math.floor((4 - shape[0].length) / 2);
  const offY = next.power ? 1.5 : Math.floor((4 - shape.length) / 2);
  drawPiece(nextCtx, next, offX, offY, NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    overlay.classList.add('hidden');
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  updateEffects(dt);
  if (freezeMs > 0) {
    // Congelado: no hay caída automática (el tiempo de pausa no cuenta)
    freezeMs = Math.max(0, freezeMs - dt);
    dropAccum = 0;
  } else {
    dropAccum += dt;
  }
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
      lastMoveRotate = false;
    } else {
      lockPiece();
    }
  }
  updatePowerHUD();
  draw();
  // Si lockPiece() acabó la partida, endGame() no puede cancelar este frame
  // (ya se está ejecutando): no hay que programar el siguiente.
  if (gameOver) return;
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  combo = -1;
  b2b = false;
  lastMoveRotate = false;
  nextPowerAt = POWER_EVERY;
  pendingPower = false;
  freezeMs = 0;
  popups = [];
  flashes = [];
  canvas.classList.remove('shake');
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  ensureAudio();
  if (e.code === 'KeyP') { togglePause(); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      moveHorizontal(-1);
      break;
    case 'ArrowRight':
      moveHorizontal(1);
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', () => {
  ensureAudio();
  init();
});
themeToggle.addEventListener('click', () => {
  toggleTheme();
  themeToggle.blur(); // evita que Espacio/Enter reactiven el interruptor
});

applyTheme(loadTheme());
updateSoundState();
init();
