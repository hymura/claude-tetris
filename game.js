'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// ---- Skins (temas visuales de los bloques) ----
// Cada skin tiene su paleta `colors`, alineada con los índices de pieza:
// 0 = null, 1–7 = I O T S Z J L, 8 = tuerca, 9 = power-up (solo marcador).
// `boardBg` fuerza el fondo de los canvas (null = el del tema claro/oscuro),
// `grid` el color de la rejilla (null = variable CSS --grid del tema),
// `glow` (opcional) el factor de shadowBlur respecto al tamaño de celda,
// `radius` (opcional) el radio de las esquinas respecto al tamaño de celda,
// e `iconColor` el color del icono de los power-ups.
// `drawBlock(context, px, py, size, color, alpha)` dibuja un bloque en píxeles.
const SKINS = {
  retro: {
    name: 'Retro',
    colors: [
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
    ],
    boardBg: null,
    grid: null,
    iconColor: '#1a1a25',
    drawBlock(context, px, py, size, color) {
      // Cuadrado plano con margen de 1 px y franja de brillo arriba
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    name: 'Neón',
    colors: [null, '#00f0ff', '#fff200', '#e040fb', '#39ff14', '#ff1744', '#2979ff', '#ff9100', '#cfd8dc', '#ffffff'],
    boardBg: '#000000',
    grid: '#12121c',
    glow: 0.5,
    iconColor: '#ffffff',
    drawBlock(context, px, py, size, color, alpha) {
      // Relleno tenue + contorno brillante con resplandor
      context.globalAlpha = alpha * 0.3;
      context.fillStyle = color;
      context.fillRect(px + 2, py + 2, size - 4, size - 4);
      context.globalAlpha = alpha;
      setGlow(context, color, size);
      context.strokeStyle = color;
      context.lineWidth = Math.max(1.5, size / 12);
      context.strokeRect(px + 3, py + 3, size - 6, size - 6);
      clearGlow(context);
    },
  },
  pastel: {
    name: 'Pastel',
    colors: [null, '#a8e6ef', '#fff1a8', '#d7b8f3', '#b8e8c2', '#f8b4b4', '#b5cdf7', '#ffd3a8', '#d5dbe0', '#ffffff'],
    boardBg: null,
    grid: null,
    radius: 0.25,
    iconColor: '#4a4f60',
    drawBlock(context, px, py, size, color) {
      // Rectángulo redondeado con brillo suave y borde sutil
      const r = size * this.radius;
      roundedRectPath(context, px + 1.5, py + 1.5, size - 3, size - 3, r);
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.12)';
      context.lineWidth = 1;
      context.stroke();
      roundedRectPath(context, px + size * 0.2, py + size * 0.15, size * 0.4, size * 0.18, size * 0.09);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fill();
    },
  },
  pixel: {
    name: 'Pixel art',
    colors: [null, '#3cbcfc', '#f8b800', '#9878f8', '#58d854', '#e40058', '#0078f8', '#fc7c18', '#a4a4a4', '#ffffff'],
    boardBg: null,
    grid: null,
    iconColor: '#000000',
    drawBlock(context, px, py, size, color) {
      // Bloque de "píxeles" gruesos: bordes claros/oscuros y tramado interior
      const p = Math.max(1, Math.round(size / 8)); // tamaño de un "píxel"
      const x0 = Math.round(px), y0 = Math.round(py), s = Math.round(size);
      context.fillStyle = color;
      context.fillRect(x0, y0, s, s);
      context.fillStyle = 'rgba(255,255,255,0.4)';
      context.fillRect(x0, y0, s - p, p);
      context.fillRect(x0, y0 + p, p, s - 2 * p);
      context.fillStyle = 'rgba(0,0,0,0.4)';
      context.fillRect(x0 + p, y0 + s - p, s - p, p);
      context.fillRect(x0 + s - p, y0, p, s - p);
      // Tramado: puntos alternos claros y oscuros en el interior
      for (let j = 2 * p, row = 0; j < s - 2 * p; j += 2 * p, row++) {
        for (let i = 2 * p + (row % 2) * p; i < s - 2 * p; i += 2 * p) {
          context.fillStyle = (i + j) % (4 * p) === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)';
          context.fillRect(x0 + i, y0 + j, p, p);
        }
      }
      // Destello en la esquina superior izquierda
      context.fillStyle = 'rgba(255,255,255,0.8)';
      context.fillRect(x0 + p, y0 + p, p, p);
    },
  },
};
const SKIN_KEY = 'tetris-skin';
const DEFAULT_SKIN = 'retro';
let skin = SKINS[DEFAULT_SKIN];
// Paleta de la skin activa (índice de pieza = valor de celda = índice de color)
let COLORS = skin.colors;

