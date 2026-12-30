'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

// ---- Skins: cada una tiene su paleta (mismo orden que PIECES + power-up) y su forma de dibujar celdas ----
// Paleta por índice: [null, I, O, T, S, Z, J, L, N (tuerca), P (power-up, solo marcador)]
const SKIN_KEY = 'tetris-skin';

// Traza un rectángulo con esquinas redondeadas (sin depender de ctx.roundRect)
function roundRectPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

const SKINS = {
  retro: {
    name: 'Retro',
    colors: [null, '#4dd0e1', '#ffd54f', '#ba68c8', '#81c784', '#e57373', '#90caf9', '#ffb74d', '#b0bec5', '#ffffff'],
    // Bloque cuadrado de color plano con un brillo arriba (estilo original)
    drawCell(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, Math.max(2, size * 0.13));
    },
  },
  neon: {
    name: 'Neon',
    glow: true,
    colors: [null, '#00f0ff', '#fff200', '#e040fb', '#39ff14', '#ff1744', '#2979ff', '#ff9100', '#cfd8dc', '#ffffff'],
    // Contorno luminoso con shadowBlur y relleno translúcido
    drawCell(context, px, py, size, color) {
      const a = context.globalAlpha;
      const inset = Math.max(2, size * 0.1);
      context.shadowColor = color;
      context.shadowBlur = size * 0.5;
      context.globalAlpha = a * 0.22;
      context.fillStyle = color;
      context.fillRect(px + inset, py + inset, size - inset * 2, size - inset * 2);
      context.globalAlpha = a;
      context.strokeStyle = color;
      context.lineWidth = Math.max(1, size * 0.07);
      context.strokeRect(px + inset, py + inset, size - inset * 2, size - inset * 2);
      context.shadowBlur = 0;
    },
  },
  pastel: {
    name: 'Pastel',
    colors: [null, '#a8e6ef', '#fff1a8', '#d9b8f0', '#b8e6c1', '#f5b5b5', '#b8d4f5', '#ffd1a8', '#d0d6dc', '#ffffff'],
    // Bloque con esquinas redondeadas, brillo suave y borde tenue
    drawCell(context, px, py, size, color) {
      const inset = Math.max(1, size * 0.06);
      const s = size - inset * 2;
      roundRectPath(context, px + inset, py + inset, s, s, size * 0.28);
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.12)';
      context.lineWidth = 1;
      context.stroke();
      roundRectPath(context, px + size * 0.22, py + size * 0.16, size * 0.56, size * 0.18, size * 0.09);
      context.fillStyle = 'rgba(255,255,255,0.45)';
      context.fill();
    },
  },
  pixel: {
    name: 'Pixel',
    colors: [null, '#00bcd4', '#fdd835', '#ab47bc', '#43a047', '#e53935', '#1e88e5', '#fb8c00', '#90a4ae', '#ffffff'],
    // Rejilla de 6×6 "píxeles": luz arriba/izquierda, sombra abajo/derecha y tramado interior
    drawCell(context, px, py, size, color) {
      const n = 6;
      const edge = i => Math.round(i * size / n);
      context.fillStyle = color;
      context.fillRect(px, py, size, size);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          let shade = null;
          if (j === 0 || i === 0) shade = 'rgba(255,255,255,0.45)';
          else if (j === n - 1 || i === n - 1) shade = 'rgba(0,0,0,0.35)';
          else if ((i + j) % 3 === 0) shade = 'rgba(0,0,0,0.13)';
          else if (i === 1 && j === 1) shade = 'rgba(255,255,255,0.6)';
          if (!shade) continue;
          context.fillStyle = shade;
          context.fillRect(px + edge(i), py + edge(j), edge(i + 1) - edge(i), edge(j + 1) - edge(j));
        }
      }
    },
  },
};
const SKIN_IDS = Object.keys(SKINS);

let skin = SKINS.retro;
let COLORS = skin.colors;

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

