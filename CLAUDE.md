# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Tetris en JavaScript vanilla + Canvas 2D. Tres archivos (`index.html`, `style.css`, `game.js`), sin dependencias, sin `package.json`, sin build, sin linter y sin tests. Los textos de UI, comentarios y README están en español: mantén ese idioma.

## Ejecutar

No hay nada que compilar. Abrir `index.html` en el navegador o servirlo en local:

```powershell
start index.html
# o, recomendado:
python -m http.server 8000   # luego http://localhost:8000
```

No hay suite de tests: la verificación es manual, jugando en el navegador.

## Arquitectura (`game.js`)

- **Estado global mutable** en variables de módulo (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `animId`…). `init()` las reinicia todas y es también el handler del botón "Reiniciar"; cualquier estado nuevo debe inicializarse ahí.
- **Índice de pieza = valor de celda = índice de color.** En `PIECES[type]` las celdas no vacías contienen el propio `type` (1–8), y ese mismo número se guarda en `board` al fijar la pieza y se usa para indexar `COLORS`. Al añadir o cambiar piezas hay que mantener alineados `PIECES` y `COLORS` (`randomPiece()` usa `PIECES.length - 1`).
- **Power-ups (`POWER_CELL = 9`)**: está en `COLORS` pero **no** en `PIECES` (así `randomPiece()` no lo sortea). La pieza es `{ type: 9, power: 'bomb'|'ray'|'tint'|'gravity'|'freeze', shape: [[9]] }`, se genera con `powerPiece()` cuando `pendingPower` (cada `POWER_EVERY` líneas, ver `nextPowerAt`) y se dibuja con `drawPowerBlock()`. Al fijarse, `applyPower()` sustituye a `merge()`: nunca queda en `board`. `freezeMs` se descuenta con el `dt` de `loop()`.
- **Pieza Tuerca (`NUT = 8`)**: anillo 3×3 con el centro a 0. El círculo del hueco se dibuja aparte con `drawNutHole()` solo en la pieza actual, la fantasma y la vista previa; en `board` solo quedan las 8 celdas grises.
- **Ciclo de vida de una pieza**: `spawn()` (mueve `next` → `current`; si colisiona al aparecer → `endGame()`) → caída en `loop()` / `softDrop()` / `hardDrop()` → `lockPiece()` = `isTSpin()` + `merge()` (o `applyPower()`) + `clearLines()` + `scoreClear()` + `spawn()`. Las piezas se dibujan con `drawPiece()` (normal, tuerca o power-up).
- **Colisiones**: todo movimiento/rotación pasa por `collide(shape, x, y)`; permite `y < 0` (por encima del tablero). La rotación (`tryRotate`) usa `rotateCW` + kicks horizontales `[0, -1, 1, -2, 2]`, no SRS.
- **Bucle**: `requestAnimationFrame` con acumulador de tiempo contra `dropInterval`. Pausa y game over cancelan el frame con `cancelAnimationFrame(animId)`; al reanudar se llama a `loop()` directamente.
- **Puntuación/nivel**: `clearLines()` solo elimina filas y devuelve cuántas; todo se recalcula en `scoreClear(cleared, tSpin)`: base (`LINE_SCORES` o `TSPIN_SCORES`) × `level` × B2B (`b2b`) × combo (`combo + 1`) + Perfect Clear; nivel cada 10 líneas, `dropInterval = max(100, 1000 − (level−1)·90)`. T-spin usa `lastMoveRotate` (true solo si el último movimiento exitoso fue una rotación) + regla de 3 esquinas.
- **Efectos**: `popups` (texto flotante) y `flashes` (destellos) se actualizan en `updateEffects(dt)` y se dibujan en `drawEffects()` al final de `draw()`; `shakeBoard()` usa la clase CSS `.shake`. Sonido con Web Audio en `sfx`/`playTone()`; el `AudioContext` se crea en el primer gesto (`ensureAudio()`) y `muted` se guarda en `localStorage`. Soft drop suma 1/fila, hard drop 2/celda. `updateHUD()` refresca el DOM.
- **Habilidades cargables**: `energy` (0–`ENERGY_MAX`) sube en `scoreClear()` vía `addEnergy()`. `E` abre `#ability-menu` (`openAbilityMenu()` cancela el frame como la pausa; `closeAbilityMenu()` reanuda con `loop()`); `useAbility(id)` = `canUseAbility()` + `applyAbility()` y solo entonces gasta la energía. Las habilidades están en `ABILITIES` (sus botones se generan en JS). Detrás de `next` hay una cola `queue` (`QUEUE_SIZE`, se repone en `takeFromQueue()`), que muestra VISIÓN mientras `previewPieces > 0`. DESHACER restaura `lastSnapshot`, tomada por `takeSnapshot()` al principio de `lockPiece()` (solo un nivel; la energía no se restaura). LENTO usa `slowMs` y `SLOW_FACTOR` en `loop()`. RESERVA guarda `held`, que se saca con `C` (`releaseHeld()`). Las piezas se recrean en posición de aparición con `makePiece(type, power)` / `freshCopy()`.
- **Skins (`SKINS`)**: `retro` | `neon` | `pastel` | `pixel`, cada una con `name`, `colors` (paleta de 10 entradas alineada con `PIECES` + power-up), `boardBg`/`grid` (`null` = los del tema) y `drawBlock(context, px, py, size, color, alpha)`; opcionales `glow` (Neón: `shadowBlur` vía `setGlow()`/`clearGlow()`, que hay que resetear siempre tras dibujar), `radius` (Pastel, `roundedRectPath()`) e `iconColor`. **`COLORS` es `let`** y apunta a `skin.colors` de la skin activa: añadir una pieza obliga a añadir su color en **todas** las paletas. Todo bloque pasa por `drawSkinBlock()` (lo usan `drawBlock()` y `drawPowerBlock()`). `applySkin(id)` cambia `skin`/`COLORS`, pone `data-skin` en `<html>`, el fondo inline de los 4 canvas y redibuja; `changeSkin()` además guarda en `localStorage` (`tetris-skin`). La skin es una preferencia (no se toca en `init()`) y es independiente del tema claro/oscuro (`data-theme`).
- **Menú de pausa**: `P`/`Esc` llaman a `togglePause()` → `openPauseMenu()` (cancela el frame, muestra `#pause-menu`) / `resumeGame()` (oculta el menú, fija `inputLockUntil = now + RESUME_LOCK_MS` y llama a `loop()`). Con `paused` el `keydown` delega en `handlePauseKey()` y hace `return` antes de cualquier acción de juego; las teclas pulsadas en el menú van a `blockedKeys` y se ignoran en el juego hasta su `keyup` (o al perder el foco la ventana). Las opciones son los elementos `.pause-item` (`data-action` = `resume`/`restart`/`controls`/`level`), en ese orden; `pauseIndex` marca la seleccionada (`.selected`) y `activatePauseItem()` las ejecuta. `mousedown` con `preventDefault` evita que los botones del menú tomen el foco. `#pause-menu` cubre solo el tablero (`width: 302px` en `style.css`, ligado al ancho del canvas) para que el panel lateral siga accesible con el ratón durante la pausa. Estado: `pauseIndex`, `controlsOpen`, `inputLockUntil` (inicializados en `init()`).
- **Nivel inicial**: `startLevel` (1–`START_LEVEL_MAX`, en `localStorage` `tetris-start-level`, cargado con `loadStartLevel()`) es una preferencia, no estado de partida: `init()` lo copia a `gameStartLevel`, y `scoreClear()` calcula `level = gameStartLevel + floor(lines / 10)`, así cambiarlo en pausa solo afecta a la próxima partida. La velocidad sale de `dropIntervalFor(level)`.
- **Overlay de GAME OVER**: `#overlay` (con `#overlay-title`/`#overlay-score`) solo se usa para GAME OVER; la pausa tiene su propio `#pause-menu`.

