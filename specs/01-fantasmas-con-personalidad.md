# SPEC 01 — Cuatro fantasmas con personalidad propia

> **Estado:** Aprobado
> **Depende de:** —
> **Fecha:** 2026-12-14
> **Objetivo:** Que los cuatro fantasmas del juego tengan comportamientos distintos y distinguibles, y que uno de ellos persiga a Pac-Man de forma agresiva por el camino más corto.

---

## Por qué existe esta spec

Hoy hay solo dos fantasmas (`hunter` y `random`) y ambos deciden con reglas muy simples: distancia Manhattan codiciosa y azar puro. Eso hace que comer todos los dots se sienta plano: o te persigue un fantasma torpe que se traba contra las paredes, o nada te amenaza de verdad.

Esta spec convierte el juego en el clásico de cuatro roles. La diferencia no es cosmética: cada rol usa una regla de decisión distinta, y solo la verificación manual permite ver que se comportan distinto.

---

## Alcance

**Dentro:**

- Cuatro fantasmas desde el inicio de la partida, sin lógica de salida por turnos.
- Cuatro roles con lógica de decisión propia: `perseguidor`, `emboscador`, `errante`, `guardian`.
- El `perseguidor` como cazador agresivo: campo de distancias BFS sobre `game.grid` y avance por el camino más corto, ignorando la regla de no invertir.
- El `emboscador` apuntando 4 celdas delante de la dirección actual de Pac-Man.
- El `guardian` con una esquina propia en `(26, 1)` y umbral de 8 celdas Manhattan.
- El `errante` con la lógica aleatoria actual.
- Color por rol en `render.js`, con el mapeo auténtico de Pac-Man.
- Helper de BFS reutilizable dentro de `src/js/game.js`.

**Fuera de alcance (para specs futuras):**

- Pellets de poder, modo asustado y comer fantasmas.
- Tiempos de salida de la pen, rebotes de ojos o renacimiento temporizado.
- Aceleración por nivel o dificultad progresiva.
- Alternancia temporizada entre dispersarse y perseguir (scatter/chase).
- Nombres o leyendas de fantasmas en pantalla o en el HUD.
- Sonidos y cambios en el laberinto o en `src/index.html`.
- Tests automatizados o cualquier build: la verificación es manual en el navegador.

---

## Modelo de datos

### `src/js/maze.js` — presets de los cuatro fantasmas

```js
// Fila 14 dentro de la pen: las cuatro celdas están alineadas y son simétricas
// respecto al eje central (11 ↔ 16, 12 ↔ 15).
const GHOST_STARTS = [
  { x: 11, y: 14, kind: 'perseguidor' },
  { x: 12, y: 14, kind: 'emboscador' },
  { x: 15, y: 14, kind: 'errante' },
  { x: 16, y: 14, kind: 'guardian', corner: { x: 26, y: 1 } },
];
```

Convenciones:

- Los `kind` van en español sin tildes (`guardian`, no `guardián`) para que sean identificadores de string estables.
- `corner` es opcional y solo lo lee el `guardian`. Sin `corner`, el guardián usa la celda de Pac-Man como objetivo siempre.
- Los cuatro roles deben ser únicos: exactamente un `perseguidor`, un `emboscador`, un `errante` y un `guardian`.

### `src/js/game.js` — objeto de fantasma en tiempo de ejecución

```js
ghosts: GHOST_STARTS.map( ( g ) => ( {
  x: g.x,
  y: g.y,
  dir: 'up',
  speed: GHOST_SPEED,
  kind: g.kind,
  corner: g.corner || null,
} ) )
```

No se añade estado persistente nuevo: el objetivo de cada decisión se calcula en el momento, no se guarda. `resetPositions()` sigue reseteando solo `x`, `y` y `dir`, así que `kind` y `corner` sobreviven a las muertes.

### `src/js/render.js` — color por rol

```js
const GHOST_COLORS_BY_KIND = {
  perseguidor: '#ff0000', // rojo
  emboscador: '#ffb8ff',  // rosa
  errante: '#00ffff',     // cian
  guardian: '#ffb852',    // naranja
};
```

Se elimina el array `GHOST_COLORS` indexado por posición. `draw()` resuelve el color con `GHOST_COLORS_BY_KIND[ g.kind ]` y cae a `'#ff0000'` si el `kind` es desconocido.

### Helpers nuevos en `game.js`

```js
// Campo de distancias (en celdas) desde target a toda celda alcanzable.
// Devuelve un array 2D de números; Infinity = inalcanzable.
// Respeta muros, puerta de la pen (pasable por fantasmas) y el túnel de TUNNEL_ROW.
function distanceField( grid, target )

// Dirección que más acerca a target según el campo de distancias.
// allowed = direcciones permitidas; desempate fijo: ['up', 'left', 'down', 'right'].
function stepToward( grid, g, target, allowed )
```

