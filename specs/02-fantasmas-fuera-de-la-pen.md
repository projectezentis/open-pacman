# SPEC 02 — Los fantasmas arrancan fuera de la pen

> **Estado:** Implementado
> **Depende de:** SPEC 01
> **Fecha:** 2026-12-14
> **Objetivo:** Que los cuatro fantasmas aparezcan ya sobre el mapa en el pasillo de la fila 11 y que la pen quede cerrada para todos los actores.

---

## Por qué existe esta spec

Hoy los cuatro fantasmas arrancan dentro de la pen, en la fila 14 (celdas 11, 12, 15 y 16). La pen es un bolsillo de 6×3 celdas con una sola salida, la puerta de la fila 12 en las columnas 13 y 14. Cada fantasma tiene que encontrar esa puerta antes de llegar al laberinto.

Medido el 2026-12-14 con un simulador headless sobre `src/js/game.js`, 40 tiradas por rol y sin movimiento de Pac-Man:

- `perseguidor`, `emboscador` y `guardian` tardan entre 26 y 36 frames en salir (medio segundo).
- `errante` tarda entre 26 y **1146 frames** (hasta 19 segundos), porque su regla es azar puro y la pen le ofrece más paredes que salidas.

En pantalla eso se lee como "los fantasmas están atrapados en su jaula". Y como la puerta es pasable por fantasmas, el `errante` puede volver a cruzarla a mitad de partida y repetir el problema.

Esta spec resuelve las dos mitades: los fantasmas nacen en el mapa y la pen deja de ser un sitio al que se pueda entrar. Con eso, el punto de SPEC 01 que describe la puerta como pasable por fantasmas queda invalidado.

---

## Alcance

**Dentro:**

- `GHOST_STARTS` en la fila 11 de `src/js/maze.js`, celdas 12, 13, 14 y 15.
- Reaparición tras perder una vida en esas mismas celdas, sin código nuevo: `resetPositions()` ya lee `GHOST_STARTS`.
- Constante `PEN_AREA` en `src/js/maze.js` con el interior de la pen.
- `isWall()` bloquea la puerta (`3`) y el interior de la pen para todos los actores.
- Actualizar `AGENTS.md` para que deje de decir que la puerta es pasable por fantasmas.

**Fuera de alcance (para specs futuras):**

- Tiempos de salida escalonados, rebotes de ojos o renacimiento temporizado.
- Volver a usar la pen para algo: castigo, revivir, modo asustado o casa de fantasmas.
- Cambios en el dibujo del laberinto o de la puerta; la puerta se sigue pintando como en el arcade.
- Limpiar el dot de las celdas de arranque.
- Cambios en los roles de decisión, colores, velocidades o en el BFS.
- Refactor de las firmas de `isWall()` y `canMove()`: el parámetro `actor` se queda.
- Tests automatizados, build o cualquier dependencia.

---

## Modelo de datos

### `src/js/maze.js` — arranque sobre el mapa y pen cerrada

```js
// Arranque sobre el mapa: pasillo de la fila 11, simetrico respecto al eje
// central (12 <-> 15, 13 <-> 14). La puerta queda justo debajo de 13 y 14.
const GHOST_STARTS = [
  { x: 12, y: 11, kind: 'perseguidor' },
  { x: 13, y: 11, kind: 'emboscador' },
  { x: 14, y: 11, kind: 'errante' },
  { x: 15, y: 11, kind: 'guardian', corner: { x: 26, y: 1 } },
];

// Interior de la pen: filas 13-15, columnas 11-16. Limites inclusivos.
// Muro para todos los actores desde SPEC 02.
const PEN_AREA = { x0: 11, y0: 13, x1: 16, y1: 15 };
```

Convenciones:

- Se exporta con `window.PEN_AREA = PEN_AREA;` junto a los demás globals de `maze.js`.
- Las celdas de la fila 11 son pasillo con dot; no se limpian ni se restan de `dotsRemaining`.
- La fila 14 sigue siendo `TUNNEL_ROW`; el túnel de las columnas 0-9 y 18-27 no se toca.
- Los cuatro roles, sus `kind` y el `corner` del `guardian` no cambian.

