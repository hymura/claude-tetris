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
- **Menú de pausa**: `P`/`Esc` → `openPauseMenu()` (pone `paused`, cancela el frame y muestra `#pause-menu`); `closePauseMenu()` reanuda con `loop()`. Con `paused`, el `keydown` solo llama a `handlePauseKey()` (↑/↓ foco, ←/→ nivel inicial, Enter/Espacio activan el botón con foco). `startLevel` (1–`START_LEVEL_MAX`, en `localStorage`) **no** lo reinicia `init()`: `init()` lo copia en `baseLevel` y `level = baseLevel + floor(lines / 10)`; la velocidad sale de `speedFor(level)`.
- **Bloqueo de entradas**: toda tecla pulsada con un menú abierto (pausa o habilidades) entra en `blockedKeys` y el juego la ignora hasta su `keyup`; además, al cerrar un menú o reiniciar se ignoran las teclas del juego durante `INPUT_GRACE_MS` (`inputLockUntil`).
- **Overlay de fin**: `#overlay` solo se usa para GAME OVER (la pausa tiene su propio `#pause-menu`); `setGameOverOverlay(visible)` muestra u oculta las piezas solo de GAME OVER (récords, nombre, botón Inicio, borrar).
- **Pantalla de inicio y récords**: al cargar se llama a `init()` y luego a `showStartScreen()` (cancela el frame; `onStartScreen` hace que el `keydown` solo acepte Enter/Espacio/M). `startGame()` la oculta y llama a `init()`. Los récords viven en `localStorage` (`RECORDS_KEY`, `{ top, bestCombo, maxLines }`, leídos siempre con `loadRecords()`, que valida). `maxCombo` (multiplicador, se actualiza en `scoreClear()` y entra en `takeSnapshot()`) se reinicia en `init()`. En `endGame()`: `updateBests()` + si `recordRank()` ≠ -1, `showNameEntry()` crea `pendingEntry`, que `commitPendingRecord()` guarda (al enviar el formulario, al reiniciar o al ir al inicio). `renderRecords(container, highlight)` construye la tabla con `textContent` (los nombres no se interpretan como HTML). El `keydown` ignora las teclas cuyo destino es `#player-name`.
- **Skins**: `SKINS` (retro, neon, pastel, pixel) define por skin `colors` (paleta con el mismo orden que `PIECES` + power-up) y `drawCell(context, px, py, size, color)`. `COLORS` es `let` y apunta a `skin.colors`; `applySkin(id)` los cambia, pone `data-skin` en `<html>` (la CSS de Neon fuerza fondo negro), relee `--grid`/`--ghost-alpha` y redibuja. `drawBlock` y `drawPowerBlock` delegan en `skin.drawCell`; si una skin usa `shadowBlur` debe dejarlo a 0 al terminar. Preferencia en `localStorage` (`tetris-skin`). Al añadir una pieza, añade su color a la paleta de **todas** las skins.
- **Controles táctiles**: solo si `matchMedia('(pointer: coarse)')` (`IS_TOUCH`); `setupTouchControls()` pone la clase `.touch` en `<html>` (toda la CSS móvil cuelga de ella) y mueve `#theme-section` y `#skin-section` a `#pause-extras`. Cada `.touch-btn` de `#touch-controls` tiene `data-key` (un `e.code`) y opcional `data-repeat` (ms); `sendKey()` despacha `keydown`/`keyup` sintéticos en `document`, así pasan por el mismo `keydown` (pausa, menús, `blockedKeys`, `inputLockUntil`). Mantener pulsado repite tras `TOUCH_REPEAT_DELAY`. `updateSoundState()` también actualiza `#touch-sound`. En móvil, `#board` se escala por CSS (el canvas sigue siendo 300×600) y los `.overlay` pasan a `position: fixed`.

## Acoplamientos entre archivos

- `index.html` carga `style.css?v=N` y `game.js?v=N` para saltarse la caché (GitHub Pages cachea 10 min): al publicar cambios en CSS o JS, sube `N` en los dos.
- El tamaño del `<canvas id="board">` en `index.html` (300×600) debe coincidir con `COLS × BLOCK` y `ROWS × BLOCK` de `game.js`.
- `#next-canvas` (120×80) dibuja la pieza centrada con celdas de 24 px (`drawCentered()` en `drawNext()`): la pieza más alta (3 filas = 72 px) debe caber en su altura.
- `game.js` obtiene los elementos por id (`board`, `next-canvas`, `score`, `lines`, `level`, `combo`, `power`, `sound-state`, `overlay`, `overlay-title`, `overlay-score`, `restart-btn`, `energy-bar`, `energy-fill`, `ability-status`, `queue-section`, `queue-canvas`, `hold-section`, `hold-canvas`, `ability-menu`, `ability-list`, `pause-menu`, `resume-btn`, `pause-restart-btn`, `controls-btn`, `pause-controls`, `start-level`, `start-level-hint`, `level-down`, `level-up`, `start-screen`, `start-btn`, `start-records`, `gameover-records`, `name-entry`, `name-form`, `player-name`, `record-rank`, `record-miss`, `menu-btn`, `gameover-reset`, `skin-picker`, `theme-section`, `skin-section`, `pause-extras`, `touch-controls`, `touch-sound`, más la clase `.reset-records-btn`); renombrar ids en el HTML rompe el juego.
- `#queue-canvas` (120×160) se divide en `QUEUE_SIZE` franjas con celdas de 12 px; `#hold-canvas` (120×60) usa celdas de 15 px.
- La lista de controles aparece en `index.html` (panel lateral, `#pause-controls` y la botonera `#touch-controls`), en el `keydown` de `game.js` y en las tablas del `README.md` (teclado y táctil): si cambias controles, actualiza todos.