Reglas del campo de distancias:

- Se calcula sobre `game.grid` con la misma noción de paso que `canMove( ..., 'ghost' )`.
- El túnel de la fila 14 conecta la columna 0 con la 27.
- `target` debe ser una celda transitable para fantasmas; si el objetivo calculado cae en muro o fuera de límites, el rol cae a la celda redondeada de Pac-Man.

---

## Lógica de decisión por rol

`decideGhost( game, g )` se sigue llamando solo cuando el fantasma está alineado a la rejilla. Dentro, despacha por `g.kind`:

| Rol | Cómo elige la dirección |
| --- | --- |
| `perseguidor` | Objetivo: celda de Pac-Man. Puede invertir 180°. Elige el vecino con menor distancia. Empates: orden fijo `up`, `left`, `down`, `right`. Sin camino: elige al azar entre las direcciones válidas. |
| `emboscador` | Objetivo: celda de Pac-Man + 4 celdas en su dirección (`DIRS[ game.pacman.dir ]`), recortada a `x ∈ [0, 27]` e `y ∈ [0, 30]`. Si el objetivo es muro, vuelve a la celda de Pac-Man. No invierte 180° (salvo callejón sin salida). |
| `errante` | Elige al azar entre las direcciones válidas que no sean la opuesta. Si no hay ninguna, invierte. Sin BFS. |
| `guardian` | Si la distancia Manhattan entre él y Pac-Man es menor que 8, objetivo = `g.corner`; si no, objetivo = celda de Pac-Man. No invierte 180° (salvo callejón sin salida). |

Regla de no invertir:

- Solo el `perseguidor` puede invertir 180° cuando eso acorta el camino.
- Los otros tres excluyen la dirección opuesta de los candidatos. Si no quedan candidatos (callejón sin salida), invierten.

Se eliminan las ramas actuales `hunter` y `random` de `decideGhost`. No se mantienen alias.

---

## Plan de implementación

1. **Cuatro presets.** Reemplazar `GHOST_STARTS` en `src/js/maze.js` por las cuatro entradas con `kind` en español y `corner` en el guardián. Prueba manual: abrir `src/index.html`, ver cuatro fantasmas en la pen moviéndose al azar y sin errores en consola.
2. **BFS y perseguidor.** Añadir `distanceField()` y `stepToward()` en `src/js/game.js` y conectar el `kind === 'perseguidor'` con la celda de Pac-Man, permitiendo la inversión. Los otros tres siguen cayendo a la rama aleatoria. Prueba manual: el fantasma rojo se acerca de forma sostenida y llega a Pac-Man.
3. **Emboscador.** Calcular el objetivo 4 celdas delante de Pac-Man, recortarlo a límites y caer a la celda de Pac-Man si es muro. Conectarlo a `stepToward` con la regla de no invertir. Prueba manual: al girar Pac-Man, el fantasma rosa se anticipa al giro.
4. **Guardián.** Añadir la comprobación de umbral 8 (Manhattan) y el objetivo `corner`. Prueba manual: al acercarse Pac-Man a la esquina superior derecha, el fantasma naranja se retira hacia `(26, 1)`.
5. **Errante y limpieza.** Dejar el `errante` con la rama aleatoria explícita y borrar los restos de `hunter` y `random` de `decideGhost`. Prueba manual: el fantasma cian cambia de dirección sin patrón claro.
6. **Colores por rol.** Sustituir `GHOST_COLORS` por `GHOST_COLORS_BY_KIND` en `src/js/render.js` y resolver el color por `g.kind`. Prueba manual: rojo, rosa, cian y naranja, sin importar el orden del array.

Cada paso deja el juego jugable; ningún paso requiere tocar `src/index.html` ni el orden de carga de los scripts.

---

## Criterios de aceptación

- [ ] Abrir `src/index.html` no produce errores en la consola.
- [ ] `game.ghosts.length === 4` y hay exactamente un `perseguidor`, un `emboscador`, un `errante` y un `guardian`.
- [ ] Los cuatro fantasmas se dibujan en colores distintos: rojo, rosa, cian y naranja.
- [ ] En un pasillo recto sin cruces, el `perseguidor` reduce en cada intersección su distancia Manhattan a Pac-Man.
- [ ] Con Pac-Man quieto, el `perseguidor` llega a tocarlo y le resta una vida.
- [ ] Tras un giro de Pac-Man, el `emboscador` se dirige a una celda 4 posiciones delante de su nueva dirección, no a su posición actual.
- [ ] Si Pac-Man está a menos de 8 celdas Manhattan del `guardian`, este se aleja hacia `(26, 1)`; si está a más de 8, se acerca a Pac-Man.
- [ ] El `errante` no muestra un acercamiento sostenido a Pac-Man.
- [ ] `emboscador`, `errante` y `guardian` nunca dan media vuelta salvo en un callejón sin salida.
- [ ] El `perseguidor` sí puede dar media vuelta cuando eso acorta el camino.
- [ ] Los cuatro fantasmas atraviesan el túnel de la fila 14.
- [ ] Comer todos los dots sigue mostrando `GANASTE`; agotar las 3 vidas sigue mostrando `PERDISTE`.
- [ ] Perder una vida devuelve a los cuatro fantasmas a la pen y la partida continúa sin errores.

