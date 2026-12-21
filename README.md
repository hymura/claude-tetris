# Tetris

Implementación del clásico **Tetris** en JavaScript vanilla, usando HTML5 Canvas y CSS. Sin dependencias externas, sin frameworks, sin proceso de build: solo abrir y jugar.

![Tech](https://img.shields.io/badge/HTML5-Canvas-orange)
![Tech](https://img.shields.io/badge/CSS3-blueviolet)
![Tech](https://img.shields.io/badge/JavaScript-Vanilla-yellow)

---

## Tabla de contenidos

- [Tetris](#tetris)
  - [Tabla de contenidos](#tabla-de-contenidos)
  - [Qué hace el proyecto](#qué-hace-el-proyecto)
  - [Tabla de récords](#tabla-de-récords)
  - [Cómo ejecutar el juego](#cómo-ejecutar-el-juego)
    - [Opción 1: abrir el archivo directamente](#opción-1-abrir-el-archivo-directamente)
    - [Opción 2: servidor local (recomendado)](#opción-2-servidor-local-recomendado)
  - [Controles](#controles)
  - [Cómo funciona](#cómo-funciona)
    - [1. `index.html`](#1-indexhtml)
    - [2. `style.css`](#2-stylecss)
    - [3. `game.js`](#3-gamejs)
    - [Flujo del juego](#flujo-del-juego)
  - [Tecnologías](#tecnologías)
  - [Estructura del proyecto](#estructura-del-proyecto)
  - [Personalización](#personalización)
  - [Licencia](#licencia)

---

## Qué hace el proyecto

Es una versión jugable del Tetris clásico con todas las mecánicas que esperarías:

- Tablero de **10 × 20** celdas.
- Las **7 piezas estándar** (I, O, T, S, Z, J, L) con colores diferenciados.
- Una pieza reto, la **Tuerca**: un anillo 3×3 con el centro vacío (dibujado como un círculo). Al fijarla deja un hueco encerrado que no se puede rellenar hasta limpiar la fila de encima o de debajo. Aparece con la misma probabilidad que las demás.
- **Rotación** con _wall kicks_ básicos (pequeños desplazamientos para que la pieza pueda rotar pegada a la pared).
- **Soft drop** (bajada acelerada) y **hard drop** (caída instantánea).
- **Pieza fantasma** (_ghost piece_): muestra dónde aterrizará la pieza actual.
- **Vista previa** de la siguiente pieza.
- **Sistema de puntuación** clásico de Tetris (100 / 300 / 500 / 800 multiplicado por nivel).
- **Niveles** que aumentan cada 10 líneas (a partir del nivel inicial elegido) y aceleran la caída.
- **Combos y bonus**: combo encadenado, T-spin, Back-to-Back y Perfect Clear (ver abajo).
- **Power-ups**: cada 5 líneas aparece un bloque especial con un efecto (ver abajo).
- **Habilidades cargables**: una barra de energía que se llena limpiando líneas y permite elegir una habilidad (ver abajo).
- **Efectos visuales y sonoros**: textos flotantes, destellos, sacudida del tablero y sonidos sintetizados con Web Audio (sin archivos de audio). Se silencian con `M`.
- **Menú de pausa** (`P` o `Esc`): reanudar, reiniciar sin recargar, ver los controles y elegir el **nivel inicial** (1–15, se guarda en `localStorage`). Mientras está abierto, las teclas no mueven la pieza.
- **Game Over** con opción de reinicio.
- **Pantalla de inicio** y **tabla de récords local** (top 5 con nombre, mejor combo y líneas máximas), guardada en `localStorage` (ver abajo).

### Puntuación avanzada

| Bonus             | Cómo se consigue                                                         | Efecto                                     |
| ----------------- | ------------------------------------------------------------------------ | ------------------------------------------ |
| **Combo**         | Limpiar líneas en fijaciones consecutivas                                | Multiplica la jugada por x2, x3, x4…       |
| **T-spin**        | Encajar la T rotándola como último movimiento, con 3 de sus 4 esquinas ocupadas | Tabla propia: 400 / 800 / 1200 / 1600 (0–3 líneas) |
| **Back-to-Back**  | Dos limpiezas "difíciles" seguidas (Tetris o T-spin con líneas)          | ×1.5                                       |
| **Perfect Clear** | Dejar el tablero completamente vacío                                     | +2000 × nivel                              |

Fórmula: `base × nivel × (B2B ? 1.5 : 1) × combo` + Perfect Clear. Fijar una pieza sin limpiar líneas reinicia el combo; una limpieza normal de 1–3 líneas rompe el B2B.

### Power-ups

Cada 5 líneas, la siguiente pieza es un **bloque 1×1 especial** (se ve en NEXT y en el panel POWER-UP). Su efecto se dispara al fijarlo, en esa posición; el bloque no queda en el tablero.

| Power-up     | Efecto                                                                                 |
| ------------ | -------------------------------------------------------------------------------------- |
| ✸ **Bomba**    | Destruye el área 3×3 a su alrededor                                                    |
| ⚡ **Rayo**     | Limpia su fila y su columna completas                                                  |
| ◐ **Tinte**    | Elimina todos los bloques del color sobre el que cae (si cae al suelo, el más abundante) |
| ▼ **Gravedad** | Compacta cada columna hacia abajo, rellenando huecos (puede completar líneas)          |
| ❄ **Congelar** | Detiene la caída automática durante 5 s de juego (la pausa no lo consume)              |

Cada bloque destruido da `10 × nivel` puntos. Un power-up que no completa líneas no rompe el combo.

### Habilidades cargables

La barra **ENERGÍA** del panel se llena al limpiar líneas: +10 / 25 / 40 / 60 por 1–4 líneas a la vez, y +15 extra por T-spin. Cuando llega al 100 %, pulsa `E`: el juego se detiene y eliges una habilidad con `1`–`5` (o con el ratón). `Esc` cierra el menú sin gastar la energía. Usar una habilidad vacía la barra.

| Habilidad       | Efecto                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------ |
| ◎ **Visión**    | Muestra las 5 siguientes piezas (NEXT + panel PRÓXIMAS) durante las 10 piezas siguientes          |
| ⇄ **Cambio**    | Cambia la pieza actual por otra al azar de distinto tipo                                          |
| ⧗ **Lento**     | La caída automática va al 35 % de velocidad durante 10 s de juego                                 |
| ↶ **Deshacer**  | Devuelve el tablero, la puntuación y las piezas a como estaban antes de fijar la última pieza      |
| ⊡ **Reserva**   | Guarda la pieza actual en RESERVA; pulsa `C` para sacarla (la pieza en juego pasa a ser la siguiente) |

Las opciones que no se pueden usar en ese momento aparecen desactivadas: Cambio con un power-up en juego, Deshacer si no hay nada que deshacer (solo se guarda la última colocación, y se pierde al usar la reserva) y Reserva si ya hay una pieza guardada. Deshacer no devuelve la energía.

### Skins

El selector **SKIN** del panel lateral cambia la apariencia de los bloques y del fondo de los canvas (tablero, NEXT, PRÓXIMAS y RESERVA) al instante, sin recargar y también con el juego en pausa o terminado. La elección se guarda en `localStorage` (clave `tetris-skin`).

| Skin          | Aspecto                                                                                 |
| ------------- | --------------------------------------------------------------------------------------- |
| **Retro**     | Bloques cuadrados de colores planos con una franja de brillo (el estilo clásico, por defecto) |
| **Neón**      | Fondo negro y bloques con contorno brillante y resplandor (`shadowBlur`)                |
| **Pastel**    | Colores suaves y bloques con esquinas redondeadas                                       |
| **Pixel art** | Bloques con bordes claros/oscuros y un tramado de "píxeles" sobre cada celda            |

Las skins conviven con el interruptor **TEMA** claro/oscuro: la skin decide los bloques (y, en Neón, el fondo negro del tablero) y el tema el resto de la interfaz.

---

## Tabla de récords

Las mejores puntuaciones se guardan en el navegador (`localStorage`, clave `tetris-records`):

- **Top 5** con nombre del jugador, puntos y líneas (al pasar el ratón por una fila se ve también el nivel, el combo máximo y la fecha).
- **Mejor combo** y **líneas máximas** conseguidas en cualquier partida (se actualizan aunque la partida no entre en el top).

Al abrir el juego aparece una **pantalla de inicio** con la tabla; la partida empieza con el botón **JUGAR** o con `Enter`.

En el **Game Over**, si la puntuación entra en el top 5 se pide el nombre (máx. 12 caracteres, precargado con el último usado) y se guarda con **Guardar** o `Enter`; si además supera al 1.º aparece **¡Nuevo récord!**. Después se muestra la tabla con la fila de esta partida resaltada. Si pulsas **Reiniciar** sin guardar, el récord se guarda igualmente con lo escrito en el campo o, si está vacío, como **Anónimo** (reiniciar nunca pierde un récord). Con empate a puntos con el 5.º no se entra en la tabla.

El botón **Borrar récords** (en la pantalla de inicio y en el Game Over) pide confirmación en el propio panel (_¿Seguro? Sí / No_) antes de vaciar la tabla, el mejor combo y las líneas máximas.

---

## Cómo ejecutar el juego

No hay nada que instalar ni compilar. Tienes dos opciones:

### Opción 1: abrir el archivo directamente

```bash
open index.html        # macOS
xdg-open index.html    # Linux
start index.html       # Windows
```

### Opción 2: servidor local (recomendado)

Cualquier servidor estático funciona. Algunos ejemplos:

```bash
# Con Python 3
python3 -m http.server 8000

# Con Node.js (npx)
npx serve .

# Con PHP
php -S localhost:8000
```

Después abre `http://localhost:8000` en el navegador.

---

## Controles

| Tecla     | Acción                            |
| --------- | --------------------------------- |
| `←` / `→` | Mover la pieza horizontalmente    |
| `↑` o `X` | Rotar la pieza en sentido horario |
| `↓`       | Soft drop (bajar más rápido)      |
| `Espacio` | Hard drop (caída instantánea)     |
| `E`       | Usar habilidad (con la energía llena) |
| `1`–`5`   | Elegir habilidad en el menú       |
| `C`       | Sacar la pieza reservada          |
| `P` o `Esc` | Abrir / cerrar el menú de pausa |
| `↑` / `↓` | (En pausa) elegir opción          |
| `Enter` / `Espacio` | (En pausa) aceptar opción |
| `←` / `→` | (En pausa) cambiar el nivel inicial |
| `Enter`   | Empezar partida (pantalla de inicio) / guardar el nombre del récord |
| `M`       | Activar / silenciar el sonido     |

---

## Cómo funciona

El juego se compone de tres archivos que cooperan:

### 1. `index.html`

Define la estructura visual:

- Un `<canvas id="board">` de **300 × 600** píxeles donde se renderiza el tablero.
- Un panel lateral con `SCORE`, `LINES`, `LEVEL`, `COMBO`, `POWER-UP`, la barra de `ENERGÍA`, vista de la siguiente pieza (más `PRÓXIMAS` y `RESERVA`, que solo se muestran con su habilidad activa) y la lista de controles.
- Un menú `#ability-menu` para elegir habilidad.
- Un interruptor de tema claro/oscuro (oscuro por defecto; la elección se guarda en `localStorage`).
- Un selector `#skin-select` con las skins de los bloques (Retro por defecto; también se guarda en `localStorage`).
- Un menú `#pause-menu` (Reanudar, Reiniciar, Ver controles, Nivel inicial).
- Un overlay para el estado **GAME OVER** (incluye el formulario de nombre y la tabla de récords).
- Una pantalla de inicio `#start-screen` con los récords y el botón **JUGAR**.

### 2. `style.css`

Aporta el aspecto visual con estética _dark / retro arcade_: fondo oscuro, tipografía monoespaciada para los marcadores y _backdrop blur_ en los overlays.

### 3. `game.js`

Contiene toda la lógica del juego. A grandes rasgos:

- **Modelo del tablero**: una matriz `ROWS × COLS` donde cada celda guarda `0` (vacía) o un índice de color (1–8) que identifica la pieza.
- **Piezas**: definidas como matrices cuadradas. Para rotar se calcula la transposición + reverso de filas (`rotateCW`).
- **Detección de colisiones** (`collide`): comprueba que ninguna celda de la pieza salga del tablero ni se solape con bloques ya fijados.
- **Wall kicks** (`tryRotate`): si la rotación choca, intenta desplazar la pieza ±1 y ±2 columnas antes de descartar el giro.
- **Game loop** (`loop`): basado en `requestAnimationFrame`, acumula el tiempo transcurrido y baja la pieza una fila cuando se supera `dropInterval`.
- **Limpieza de líneas** (`clearLines`): recorre el tablero de abajo hacia arriba; cada fila completa se elimina y se inserta una vacía en la cima.
- **Puntuación**: usa la tabla clásica `[0, 100, 300, 500, 800]` multiplicada por el nivel actual; el hard drop suma 2 puntos por celda recorrida y el soft drop 1 punto por fila.
- **Nivel y velocidad**: el nivel empieza en el nivel inicial elegido en el menú de pausa y sube cada 10 líneas; la velocidad de caída se calcula como `max(100, 1000 − (level − 1) × 90)` milisegundos.
- **Ghost piece** (`ghostY`): proyecta la posición final de la pieza actual hacia abajo y la dibuja con `globalAlpha = 0.2`.

### Flujo del juego

```
showStartScreen()                   → tablero vacío + récords; espera JUGAR / Enter
        ↓
init()
  ├─ createBoard()                  → matriz vacía
  ├─ next = randomPiece()
  ├─ spawn()                        → mueve next a current y genera nueva next
  └─ requestAnimationFrame(loop)
        ↓
   loop(timestamp)
     ├─ acumula dt
     ├─ si dt ≥ dropInterval → baja la pieza o llama a lockPiece()
     ├─ draw()  (grid + tablero + ghost + pieza actual)
     └─ requestAnimationFrame(loop)

   keydown → mover / rotar / soft-drop / hard-drop / pausa
```

Cuando una pieza recién generada ya colisiona al aparecer (`spawn`), se dispara `endGame()` y se muestra el overlay de **Game Over**, que actualiza los récords (`finishRecords()`).

---

## Tecnologías

- **HTML5** — marcado y dos elementos `<canvas>` (tablero y vista previa).
- **CSS3** — _flexbox_, variables de color, `backdrop-filter` y `box-shadow`.
- **JavaScript (ES6+) vanilla** — `const`/`let`, _arrow functions_, _spread operator_, `Array.from`, _template literals_…
- **Canvas 2D API** — para todo el renderizado del juego.
- **`requestAnimationFrame`** — para el bucle de juego sincronizado con el navegador.

**Sin dependencias.** No hay `package.json`, ni bundler, ni transpilador.

---

## Estructura del proyecto

```
03-tetris/
├── index.html      # Estructura del DOM y canvas
├── style.css       # Estilos del juego (dark theme)
├── game.js         # Toda la lógica del Tetris (~650 líneas)
└── README.md
```

---

## Personalización

Algunos parámetros fáciles de tunear en `game.js`:

| Constante      | Significado                              | Por defecto           |
| -------------- | ---------------------------------------- | --------------------- |
| `COLS`         | Columnas del tablero                     | `10`                  |
| `ROWS`         | Filas del tablero                        | `20`                  |
| `BLOCK`        | Tamaño en píxeles de cada celda          | `30`                  |
| `SKINS`        | Skins: paleta (`colors`), fondo, rejilla y función de dibujo de bloque | `retro`, `neon`, `pastel`, `pixel` |
| `COLORS`       | Paleta activa (la `colors` de la skin elegida) | 8 colores + power-up  |
| `LINE_SCORES`  | Puntos por 1, 2, 3 o 4 líneas eliminadas | `[0,100,300,500,800]` |
| `TSPIN_SCORES` | Puntos de T-spin por 0, 1, 2 o 3 líneas  | `[400,800,1200,1600]` |
| `B2B_MULTIPLIER` | Multiplicador Back-to-Back             | `1.5`                 |
| `PERFECT_CLEAR_BONUS` | Bonus por tablero vacío (× nivel) | `2000`                |
| `POWER_EVERY`  | Líneas entre power-ups                   | `5`                   |
| `FREEZE_MS`    | Duración de Congelar en ms               | `5000`                |
| `POWERUPS`     | Nombre, icono y color de cada power-up   | 5 power-ups           |
| `dropInterval` | Velocidad de caída en ms (nivel 1)       | `1000`                |
| `START_LEVEL_MAX` | Nivel inicial máximo del menú de pausa | `15`                |
| `RESUME_LOCK_MS` | Teclas de juego ignoradas al reanudar (ms) | `150`             |

Los colores de la interfaz del tema claro/oscuro se definen como variables CSS al inicio de `style.css` (`:root` y `:root[data-theme="light"]`).

Para añadir una skin, añade una entrada a `SKINS` con `name`, `colors` (10 entradas: `null`, las 7 piezas, la tuerca y el power-up, en el mismo orden que `PIECES`), `boardBg` y `grid` (o `null` para usar los del tema) y `drawBlock(context, px, py, size, color, alpha)`. Debe verse bien con celdas de 30, 24, 15 y 12 px (tablero, NEXT, RESERVA y PRÓXIMAS).

> Si cambias `COLS`, `ROWS` o `BLOCK`, recuerda ajustar también `width` y `height` del `<canvas id="board">` en `index.html` para que coincida (`COLS × BLOCK` × `ROWS × BLOCK`).

---

## Licencia

Proyecto de uso libre con fines educativos y de práctica.