// Resplandor (solo en skins con `glow`): hay que llamar a clearGlow() después
function setGlow(context, color, size) {
  if (!skin.glow) return;
  context.shadowColor = color;
  context.shadowBlur = size * skin.glow;
}

function clearGlow(context) {
  context.shadowBlur = 0;
  context.shadowColor = 'rgba(0,0,0,0)';
}

// Trazado de rectángulo redondeado (roundRect si existe; si no, con arcos)
function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  if (context.roundRect) {
    context.roundRect(x, y, w, h, r);
    return;
  }
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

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

// ---- Habilidades cargables ----
const ENERGY_MAX = 100;
const ENERGY_GAIN = [0, 10, 25, 40, 60]; // energía según líneas limpiadas a la vez
const ENERGY_TSPIN_BONUS = 15;
const QUEUE_SIZE = 4;       // piezas en cola tras `next` (con `next` suman las 5 de VISIÓN)
const PREVIEW_PIECES = 10;  // cuántas piezas dura VISIÓN
const SLOW_MS = 10000;
const SLOW_FACTOR = 0.35;   // la caída automática va al 35 % de velocidad
const ABILITIES = [
  { id: 'preview', icon: '◎', name: 'VISIÓN',   desc: `Ver las 5 siguientes piezas (${PREVIEW_PIECES} piezas)` },
  { id: 'swap',    icon: '⇄', name: 'CAMBIO',   desc: 'Cambiar la pieza actual por otra' },
  { id: 'slow',    icon: '⧗', name: 'LENTO',    desc: `Caída más lenta durante ${SLOW_MS / 1000} s` },
  { id: 'undo',    icon: '↶', name: 'DESHACER', desc: 'Deshacer la última colocación' },
  { id: 'hold',    icon: '⊡', name: 'RESERVA',  desc: 'Guardar la pieza actual (sácala con C)' },
];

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
const energyBar = document.getElementById('energy-bar');
const energyFill = document.getElementById('energy-fill');
const abilityStatusEl = document.getElementById('ability-status');
const queueSection = document.getElementById('queue-section');
const queueCanvas = document.getElementById('queue-canvas');
const queueCtx = queueCanvas.getContext('2d');
const holdSection = document.getElementById('hold-section');
const holdCanvas = document.getElementById('hold-canvas');
const holdCtx = holdCanvas.getContext('2d');
const abilityMenu = document.getElementById('ability-menu');
const abilityList = document.getElementById('ability-list');
const skinSelect = document.getElementById('skin-select');
const pauseMenu = document.getElementById('pause-menu');
const pauseItems = Array.from(pauseMenu.querySelectorAll('.pause-item'));
const pauseControls = document.getElementById('pause-controls');
const pauseControlsBtn = document.getElementById('pause-controls-btn');
const startLevelValue = document.getElementById('start-level-value');
const startLevelDec = document.getElementById('start-level-dec');
const startLevelInc = document.getElementById('start-level-inc');
const startScreen = document.getElementById('start-screen');
const playBtn = document.getElementById('play-btn');
const startRecordsBody = document.getElementById('start-records-body');
const startBestsEl = document.getElementById('start-bests');
const overlayRecords = document.getElementById('overlay-records');
const overlayRecordsBody = document.getElementById('overlay-records-body');
const overlayBestsEl = document.getElementById('overlay-bests');
const newRecordEl = document.getElementById('new-record');
const nameForm = document.getElementById('name-form');
const playerNameInput = document.getElementById('player-name');

const THEME_KEY = 'tetris-theme';
const MUTED_KEY = 'tetris-muted';
const RECORDS_KEY = 'tetris-records';
const PLAYER_NAME_KEY = 'tetris-player-name';
const TOP_SIZE = 5;
const NAME_MAX = 12;
const ANON_NAME = 'Anónimo';
// Tras el game over se ignoran las teclas en el campo de nombre durante este tiempo
// (evita que un Espacio repetido del hard drop escriba en él)
const NAME_INPUT_GUARD_MS = 600;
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
  else drawIdleBoard(); // pantalla de inicio: aún no hay partida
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

// ---- Skins ----
function isSkin(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(SKINS, id);
}

function loadSkin() {
  try {
    const id = localStorage.getItem(SKIN_KEY);
    return isSkin(id) ? id : DEFAULT_SKIN;
  } catch (e) {
    return DEFAULT_SKIN;
  }
}