### `src/js/game.js` — `isWall()`

```js
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 || v === 3 ) return true; // pared y puerta
  if ( y >= PEN_AREA.y0 && y <= PEN_AREA.y1 && x >= PEN_AREA.x0 && x <= PEN_AREA.x1 ) return true;
  return false;
}
```

Reglas:

- `actor` deja de cambiar el resultado. Se mantiene en la firma para no tocar `canMove()` ni sus llamadas.
- El comentario de `distanceField()` deja de decir que la puerta es pasable por fantasmas.
- `createGame()` y `resetPositions()` no cambian: los fantasmas ya nacen fuera y la reaparición copia de `GHOST_STARTS`.
- No hay estado nuevo en el objeto fantasma.

---

## Plan de implementación

1. **Arranque en la fila 11.** Cambiar las cuatro entradas de `GHOST_STARTS` en `src/js/maze.js` y actualizar su comentario. Prueba manual: abrir `src/index.html`, iniciar partida y ver los cuatro fantasmas dibujados encima de la pen, moviéndose por el pasillo. En este paso el `errante` todavía puede colarse por la puerta; lo cierra el paso 2.
2. **Pen cerrada.** Añadir `PEN_AREA` y `window.PEN_AREA` en `src/js/maze.js`. Cambiar la regla de `isWall()` en `src/js/game.js` para que la puerta y el interior de la pen sean muro, y actualizar los comentarios de `isWall()` y `distanceField()`. Prueba manual: jugar un minuto con Pac-Man pasando por debajo de la pen y comprobar que ningún fantasma cruza la puerta y que Pac-Man tampoco.
3. **Memoria del proyecto.** Actualizar en `AGENTS.md` (en inglés) la línea de tiles que dice que la puerta bloquea a Pac-Man pero no a los fantasmas, y anotar que la pen es decorativa desde SPEC 02. Prueba manual: releer el archivo y comprobar que no queda ninguna frase que diga que la puerta es pasable por fantasmas.

Cada paso deja el juego jugable. Ningún paso toca `src/index.html`, `src/js/render.js` ni `src/js/main.js`.

---

## Criterios de aceptación

- [ ] Abrir `src/index.html` no produce errores en la consola.
- [ ] Al iniciar la partida, los cuatro fantasmas se dibujan en la fila 11, celdas 12, 13, 14 y 15, y no dentro de la pen.
- [ ] Durante una partida de un minuto, ningún fantasma ocupa una celda con `y` entre 13 y 15 y `x` entre 11 y 16.
- [ ] El `errante` cian ya no se pasea dentro de la pen: en 10 partidas seguidas no se ve ningún fantasma ahí dentro.
- [ ] Tras perder una vida, los cuatro fantasmas reaparecen en la fila 11 y no dentro de la pen.
- [ ] Pac-Man sigue sin poder cruzar la puerta.
- [ ] Ningún fantasma cruza la puerta, ni siquiera cuando Pac-Man está justo debajo de la pen.
- [ ] Los cuatro dots de las celdas 12-15 de la fila 11 siguen ahí y Pac-Man puede comerlos.
- [ ] `game.dotsRemaining` vale 279 al empezar la partida, igual que antes de esta spec.
- [ ] Con Pac-Man en el pasillo de la fila 17 apuntando hacia la pen, el `emboscador` sigue acercándose a él y no da un giro arbitrario.
- [ ] Los cuatro roles conservan los colores rojo, rosa, cian y naranja.
- [ ] Los cuatro fantasmas atraviesan el túnel de la fila 14.
- [ ] Comer todos los dots sigue mostrando `GANASTE`; agotar las 3 vidas sigue mostrando `PERDISTE`.
- [ ] `AGENTS.md` no afirma en ningún punto que la puerta sea pasable por fantasmas.