## Acoplamientos entre archivos

- El tamaño del `<canvas id="board">` en `index.html` (300×600) debe coincidir con `COLS × BLOCK` y `ROWS × BLOCK` de `game.js`.
- `#next-canvas` (120×80) dibuja la pieza centrada con celdas de 24 px (`drawCentered()` en `drawNext()`): la pieza más alta (3 filas = 72 px) debe caber en su altura.
- `game.js` obtiene los elementos por id (`board`, `next-canvas`, `score`, `lines`, `level`, `combo`, `power`, `sound-state`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`, `energy-bar`, `energy-fill`, `ability-status`, `queue-section`, `queue-canvas`, `hold-section`, `hold-canvas`, `ability-menu`, `ability-list`, `skin-select`, `pause-menu`, `pause-controls`, `pause-controls-btn`, `start-level-value`, `start-level-dec`, `start-level-inc`); renombrar ids en el HTML rompe el juego. Las opciones del menú de pausa se buscan por la clase `.pause-item` dentro de `#pause-menu`.
- `#queue-canvas` (120×160) se divide en `QUEUE_SIZE` franjas con celdas de 12 px; `#hold-canvas` (120×60) usa celdas de 15 px.
- La lista de controles aparece en `index.html` (panel lateral y lista `#pause-controls` del menú de pausa), en el `keydown`/`handlePauseKey()` de `game.js` y en la tabla del `README.md`: si cambias controles, actualiza todos.