// ---- Menú de pausa ----
const START_LEVEL_MAX = 15;  // a partir del nivel 11 la velocidad ya es la máxima (100 ms)
const INPUT_GRACE_MS = 150;  // tras cerrar un menú se ignoran las teclas del juego este tiempo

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
const pauseMenu = document.getElementById('pause-menu');
const resumeBtn = document.getElementById('resume-btn');
const pauseRestartBtn = document.getElementById('pause-restart-btn');
const controlsBtn = document.getElementById('controls-btn');
const pauseControls = document.getElementById('pause-controls');
const startLevelEl = document.getElementById('start-level');
const startLevelHint = document.getElementById('start-level-hint');
const levelDownBtn = document.getElementById('level-down');
const levelUpBtn = document.getElementById('level-up');
const skinPicker = document.getElementById('skin-picker');

const THEME_KEY = 'tetris-theme';
const MUTED_KEY = 'tetris-muted';
const START_LEVEL_KEY = 'tetris-start-level';
const startScreen = document.getElementById('start-screen');
const startBtn = document.getElementById('start-btn');
const startRecordsEl = document.getElementById('start-records');
const gameoverRecordsEl = document.getElementById('gameover-records');
const nameEntry = document.getElementById('name-entry');
const nameForm = document.getElementById('name-form');
const playerNameInput = document.getElementById('player-name');
const recordRankEl = document.getElementById('record-rank');
const recordMissEl = document.getElementById('record-miss');
const menuBtn = document.getElementById('menu-btn');
const gameoverResetBtn = document.getElementById('gameover-reset');
const resetRecordsBtns = document.querySelectorAll('.reset-records-btn');

const RECORDS_KEY = 'tetris-records';
const PLAYER_KEY = 'tetris-player';
const RECORDS_MAX = 5;
const NAME_MAX = 12;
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

// ---- Skins ----
// Cambia paleta y función de dibujo sin recargar; data-skin permite a la CSS ajustar el fondo (Neon)
function applySkin(id) {
  if (!SKINS[id]) id = 'retro';
  skin = SKINS[id];
  COLORS = skin.colors;
  document.documentElement.dataset.skin = id;
  for (const btn of skinPicker.children) {
    btn.setAttribute('aria-checked', String(btn.dataset.skin === id));
  }
  readThemeColors();
  if (current) { draw(); drawNext(); }
}

function loadSkin() {
  try {
    const id = localStorage.getItem(SKIN_KEY);
    return SKINS[id] ? id : 'retro';
  } catch (e) {
    return 'retro';
  }
}

function setSkin(id) {
  applySkin(id);
  try { localStorage.setItem(SKIN_KEY, id); } catch (e) { /* sin persistencia */ }
}

// Botones del selector de skin, generados a partir de SKINS
function buildSkinPicker() {
  SKIN_IDS.forEach(id => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'skin-btn';
    btn.dataset.skin = id;
    btn.setAttribute('role', 'radio');
    btn.textContent = SKINS[id].name;
    btn.addEventListener('click', () => {
      setSkin(id);
      btn.blur(); // evita que Espacio/Enter vuelvan a pulsar el botón durante la partida
    });
    skinPicker.appendChild(btn);
  });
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
  const touchSound = document.getElementById('touch-sound');
  if (touchSound) touchSound.textContent = muted ? '♪ OFF' : '♪ ON';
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
// Nivel con el que empezó la partida actual (el nivel sube a partir de él)
let baseLevel;
// Nivel inicial elegido en el menú de pausa: se aplica en la próxima partida.
// No lo reinicia init(): es una preferencia que se guarda en localStorage.
let startLevel = loadStartLevel();
// Bloqueo de entradas al volver de un menú: teclas pulsadas con el menú abierto
// (se ignoran hasta soltarlas) y un breve tiempo de gracia
const blockedKeys = new Set();
let inputLockUntil = 0;

function loadStartLevel() {
  try {
    const n = parseInt(localStorage.getItem(START_LEVEL_KEY), 10);
    return n >= 1 && n <= START_LEVEL_MAX ? n : 1;
  } catch (e) {
    return 1;
  }
}