---

## Decisiones tomadas y descartadas

- **Sí:** cuatro roles clásicos (perseguidor, emboscador, errante, guardián). Dan cuatro comportamientos observables con reglas cortas y distintas entre sí.
- **No:** añadir solo dos roles nuevos y conservar `hunter`. El proyecto de aprendizaje gana más con cuatro roles completos que con cinco reglas parciales solapadas.
- **Sí:** `perseguidor` con campo de distancias BFS sobre `game.grid`. Es el único que no se traba contra las paredes y justifica el adjetivo "agresivo".
- **No:** mantener la heurística Manhattan para el perseguidor. Se atasca en forma de U y no es más agresiva que lo actual.
- **No:** subir la velocidad del perseguidor a `0.125`. La diferencia debe estar en la lógica, no en el ritmo; además evita desbalancear la dificultad.
- **Sí:** todos los fantasmas a `GHOST_SPEED = 0.1`. Divide 1 exactamente y mantiene el alineamiento de rejilla.
- **Sí:** los cuatro arrancan dentro de la pen, en fila 14 (`x = 11, 12, 15, 16`). No hace falta lógica de liberación escalonada para esta spec.
- **Sí:** `guardian` con esquina propia en `(26, 1)` y umbral 8. Reproduce el comportamiento clásico de Clyde sin introducir estado temporizado.
- **No:** una esquina compartida para todos los guardianes. Pierde variedad y el campo `corner` deja de tener sentido.
- **No:** hacer que el guardián se retire a la pen. La puerta es un punto de conflicto con el `perseguidor` y complica el campo de distancias sin aportar.
- **Sí:** objetivo del emboscador recortado a los límites del laberinto y fallback a la celda de Pac-Man si cae en muro. Evita objetivos inalcanzables sin ramas extra.
- **No:** emboscador con Manhattan. El giro de 4 celdas pierde sentido si el fantasma no calcula un camino real.
- **Sí:** solo el perseguidor ignora la regla de no invertir. Es lo que lo hace implacable y mantiene previsibles a los otros tres.
- **Sí:** `kind` en español sin tildes. Coherente con el idioma del proyecto y seguro como identificador.
- **No:** nombres clásicos (`blinky`, `pinky`, ...). No aportan a la lectura del código.
- **Sí:** color resuelto por `kind` con el mapeo auténtico de Pac-Man (rojo, rosa, cian, naranja). Reordenar `GHOST_STARTS` no cambia los colores.
- **No:** color por índice de array. Rompe la asociación rol ↔ color ante cualquier reordenamiento.
- **No:** etiquetas o leyenda de roles en el HUD. Es adorno, no comportamiento.

---

## Riesgos

| Riesgo | Mitigación |
| --- | --- |
| El BFS recalcula un campo de distancias por fantasma y por intersección | 868 celdas como máximo y solo al estar alineado: coste despreciable en un canvas de 560×620. |
| El objetivo del emboscador cae en muro o fuera de límites | Recorte a `x ∈ [0, 27]`, `y ∈ [0, 30]` y fallback a la celda de Pac-Man. |
| Empates de distancia producen oscilación entre dos celdas | Desempate fijo `up`, `left`, `down`, `right`; el errante es el único aleatorio. |
| El perseguidor con inversión oscila en un callejón | La inversión solo se elige si reduce la distancia; el campo de distancias lo garantiza. |
| Un cambio de velocidad rompe el alineamiento de rejilla en silencio | Mantener `0.1` y `0.125` como únicos valores válidos; documentado en `AGENTS.md`. |
| Los cuatro fantasmas salen de la pen en fila y se solapan al inicio | No hay colisión entre fantasmas; el solapamiento es solo visual y momentáneo. |

---

## Lo que **no** está en esta spec

- Pellets de poder, modo asustado y comer fantasmas.
- Tiempos de salida de la pen y renacimiento temporizado.
- Alternancia scatter/chase.
- Nombres o leyendas de fantasmas en pantalla.
- Dificultad progresiva, niveles o puntajes nuevos.
- Cualquier test automatizado, build o dependencia.

Cada uno de esos puntos, si llega, va en su propia spec.