// Aplica una skin sin recargar: paleta, fondo de los canvas y redibujado
function applySkin(id) {
  if (!isSkin(id)) id = DEFAULT_SKIN;
  skin = SKINS[id];
  COLORS = skin.colors;
  document.documentElement.dataset.skin = id;
  skinSelect.value = id;
  for (const c of [canvas, nextCanvas, queueCanvas, holdCanvas]) c.style.background = skin.boardBg || '';
  // Redibujar para que el cambio se vea también con el juego en pausa, terminado o en la pantalla de inicio
  if (current) { draw(); drawNext(); }
  else if (onStartScreen) drawIdleBoard();
}

function changeSkin(id) {
  if (!isSkin(id)) id = DEFAULT_SKIN;
  applySkin(id);
  try { localStorage.setItem(SKIN_KEY, id); } catch (e) { /* sin persistencia */ }
}

function buildSkinOptions() {
  for (const [id, s] of Object.entries(SKINS)) {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = s.name;
    skinSelect.appendChild(opt);
  }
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
  energy: () => playArpeggio([784, 988, 1175, 1568], 50, 'sine'),
  ability: () => playArpeggio([659, 880, 1175], 60, 'triangle'),
  denied: () => playTone(110, 120, 'square'),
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
// Habilidades cargables
let energy, queue, held, lastSnapshot, slowMs, previewPieces, menuOpen;
// Efectos visuales
let popups, flashes;
// Menú de pausa: opción seleccionada, lista de controles desplegada,
// nivel inicial de la partida en curso y bloqueo de teclas tras reanudar
let pauseIndex, controlsOpen, gameStartLevel, inputLockUntil;
// Récords: `maxCombo` de la partida; `pendingEntry` = resultado que entra en el top
// y aún no tiene nombre; `highlightIdx` = fila de esta partida en la tabla (-1 si ninguna)
let maxCombo, pendingEntry, highlightIdx, gameOverAt;
// Pantalla de inicio visible (antes de la primera partida): las teclas de juego no hacen nada
let onStartScreen = true;
// Récords guardados (persisten entre partidas; se leen una vez al cargar)
let records = loadRecords();

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

// Crea una pieza nueva (en posición y rotación de aparición) de un tipo o power-up dado
function makePiece(type, power) {
  if (power) return { type: POWER_CELL, power, shape: [[POWER_CELL]], x: Math.floor(COLS / 2), y: 0 };
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function randomType() {
  return Math.floor(Math.random() * (PIECES.length - 1)) + 1;
}

function randomPiece() {
  return makePiece(randomType());
}

function powerPiece() {
  return makePiece(POWER_CELL, POWER_TYPES[Math.floor(Math.random() * POWER_TYPES.length)]);
}

// Copia "limpia" de una pieza (vuelve a su posición y rotación de aparición)
function freshCopy(piece) {
  return makePiece(piece.type, piece.power);
}

// Saca la primera pieza de la cola y la rellena hasta QUEUE_SIZE
function takeFromQueue() {
  const piece = queue.shift();
  while (queue.length < QUEUE_SIZE) queue.push(randomPiece());
  return piece;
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
  if (combo >= 1) maxCombo = Math.max(maxCombo, combo + 1); // mismo valor que muestra el HUD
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
  addEnergy(ENERGY_GAIN[cleared] + (tSpin ? ENERGY_TSPIN_BONUS : 0));
  level = gameStartLevel + Math.floor(lines / 10);
  dropInterval = dropIntervalFor(level);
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
  takeSnapshot();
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
  next = pendingPower ? powerPiece() : takeFromQueue();
  pendingPower = false;
  if (previewPieces > 0) previewPieces--;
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

// ---- Habilidades cargables ----
function addEnergy(amount) {
  if (!amount || energy >= ENERGY_MAX) return;
  energy = Math.min(ENERGY_MAX, energy + amount);
  if (energy >= ENERGY_MAX) {
    showPopups([{ text: '¡ENERGÍA LLENA! (E)', color: '#b388ff', size: 18 }]);
    sfx.energy();
  }
  updateAbilityHUD();
}

// Foto del estado justo antes de fijar una pieza (para DESHACER)
function takeSnapshot() {
  lastSnapshot = {
    board: board.map(row => [...row]),
    current: freshCopy(current),
    next: freshCopy(next),
    queue: queue.map(freshCopy),
    score, lines, level, combo, maxCombo, b2b, nextPowerAt, pendingPower, dropInterval,
  };
}

// Indica si la habilidad se puede usar ahora mismo
function canUseAbility(id) {
  switch (id) {
    case 'swap': return !current.power;
    case 'undo': return !!lastSnapshot;
    case 'hold': return !held;
    default: return true;
  }
}

// Aplica la habilidad; devuelve false si no se pudo (no se gasta la energía)
function applyAbility(id) {
  switch (id) {
    case 'preview':
      previewPieces = PREVIEW_PIECES;
      break;
    case 'swap': {
      let type;
      do type = randomType(); while (type === current.type);
      const piece = makePiece(type);
      // Intenta colocarla donde está la actual (con pequeños desplazamientos) o arriba del todo
      const spots = [0, -1, 1, -2, 2].map(k => [current.x + k, current.y]).concat([[piece.x, piece.y]]);
      const spot = spots.find(([x, y]) => !collide(piece.shape, x, y));
      if (!spot) return false;
      [piece.x, piece.y] = spot;
      current = piece;
      break;
    }
    case 'slow':
      slowMs = SLOW_MS;
      break;
    case 'undo': {
      const s = lastSnapshot;
      board = s.board;
      current = s.current;
      next = s.next;
      queue = s.queue;
      ({ score, lines, level, combo, maxCombo, b2b, nextPowerAt, pendingPower, dropInterval } = s);
      lastSnapshot = null;
      flashes = [];
      break;
    }
    case 'hold':
      held = freshCopy(current);
      lastSnapshot = null; // deshacer ahora duplicaría la pieza reservada
      spawn();
      break;
  }
  lastMoveRotate = false;
  return true;
}

function useAbility(id) {
  if (!menuOpen || !canUseAbility(id)) { sfx.denied(); return; }
  if (!applyAbility(id)) { sfx.denied(); return; }
  energy = 0;
  const a = ABILITIES.find(ab => ab.id === id);
  showPopups([{ text: `${a.icon} ${a.name}`, color: '#b388ff', size: 24 }]);
  sfx.ability();
  closeAbilityMenu();
  updateHUD();
  updatePowerHUD();
  drawNext();
}

// C: saca la pieza reservada; la actual vuelve a la cola como siguiente
function releaseHeld() {
  if (!held) return;
  const piece = freshCopy(held);
  if (collide(piece.shape, piece.x, piece.y)) { sfx.denied(); return; }
  queue.unshift(next);
  next = freshCopy(current);
  current = piece;
  held = null;
  lastSnapshot = null;
  lastMoveRotate = false;
  sfx.ability();
  drawNext();
  updateAbilityHUD();
}

function openAbilityMenu() {
  if (energy < ENERGY_MAX) { sfx.denied(); return; }
  menuOpen = true;
  cancelAnimationFrame(animId);
  abilityList.innerHTML = '';
  ABILITIES.forEach((a, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ability-btn';
    btn.disabled = !canUseAbility(a.id);
    btn.innerHTML = `<kbd>${i + 1}</kbd><span class="ability-icon">${a.icon}</span>` +
      `<span class="ability-text"><strong>${a.name}</strong><small>${a.desc}</small></span>`;
    btn.addEventListener('click', () => { btn.blur(); useAbility(a.id); });
    abilityList.appendChild(btn);
  });
  abilityMenu.classList.remove('hidden');
}

function closeAbilityMenu() {
  if (!menuOpen) return;
  menuOpen = false;
  abilityMenu.classList.add('hidden');
  lastTime = performance.now();
  loop(lastTime);
}

function updateAbilityHUD() {
  const pct = (energy / ENERGY_MAX) * 100;
  energyFill.style.width = `${pct}%`;
  energyBar.classList.toggle('full', energy >= ENERGY_MAX);
  const parts = [];
  if (energy >= ENERGY_MAX) parts.push('¡Pulsa E!');
  if (slowMs > 0) parts.push(`⧗ ${(slowMs / 1000).toFixed(1)}s`);
  if (previewPieces > 0) parts.push(`◎ ${previewPieces} piezas`);
  if (held) parts.push('C: sacar reserva');
  const text = parts.length ? parts.join(' · ') : `${Math.floor(pct)}%`;
  if (abilityStatusEl.textContent !== text) abilityStatusEl.textContent = text;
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
  if (slowMs > 0) {
    ctx.fillStyle = 'rgba(179, 136, 255, 0.10)';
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
// Dibuja un bloque de color `color` en píxeles (px, py) con la skin activa
function drawSkinBlock(context, px, py, size, color, alpha) {
  const a = alpha ?? 1;
  context.globalAlpha = a;
  skin.drawBlock(context, px, py, size, color, a);
  clearGlow(context);
  context.globalAlpha = 1;
}

// Dibuja la celda (x, y) con el color de índice `colorIndex` de la paleta activa
function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  drawSkinBlock(context, x * size, y * size, size, COLORS[colorIndex], alpha);
}

// Dibuja el agujero circular de la tuerca en la celda (x, y), que queda vacía
function drawNutHole(context, x, y, size, alpha) {
  context.globalAlpha = alpha ?? 1;
  context.strokeStyle = COLORS[NUT];
  context.lineWidth = Math.max(2, size / 10);
  setGlow(context, COLORS[NUT], size);
  context.beginPath();
  context.arc(x * size + size / 2, y * size + size / 2, size * 0.32, 0, Math.PI * 2);
  context.stroke();
  clearGlow(context);
  context.globalAlpha = 1;
}

// Bloque de power-up: color propio (con el estilo de la skin), borde blanco e icono
function drawPowerBlock(context, x, y, power, size, alpha) {
  const p = POWERUPS[power];
  const px = x * size, py = y * size;
  drawSkinBlock(context, px, py, size, p.color, alpha);
  context.globalAlpha = alpha ?? 1;
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  setGlow(context, p.color, size);
  if (skin.radius) {
    roundedRectPath(context, px + 4, py + 4, size - 8, size - 8, size * skin.radius * 0.6);
    context.stroke();
  } else {
    context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  }
  context.fillStyle = skin.iconColor || '#1a1a25';
  context.font = `700 ${Math.round(size * 0.55)}px system-ui, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(p.icon, px + size / 2, py + size / 2 + 1);
  clearGlow(context);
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
  ctx.strokeStyle = skin.grid || gridColor;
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
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  // Celdas de 24 px: la pieza más alta (3 filas) cabe en los 80 px del lienzo
  drawCentered(nextCtx, next, nextCanvas.width / 2, nextCanvas.height / 2, 24);
  drawQueue();
  drawHold();
}

// Dibuja una pieza centrada en el punto (cx, cy) en píxeles, con celdas de `size`
function drawCentered(context, piece, cx, cy, size) {
  let minR = Infinity, maxR = -1, minC = Infinity, maxC = -1;
  piece.shape.forEach((row, r) => row.forEach((v, c) => {
    if (!v) return;
    minR = Math.min(minR, r); maxR = Math.max(maxR, r);
    minC = Math.min(minC, c); maxC = Math.max(maxC, c);
  }));
  const offX = cx / size - (minC + maxC + 1) / 2;
  const offY = cy / size - (minR + maxR + 1) / 2;
  drawPiece(context, piece, offX, offY, size);
}

// VISIÓN: las piezas de la cola tras `next` (con `next`, 5 en total)
function drawQueue() {
  const visible = previewPieces > 0;
  queueSection.classList.toggle('hidden', !visible);
  if (!visible) return;
  const slot = queueCanvas.height / QUEUE_SIZE;
  queueCtx.clearRect(0, 0, queueCanvas.width, queueCanvas.height);
  queue.slice(0, QUEUE_SIZE).forEach((piece, i) =>
    drawCentered(queueCtx, piece, queueCanvas.width / 2, slot * i + slot / 2, 12));
}

function drawHold() {
  holdSection.classList.toggle('hidden', !held);
  if (!held) return;
  holdCtx.clearRect(0, 0, holdCanvas.width, holdCanvas.height);
  drawCentered(holdCtx, held, holdCanvas.width / 2, holdCanvas.height / 2, 15);
}

function endGame() {
  gameOver = true;
  gameOverAt = performance.now();
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  finishRecords();
}

// ---- Récords (localStorage) ----
function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

// Lee y valida los récords; si el JSON falta o está corrupto, empieza vacío
function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data || typeof data !== 'object') return emptyRecords();
    const num = v => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
    const top = (Array.isArray(data.top) ? data.top : [])
      .filter(e => e && typeof e === 'object' && Number.isFinite(e.score))
      .map(e => ({
        name: cleanName(e.name) || ANON_NAME,
        score: num(e.score),
        lines: num(e.lines),
        level: num(e.level) || 1,
        combo: num(e.combo),
        date: typeof e.date === 'string' ? e.date : '',
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, TOP_SIZE);
    return { top, bestCombo: num(data.bestCombo), maxLines: num(data.maxLines) };
  } catch (e) {
    return emptyRecords();
  }
}

function saveRecords() {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (e) { /* sin persistencia */ }
}

function loadPlayerName() {
  try { return cleanName(localStorage.getItem(PLAYER_NAME_KEY)); } catch (e) { return ''; }
}

// Nombre sin espacios sobrantes y como máximo NAME_MAX caracteres
function cleanName(name) {
  return typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';
}

// ¿Entra esta puntuación en el top? (con empate al último no entra)
function qualifies(points) {
  return points > 0 && (records.top.length < TOP_SIZE || points > records.top[records.top.length - 1].score);
}

// Al terminar la partida: actualiza mejor combo y líneas máximas (aunque no entre en el top)
// y decide si hay que pedir el nombre
function finishRecords() {
  records.bestCombo = Math.max(records.bestCombo, maxCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords();
  highlightIdx = -1;
  pendingEntry = null;
  const entersTop = qualifies(score);
  newRecordEl.classList.toggle('hidden', !(entersTop && (!records.top.length || score > records.top[0].score)));
  if (entersTop) {
    pendingEntry = { name: '', score, lines, level, combo: maxCombo, date: new Date().toISOString() };
    playerNameInput.value = loadPlayerName();
  }
  closeResetConfirms.forEach(close => close());
  renderRecords();
  overlayRecords.classList.remove('hidden');
  if (entersTop) {
    playerNameInput.focus();
    playerNameInput.select();
  }
}

// Inserta el resultado pendiente con el nombre dado (vacío → "Anónimo")
function savePendingEntry(rawName) {
  if (!pendingEntry) return;
  const name = cleanName(rawName);
  if (name) {
    try { localStorage.setItem(PLAYER_NAME_KEY, name); } catch (e) { /* sin persistencia */ }
  }
  const entry = { ...pendingEntry, name: name || ANON_NAME };
  pendingEntry = null;
  let idx = records.top.findIndex(e => e.score < entry.score);
  if (idx === -1) idx = records.top.length;
  records.top.splice(idx, 0, entry);
  records.top = records.top.slice(0, TOP_SIZE);
  highlightIdx = idx < TOP_SIZE ? idx : -1;
  saveRecords();
  playerNameInput.blur();
  renderRecords();
}

function resetRecords() {
  records = emptyRecords();
  try { localStorage.removeItem(RECORDS_KEY); } catch (e) { /* sin persistencia */ }
  highlightIdx = -1;
  renderRecords();
}

function formatCombo(c) {
  return c >= 2 ? `x${c}` : '—';
}

// Rellena un <tbody> con el top; los nombres van siempre con textContent (son entrada del usuario)
function renderRecordsTable(tbody, highlight) {
  tbody.textContent = '';
  if (!records.top.length) {
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'empty';
    td.textContent = 'Sin récords todavía';
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }
  records.top.forEach((e, i) => {
    const tr = document.createElement('tr');
    if (i === highlight) tr.className = 'highlight';
    const cells = [
      ['rank', `${i + 1}`],
      ['name', e.name],
      ['score', e.score.toLocaleString()],
      ['lines', `${e.lines}`],
    ];
    for (const [cls, text] of cells) {
      const td = document.createElement('td');
      td.className = cls;
      td.textContent = text;
      tr.appendChild(td);
    }
    tr.title = `Nivel ${e.level} · combo ${formatCombo(e.combo)}` + (e.date ? ` · ${new Date(e.date).toLocaleDateString()}` : '');
    tbody.appendChild(tr);
  });
}

function renderRecords() {
  const bests = `Mejor combo: ${formatCombo(records.bestCombo)} · Líneas máx.: ${records.maxLines}`;
  renderRecordsTable(startRecordsBody, -1);
  startBestsEl.textContent = bests;
  // En GAME OVER: mientras falta el nombre se muestra el formulario en lugar de la tabla
  renderRecordsTable(overlayRecordsBody, highlightIdx);
  overlayBestsEl.textContent = bests;
  const asking = !!pendingEntry;
  nameForm.classList.toggle('hidden', !asking);
  overlayRecordsBody.closest('table').classList.toggle('hidden', asking);
}

// Botón "Borrar récords" con confirmación dentro del propio overlay (sin confirm())
function setupResetControls(container) {
  const resetBtn = container.querySelector('.reset-btn');
  const confirmBox = container.querySelector('.reset-confirm');
  const ask = show => {
    resetBtn.classList.toggle('hidden', show);
    confirmBox.classList.toggle('hidden', !show);
  };
  resetBtn.addEventListener('click', () => ask(true));
  container.querySelector('.reset-no').addEventListener('click', () => ask(false));
  container.querySelector('.reset-yes').addEventListener('click', () => {
    resetRecords();
    ask(false);
  });
  return () => ask(false);
}

// Pantalla de inicio: tablero vacío y estático, sin bucle de juego
function showStartScreen() {
  onStartScreen = true;
  drawIdleBoard();
  renderRecords();
  startScreen.classList.remove('hidden');
}

function startGame() {
  if (!onStartScreen) return;
  ensureAudio();
  init();
}

function drawIdleBoard() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();
}

// ---- Menú de pausa ----
const START_LEVEL_KEY = 'tetris-start-level';
const START_LEVEL_MAX = 15;
const RESUME_LOCK_MS = 150; // teclas de juego ignoradas justo después de reanudar
// Teclas pulsadas con el menú de pausa abierto: se ignoran en el juego hasta soltarlas
// (así mantener Espacio sobre "Reanudar" no provoca un hard drop al volver)
const blockedKeys = new Set();
let startLevel = loadStartLevel();

function dropIntervalFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}

function loadStartLevel() {
  try {
    const n = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
    return n >= 1 && n <= START_LEVEL_MAX ? n : 1;
  } catch (e) {
    return 1;
  }
}

// Cambia el nivel inicial (se aplica en la próxima partida); `wrap` da la vuelta 15 → 1
function changeStartLevel(delta, wrap) {
  let n = startLevel + delta;
  if (wrap) n = ((n - 1 + START_LEVEL_MAX) % START_LEVEL_MAX) + 1;
  n = Math.min(START_LEVEL_MAX, Math.max(1, n));
  if (n === startLevel) return;
  startLevel = n;
  try { localStorage.setItem(START_LEVEL_KEY, String(n)); } catch (e) { /* sin persistencia */ }
  updatePauseMenu();
}

function blurActive() {
  if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
}

function setControlsOpen(open) {
  controlsOpen = open;
  pauseControls.classList.toggle('hidden', !open);
  pauseControlsBtn.setAttribute('aria-expanded', String(open));
  pauseControlsBtn.textContent = open ? 'Ocultar controles' : 'Ver controles';
}

function updatePauseMenu() {
  pauseItems.forEach((el, i) => el.classList.toggle('selected', i === pauseIndex));
  startLevelValue.textContent = startLevel;
  startLevelDec.disabled = startLevel <= 1;
  startLevelInc.disabled = startLevel >= START_LEVEL_MAX;
}

function openPauseMenu() {
  if (gameOver || paused) return;
  paused = true;
  cancelAnimationFrame(animId);
  blurActive();
  pauseIndex = 0;
  setControlsOpen(false);
  updatePauseMenu();
  pauseMenu.classList.remove('hidden');
}

function resumeGame() {
  if (!paused) return;
  paused = false;
  pauseMenu.classList.add('hidden');
  blurActive();
  inputLockUntil = performance.now() + RESUME_LOCK_MS;
  lastTime = performance.now();
  loop(lastTime);
}

function togglePause() {
  if (paused) resumeGame();
  else openPauseMenu();
}

function activatePauseItem(action) {
  switch (action) {
    case 'resume': resumeGame(); break;
    case 'restart': init(); break;
    case 'controls': setControlsOpen(!controlsOpen); break;
    case 'level': changeStartLevel(1, true); break;
  }
}

// Teclado dentro del menú de pausa: nada llega al juego
function handlePauseKey(e) {
  if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') e.preventDefault();
  const action = pauseItems[pauseIndex].dataset.action;
  switch (e.code) {
    case 'KeyP':
    case 'Escape':
      if (!e.repeat) resumeGame();
      break;
    case 'KeyM':
      toggleMute();
      break;
    case 'ArrowUp':
    case 'ArrowDown':
      pauseIndex = (pauseIndex + (e.code === 'ArrowUp' ? -1 : 1) + pauseItems.length) % pauseItems.length;
      updatePauseMenu();
      break;
    case 'ArrowLeft':
    case 'ArrowRight':
      if (action === 'level') changeStartLevel(e.code === 'ArrowLeft' ? -1 : 1, false);
      break;
    case 'Enter':
    case 'NumpadEnter':
    case 'Space':
      if (!e.repeat) activatePauseItem(action);
      break;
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
    dropAccum += slowMs > 0 ? dt * SLOW_FACTOR : dt;
  }
  if (slowMs > 0) slowMs = Math.max(0, slowMs - dt);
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
  updateAbilityHUD();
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
  gameStartLevel = startLevel;
  level = gameStartLevel;
  paused = false;
  gameOver = false;
  dropInterval = dropIntervalFor(level);
  dropAccum = 0;
  combo = -1;
  b2b = false;
  lastMoveRotate = false;
  nextPowerAt = POWER_EVERY;
  pendingPower = false;
  freezeMs = 0;
  energy = 0;
  held = null;
  lastSnapshot = null;
  slowMs = 0;
  previewPieces = 0;
  menuOpen = false;
  abilityMenu.classList.add('hidden');
  pauseIndex = 0;
  setControlsOpen(false);
  pauseMenu.classList.add('hidden');
  blurActive();
  inputLockUntil = performance.now() + RESUME_LOCK_MS;
  queue = Array.from({ length: QUEUE_SIZE }, () => randomPiece());
  popups = [];
  flashes = [];
  maxCombo = 0;
  pendingEntry = null;
  highlightIdx = -1;
  gameOverAt = 0;
  onStartScreen = false;
  startScreen.classList.add('hidden');
  // Los récords solo se ven en GAME OVER
  overlayRecords.classList.add('hidden');
  canvas.classList.remove('shake');
  lastTime = performance.now();
  next = randomPiece();
  spawn();
  updateHUD();
  updateAbilityHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

// Teclas del juego que el navegador usaría para desplazar la página
const SCROLL_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];

document.addEventListener('keydown', e => {
  // Escribiendo el nombre del récord: el teclado es del campo de texto, no del juego
  if (e.target === playerNameInput) {
    // ...salvo justo tras el game over (p. ej. Espacio repetido del hard drop)
    if (performance.now() - gameOverAt < NAME_INPUT_GUARD_MS) e.preventDefault();
    return;
  }
  // Evita que las flechas/Espacio muevan el scroll mientras se juega
  if (SCROLL_KEYS.includes(e.code)) e.preventDefault();
  // Si el selector de skin conserva el foco (se cerró sin cambiar), las teclas del juego
  // no deben cambiar la skin por la búsqueda por letras del <select>
  if (e.target === skinSelect && e.code !== 'Tab') {
    e.preventDefault();
    skinSelect.blur();
  }
  ensureAudio();
  // Pantalla de inicio: solo Enter (empezar) y M (sonido)
  if (onStartScreen) {
    // Con un botón enfocado, Enter lo pulsa a él (p. ej. "Borrar récords")
    const onButton = e.target instanceof HTMLButtonElement;
    if ((e.code === 'Enter' || e.code === 'NumpadEnter') && !onButton) startGame();
    else if (e.code === 'KeyM') toggleMute();
    return;
  }
  // Con el menú de habilidades abierto solo valen 1–5, Esc y E
  if (menuOpen) {
    const m = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
    if (m && ABILITIES[m[1] - 1]) {
      // Si la habilidad acaba la partida, el foco pasa al campo de nombre:
      // el dígito no debe escribirse en él
      e.preventDefault();
      useAbility(ABILITIES[m[1] - 1].id);
    } else if (e.code === 'Escape' || e.code === 'KeyE') closeAbilityMenu();
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  // Con el menú de pausa abierto las teclas solo navegan por el menú
  if (paused) {
    handlePauseKey(e);
    blockedKeys.add(e.code);
    return;
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!e.repeat) togglePause();
    return;
  }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (gameOver) return;
  // Bloqueo breve tras reanudar/reiniciar y teclas que siguen pulsadas desde el menú
  if (blockedKeys.has(e.code) || performance.now() < inputLockUntil) return;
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
    case 'KeyE':
      openAbilityMenu();
      break;
    case 'KeyC':
      releaseHeld();
      break;
  }
  updateHUD();
});

document.addEventListener('keyup', e => blockedKeys.delete(e.code));
// Si la ventana pierde el foco no llegan los keyup: se desbloquea todo
window.addEventListener('blur', () => blockedKeys.clear());

// Ratón en el menú de pausa. mousedown sin foco: así Espacio/Enter no
// reactivan un botón al volver al juego.
pauseMenu.addEventListener('mousedown', e => e.preventDefault());
pauseItems.forEach((el, i) => {
  el.addEventListener('mouseenter', () => { pauseIndex = i; updatePauseMenu(); });
  if (el.tagName === 'BUTTON') {
    el.addEventListener('click', () => { ensureAudio(); el.blur(); activatePauseItem(el.dataset.action); });
  }
});
startLevelDec.addEventListener('click', () => { startLevelDec.blur(); changeStartLevel(-1, false); });
startLevelInc.addEventListener('click', () => { startLevelInc.blur(); changeStartLevel(1, false); });

restartBtn.addEventListener('click', () => {
  ensureAudio();
  // Si la partida entraba en el top y no se pulsó Guardar, se guarda con lo escrito
  // en el campo (o como "Anónimo"): reiniciar nunca pierde un récord
  savePendingEntry(playerNameInput.value);
  init();
});
playBtn.addEventListener('click', () => {
  playBtn.blur();
  startGame();
});
nameForm.addEventListener('submit', e => {
  e.preventDefault();
  savePendingEntry(playerNameInput.value);
});
const closeResetConfirms = [
  setupResetControls(document.getElementById('start-reset')),
  setupResetControls(document.getElementById('overlay-reset')),
];
themeToggle.addEventListener('click', () => {
  toggleTheme();
  themeToggle.blur(); // evita que Espacio/Enter reactiven el interruptor
});
skinSelect.addEventListener('change', () => {
  changeSkin(skinSelect.value);
  skinSelect.blur(); // evita que las flechas/Espacio del juego cambien la skin
});

buildSkinOptions();
applySkin(loadSkin());
applyTheme(loadTheme());
updateSoundState();
showStartScreen();