---

## Decisiones tomadas y descartadas

- **Sí:** los cuatro fantasmas arrancan ya sobre el mapa, en la fila 11. Elimina la espera y el paseo del `errante`; es exactamente lo que se pidió.
- **No:** dejarlos naciendo dentro con una salida forzada hacia la puerta. Mantiene el ritual de la jaula, pero añade una rutina de salida y no impide que vuelvan a entrar.
- **No:** arreglar solo el `errante`. Los otros tres tardan medio segundo, pero el jugador seguiría viendo fantasmas encerrados al empezar.
- **Sí:** celdas 12-15 de la fila 11, simétricas respecto al eje central y frente a la puerta. Quedan a la vista y con salida inmediata por ambos lados.
- **No:** celdas 11, 12, 15 y 16 de la fila 11. Quedan pegadas a las paredes laterales y reparten los roles de forma menos legible.
- **Sí:** la puerta y el interior de la pen son muro para todos los actores. Con los fantasmas fuera, la pen solo puede volver a generar el bug.
- **No:** dejar la puerta pasable por fantasmas. Es la causa de que el `errante` se quede dentro otra vez.
- **Sí:** tratar el interior de la pen como muro, no solo la puerta. Así `safeGoal()` rechaza objetivos inalcanzables y el `emboscador` no cae al azar.
- **No:** bloquear solo la puerta y dejar el interior transitable. Deja vivo el caso del objetivo dentro de la pen.
- **Sí:** los dots de las celdas de arranque se quedan. No cambia `dotsRemaining` ni la condición de `GANASTE`.
- **No:** limpiarlos como en `PACMAN_START`. Obliga a recalcular `dotsRemaining` y no aporta nada visible.
- **Sí:** mantener el parámetro `actor` en `isWall()` y `canMove()`. Evita un refactor ajeno al arreglo.
- **No:** eliminar el parámetro `actor`. Si alguna vez sobra del todo, se va en su propio refactor.
- **Sí:** la puerta se sigue dibujando con `DOOR_COLOR`. Es la referencia visual de la pen del arcade aunque ya no se cruce; `render.js` no se toca.
- **No:** quitar la puerta o convertirla en pared dentro de `MAZE`. Cambia el laberinto y obliga a tocar el render.
- **No:** tiempos de salida escalonados. Ya estaban fuera de alcance en SPEC 01 y aquí no hacen falta.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| Los cuatro fantasmas nacen en el mismo pasillo y se solapan al arrancar | No hay colisión entre fantasmas; el solapamiento es visual y dura menos de un segundo, como ya aceptaba SPEC 01. |
| El `emboscador` apunta 4 celdas delante de Pac-Man y ese objetivo cae dentro de la pen | La pen es muro, así que `safeGoal()` cae a la celda de Pac-Man y el campo de distancias nunca queda inalcanzable. |
| Cerrar la pen impide volver a usarla como casa de fantasmas | Queda anotado aquí y en `AGENTS.md`; cualquier spec futura que la reabra tendrá que revertir esta regla. |
| `AGENTS.md` se queda desincronizado con el código | El paso 3 del plan es obligatorio y hay un criterio de aceptación que lo verifica. |
| Cambiar `GHOST_STARTS` y olvidar `isWall()` deja la pen abierta en silencio | El criterio de aceptación exige cero frames con un fantasma dentro de la pen. |

---

## Lo que **no** está en esta spec

- Tiempos de salida escalonados, rebotes de ojos o renacimiento temporizado.
- Usar la pen como casa, castigo o zona de revivir.
- Cambios en colores, roles, velocidades o BFS de los fantasmas.
- Limpiar dots de las celdas de arranque.
- Cambios en `src/index.html`, `src/js/render.js` o `src/js/main.js`.
- Refactor de `isWall()` o `canMove()` más allá de la regla de muros.
- Tests automatizados, build o dependencias.

Cada uno de esos puntos, si llega, va en su propia spec.