// Velocidad de caída (ms por fila) para un nivel
function speedFor(lvl) {
  return Math.max(100, 1000 - (lvl - 1) * 90);
}
// Récords: mejor combo de la partida (multiplicador, 0 = ninguno)
let maxCombo;
// Pantalla de inicio visible / entrada del top 5 pendiente de guardar / mejores marcas batidas
let onStartScreen = false, pendingEntry = null, lastNewBests = { combo: false, lines: false };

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
  if (combo >= 1) maxCombo = Math.max(maxCombo, combo + 1);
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
  level = baseLevel + Math.floor(lines / 10);
  dropInterval = speedFor(level);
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
    score, lines, level, combo, b2b, nextPowerAt, pendingPower, dropInterval, maxCombo,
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
      ({ score, lines, level, combo, b2b, nextPowerAt, pendingPower, dropInterval, maxCombo } = s);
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
  inputLockUntil = performance.now() + INPUT_GRACE_MS;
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
// La forma de la celda la decide la skin activa (skin.drawCell)
function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  context.globalAlpha = alpha ?? 1;
  skin.drawCell(context, x * size, y * size, size, COLORS[colorIndex]);
  context.globalAlpha = 1;
}

// Dibuja el agujero circular de la tuerca en la celda (x, y), que queda vacía
function drawNutHole(context, x, y, size, alpha) {
  context.globalAlpha = alpha ?? 1;
  context.strokeStyle = COLORS[NUT];
  context.lineWidth = Math.max(1.5, size * 0.1);
  if (skin.glow) { context.shadowColor = COLORS[NUT]; context.shadowBlur = size * 0.5; }
  context.beginPath();
  context.arc(x * size + size / 2, y * size + size / 2, size * 0.32, 0, Math.PI * 2);
  context.stroke();
  context.shadowBlur = 0;
  context.globalAlpha = 1;
}

// Bloque de power-up: celda de la skin con el color del power-up, borde blanco e icono
function drawPowerBlock(context, x, y, power, size, alpha) {
  const p = POWERUPS[power];
  const px = x * size, py = y * size;
  context.globalAlpha = alpha ?? 1;
  skin.drawCell(context, px, py, size, p.color);
  context.strokeStyle = '#ffffff';
  context.lineWidth = 2;
  context.strokeRect(px + 3, py + 3, size - 6, size - 6);
  // En Neon el relleno es translúcido sobre negro: el icono va en el color del power-up
  context.fillStyle = skin.glow ? p.color : '#1a1a25';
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

// ---- Récords (localStorage) ----
// { top: [{ name, score, lines, combo, level }] (máx. RECORDS_MAX, de mayor a menor), bestCombo, maxLines }
function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

function loadRecords() {
  try {
    const data = JSON.parse(localStorage.getItem(RECORDS_KEY));
    if (!data || !Array.isArray(data.top)) return emptyRecords();
    const num = v => (Number.isFinite(v) && v > 0 ? v : 0);
    const top = data.top
      .filter(e => e && typeof e.name === 'string' && Number.isFinite(e.score))
      .map(e => ({ name: e.name.slice(0, NAME_MAX), score: e.score, lines: num(e.lines), combo: num(e.combo), level: num(e.level) || 1 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, RECORDS_MAX);
    return { top, bestCombo: num(data.bestCombo), maxLines: num(data.maxLines) };
  } catch (e) {
    return emptyRecords();
  }
}

function saveRecords(records) {
  try { localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (e) { /* sin persistencia */ }
}

function loadPlayerName() {
  try { return localStorage.getItem(PLAYER_KEY) || ''; } catch (e) { return ''; }
}

function cleanName(name) {
  return name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
}

// Posición (0-based) que ocuparía `value` en el top, o -1 si no entra.
// Con empate, la puntuación nueva queda por debajo de la antigua.
function recordRank(top, value) {
  if (value <= 0) return -1;
  const i = top.findIndex(e => value > e.score);
  if (i !== -1) return i;
  return top.length < RECORDS_MAX ? top.length : -1;
}

// Al acabar la partida: actualiza mejor combo y líneas máximas (no dependen del top 5)
function updateBests() {
  const records = loadRecords();
  lastNewBests = { combo: maxCombo > records.bestCombo, lines: lines > records.maxLines };
  if (lastNewBests.combo) records.bestCombo = maxCombo;
  if (lastNewBests.lines) records.maxLines = lines;
  if (lastNewBests.combo || lastNewBests.lines) saveRecords(records);
}

// Guarda en el top la partida pendiente con el nombre escrito; devuelve su posición o -1
function commitPendingRecord() {
  if (!pendingEntry) return -1;
  const name = cleanName(playerNameInput.value) || 'Jugador';
  const records = loadRecords();
  const entry = { ...pendingEntry, name };
  pendingEntry = null;
  const rank = recordRank(records.top, entry.score);
  if (rank === -1) return -1; // p. ej. otra pestaña llenó el top mientras tanto
  records.top.splice(rank, 0, entry);
  records.top.length = Math.min(records.top.length, RECORDS_MAX);
  saveRecords(records);
  try { localStorage.setItem(PLAYER_KEY, name); } catch (e) { /* sin persistencia */ }
  return rank;
}

// Dibuja la tabla del top 5 y las mejores marcas en `container`.
// `highlight`: índice de fila a resaltar; con una partida pendiente se inserta y se resalta ella.
function renderRecords(container, highlight = -1) {
  const records = loadRecords();
  const rows = records.top.slice();
  if (pendingEntry) {
    const rank = recordRank(rows, pendingEntry.score);
    if (rank !== -1) {
      rows.splice(rank, 0, { ...pendingEntry, name: cleanName(playerNameInput.value) || '…' });
      highlight = rank;
    }
  }
  rows.length = Math.min(rows.length, RECORDS_MAX);

  container.textContent = '';
  const table = document.createElement('table');
  const head = table.createTHead().insertRow();
  ['#', 'NOMBRE', 'PUNTOS', 'LÍNEAS', 'COMBO'].forEach(t => {
    const th = document.createElement('th');
    th.textContent = t;
    head.appendChild(th);
  });
  const body = table.createTBody();
  for (let i = 0; i < RECORDS_MAX; i++) {
    const e = rows[i];
    const tr = body.insertRow();
    if (!e) tr.className = 'empty';
    else if (i === highlight) tr.className = 'highlight';
    const cells = e
      ? [i + 1, e.name, e.score.toLocaleString(), e.lines, e.combo ? `x${e.combo}` : '—']
      : [i + 1, '—', '—', '—', '—'];
    cells.forEach(v => { tr.insertCell().textContent = v; }); // textContent: el nombre no se interpreta como HTML
  }
  container.appendChild(table);

  const bests = document.createElement('div');
  bests.className = 'records-bests';
  const addBest = (label, value, isNew) => {
    const span = document.createElement('span');
    span.append(`${label}: `);
    const strong = document.createElement('strong');
    strong.textContent = value;
    span.appendChild(strong);
    if (isNew) {
      const badge = document.createElement('span');
      badge.className = 'new-badge';
      badge.textContent = '¡NUEVO!';
      span.appendChild(badge);
    }
    bests.appendChild(span);
  };
  const showNew = container === gameoverRecordsEl;
  addBest('Mejor combo', records.bestCombo ? `x${records.bestCombo}` : '—', showNew && lastNewBests.combo);
  addBest('Máx. líneas', records.maxLines, showNew && lastNewBests.lines);
  container.appendChild(bests);
}

// Mensaje bajo la puntuación cuando no se entra en el top
function updateRecordMiss() {
  const top = loadRecords().top;
  const miss = !pendingEntry && gameOver && recordRank(top, score) === -1 && nameEntry.classList.contains('hidden');
  recordMissEl.classList.toggle('hidden', !miss);
  if (miss) {
    recordMissEl.textContent = top.length >= RECORDS_MAX
      ? `No entra en el top ${RECORDS_MAX} (mínimo: ${top[RECORDS_MAX - 1].score.toLocaleString()})`
      : 'Sin puntos no hay récord';
  }
}

function saveNameFromForm() {
  const rank = commitPendingRecord();
  nameEntry.classList.add('hidden');
  playerNameInput.blur();
  renderRecords(gameoverRecordsEl, rank);
  updateRecordMiss();
}

// Borrar récords en dos pasos (sin diálogos del navegador): el primer clic pide confirmación
let resetConfirmTimer = null;
function onResetRecordsClick(btn) {
  if (!btn.classList.contains('confirm')) {
    resetRecordsBtns.forEach(b => { b.classList.remove('confirm'); b.textContent = 'Borrar récords'; });
    btn.classList.add('confirm');
    btn.textContent = '¿Seguro? Pulsa otra vez';
    clearTimeout(resetConfirmTimer);
    resetConfirmTimer = setTimeout(() => {
      btn.classList.remove('confirm');
      btn.textContent = 'Borrar récords';
    }, 3000);
    return;
  }
  clearTimeout(resetConfirmTimer);
  btn.classList.remove('confirm');
  btn.textContent = 'Borrar récords';
  try { localStorage.removeItem(RECORDS_KEY); } catch (e) { /* sin persistencia */ }
  lastNewBests = { combo: false, lines: false };
  if (gameOver && !onStartScreen) {
    // La partida recién terminada vuelve a contar para el top y las marcas vacías
    updateBests();
    if (score > 0) showNameEntry();
    renderRecords(gameoverRecordsEl);
    updateRecordMiss();
  }
  renderRecords(startRecordsEl);
}

function showNameEntry() {
  pendingEntry = { score, lines, combo: maxCombo, level };
  recordRankEl.textContent = recordRank(loadRecords().top, score) + 1;
  if (!cleanName(playerNameInput.value)) playerNameInput.value = loadPlayerName();
  nameEntry.classList.remove('hidden');
  playerNameInput.focus();
  playerNameInput.select();
}

// El overlay compartido: muestra las piezas de GAME OVER o las oculta (PAUSA)
function setGameOverOverlay(visible) {
  [gameoverRecordsEl, menuBtn, gameoverResetBtn].forEach(el => el.classList.toggle('hidden', !visible));
  if (!visible) {
    nameEntry.classList.add('hidden');
    recordMissEl.classList.add('hidden');
  }
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  updateBests();
  setGameOverOverlay(true);
  nameEntry.classList.add('hidden');
  overlay.classList.remove('hidden');
  if (recordRank(loadRecords().top, score) !== -1) showNameEntry();
  renderRecords(gameoverRecordsEl);
  updateRecordMiss();
}

function showStartScreen() {
  commitPendingRecord();
  onStartScreen = true;
  cancelAnimationFrame(animId);
  overlay.classList.add('hidden');
  abilityMenu.classList.add('hidden');
  menuOpen = false;
  renderRecords(startRecordsEl);
  startScreen.classList.remove('hidden');
}

function startGame() {
  onStartScreen = false;
  startScreen.classList.add('hidden');
  init();
}

// ---- Menú de pausa ----
function openPauseMenu() {
  if (gameOver || paused || menuOpen) return;
  paused = true;
  cancelAnimationFrame(animId);
  showPauseControls(false);
  updateStartLevelUI();
  pauseMenu.classList.remove('hidden');
  resumeBtn.focus();
}

function closePauseMenu() {
  if (!paused) return;
  paused = false;
  hidePauseMenu();
  inputLockUntil = performance.now() + INPUT_GRACE_MS;
  lastTime = performance.now();
  loop(lastTime);
}

function hidePauseMenu() {
  pauseMenu.classList.add('hidden');
  // Sin foco en los botones: Espacio/Enter no deben volver a activarlos
  if (pauseMenu.contains(document.activeElement)) document.activeElement.blur();
}

function showPauseControls(show) {
  pauseControls.classList.toggle('hidden', !show);
  controlsBtn.setAttribute('aria-expanded', String(show));
  controlsBtn.textContent = show ? 'Ocultar controles' : 'Ver controles';
}

function changeStartLevel(delta) {
  const value = Math.min(START_LEVEL_MAX, Math.max(1, startLevel + delta));
  if (value === startLevel) { sfx.denied(); return; }
  startLevel = value;
  try { localStorage.setItem(START_LEVEL_KEY, String(startLevel)); } catch (e) { /* sin persistencia */ }
  updateStartLevelUI();
}

function updateStartLevelUI() {
  startLevelEl.textContent = startLevel;
  startLevelHint.textContent = startLevel === baseLevel
    ? 'Se aplica al reiniciar'
    : `Reinicia para empezar en el nivel ${startLevel}`;
}

// Mueve el foco entre los botones visibles del menú (↑/↓, con vuelta)
function moveMenuFocus(dir) {
  const btns = [...pauseMenu.querySelectorAll('button')].filter(b => b.offsetParent !== null);
  const i = btns.indexOf(document.activeElement);
  const n = i < 0 ? (dir > 0 ? 0 : btns.length - 1) : (i + dir + btns.length) % btns.length;
  btns[n].focus();
}

// Teclado con el menú de pausa abierto: el juego no recibe ninguna tecla
function handlePauseKey(e) {
  const toggle = e.code === 'KeyP' || e.code === 'Escape';
  if (e.repeat && toggle) return; // mantener Esc/P no debe abrir y cerrar en bucle
  switch (e.code) {
    case 'KeyP':
    case 'Escape':
      closePauseMenu();
      break;
    case 'KeyM':
      toggleMute();
      break;
    case 'ArrowUp':
      moveMenuFocus(-1);
      break;
    case 'ArrowDown':
      moveMenuFocus(1);
      break;
    case 'ArrowLeft':
      changeStartLevel(-1);
      break;
    case 'ArrowRight':
      changeStartLevel(1);
      break;
    case 'Enter':
    case 'NumpadEnter':
    case 'Space':
      // Se activa a mano (y se cancela la acción nativa) para que no haya doble clic
      e.preventDefault();
      if (!e.repeat && pauseMenu.contains(document.activeElement)) document.activeElement.click();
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
  baseLevel = startLevel;
  level = baseLevel;
  paused = false;
  gameOver = false;
  dropInterval = speedFor(level);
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
  maxCombo = 0;
  pendingEntry = null;
  abilityMenu.classList.add('hidden');
  hidePauseMenu();
  // Reiniciar desde el menú: que el Enter/Espacio pulsado no mueva la pieza nueva
  inputLockUntil = performance.now() + INPUT_GRACE_MS;
  queue = Array.from({ length: QUEUE_SIZE }, () => randomPiece());
  popups = [];
  flashes = [];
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
  // Escribiendo el nombre del récord: las teclas son del campo de texto, no del juego
  if (e.target === playerNameInput) return;
  // Evita que las flechas/Espacio muevan el scroll mientras se juega
  if (SCROLL_KEYS.includes(e.code)) e.preventDefault();
  ensureAudio();
  // Pantalla de inicio: Enter/Espacio empiezan la partida
  if (onStartScreen) {
    if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      e.preventDefault(); // evita que el botón enfocado reciba también el Enter
      startGame();
    } else if (e.code === 'KeyM') toggleMute();
    return;
  }
  // Con un menú abierto, toda tecla pulsada queda bloqueada para el juego hasta soltarla
  if (menuOpen || paused) blockedKeys.add(e.code);
  // Con el menú de habilidades abierto solo valen 1–5, Esc y E
  if (menuOpen) {
    const m = e.code.match(/^(?:Digit|Numpad)([1-9])$/);
    if (m && ABILITIES[m[1] - 1]) useAbility(ABILITIES[m[1] - 1].id);
    else if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyE')) closeAbilityMenu();
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  if (paused) { handlePauseKey(e); return; }
  if (e.code === 'KeyM') { toggleMute(); return; }
  if (gameOver) return;
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (!e.repeat) openPauseMenu();
    return;
  }
  // Bloqueo al volver de un menú (teclas aún pulsadas o tiempo de gracia)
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

document.addEventListener('keyup', e => {
  blockedKeys.delete(e.code);
  // Espacio activa los botones al soltarlo: ya lo hizo handlePauseKey() en el keydown
  if (e.code === 'Space' && pauseMenu.contains(e.target)) e.preventDefault();
});
// Si la ventana pierde el foco no llegarán los keyup: se libera todo
window.addEventListener('blur', () => blockedKeys.clear());

restartBtn.addEventListener('click', () => {
  ensureAudio();
  restartBtn.blur();
  commitPendingRecord(); // si no pulsó "Guardar", el récord se guarda con el nombre escrito
  init();
});
resumeBtn.addEventListener('click', closePauseMenu);
pauseRestartBtn.addEventListener('click', () => {
  ensureAudio();
  init();
});
controlsBtn.addEventListener('click', () =>
  showPauseControls(pauseControls.classList.contains('hidden')));
levelDownBtn.addEventListener('click', () => changeStartLevel(-1));
levelUpBtn.addEventListener('click', () => changeStartLevel(1));
startBtn.addEventListener('click', () => {
  ensureAudio();
  startBtn.blur();
  startGame();
});
menuBtn.addEventListener('click', () => {
  menuBtn.blur();
  showStartScreen();
});
nameForm.addEventListener('submit', e => {
  e.preventDefault();
  saveNameFromForm();
});
// Vista previa en vivo del nombre en la fila resaltada
playerNameInput.addEventListener('input', () => renderRecords(gameoverRecordsEl));
resetRecordsBtns.forEach(btn => btn.addEventListener('click', () => onResetRecordsClick(btn)));
themeToggle.addEventListener('click', () => {
  toggleTheme();
  themeToggle.blur(); // evita que Espacio/Enter reactiven el interruptor
});

// ---- Controles táctiles ----
// Solo con puntero principal táctil (móvil/tablet); en el PC no cambia nada
const IS_TOUCH = window.matchMedia('(pointer: coarse)').matches;
const TOUCH_REPEAT_DELAY = 170; // ms antes de empezar a repetir al mantener pulsado

// Simula una tecla: así el botón pasa por el mismo keydown/keyup que el teclado
// (respeta pausa, menús, blockedKeys e inputLockUntil)
function sendKey(type, code, repeat = false) {
  document.dispatchEvent(new KeyboardEvent(type, { code, repeat, bubbles: true }));
}

function setupTouchControls() {
  document.documentElement.classList.add('touch');
  // TEMA y SKIN no caben en el panel compacto: pasan al menú de pausa
  const extras = document.getElementById('pause-extras');
  extras.append(document.getElementById('theme-section'), document.getElementById('skin-section'));

  document.querySelectorAll('.touch-btn').forEach(btn => {
    const code = btn.dataset.key;
    const repeatMs = Number(btn.dataset.repeat) || 0;
    let delayId = null, repeatId = null, pointerId = null;

    const release = () => {
      if (pointerId === null) return;
      pointerId = null;
      clearTimeout(delayId);
      clearInterval(repeatId);
      btn.classList.remove('pressed');
      sendKey('keyup', code);
    };

    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); // sin foco, sin ratón emulado ni zoom por doble toque
      if (pointerId !== null) return;
      pointerId = e.pointerId;
      // Captura: el botón recibe el pointerup aunque el dedo se deslice fuera
      try { btn.setPointerCapture(e.pointerId); } catch (err) { /* puntero ya inactivo */ }
      btn.classList.add('pressed');
      sendKey('keydown', code);
      if (repeatMs) {
        delayId = setTimeout(() => {
          repeatId = setInterval(() => sendKey('keydown', code, true), repeatMs);
        }, TOUCH_REPEAT_DELAY);
      }
    });
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
    btn.addEventListener('contextmenu', e => e.preventDefault()); // pulsación larga
  });
}

if (IS_TOUCH) setupTouchControls();

buildSkinPicker();
applySkin(loadSkin());
applyTheme(loadTheme());
updateSoundState();
init();
showStartScreen();
