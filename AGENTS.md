# AGENTS.md

Pac-Man clone in vanilla JS for learning spec-driven development. No dependencies, no package.json, no build, no tests, no CI.

## Running and verifying

- Open `src/index.html` directly in a browser (works over `file://`; no server, no bundler).
- There is no automated check. Verification is manual: no console errors, Pac-Man moves with arrow keys, dots disappear, ghosts chase, overlay shows `GANASTE` / `PERDISTE`.
- Do not add tooling (npm, bundler, test framework) unless the user asks. A task that seems to need it is usually a spec question.

## Architecture

Four classic scripts loaded by `src/index.html`, sharing state through globals. Load order is the dependency graph:

`maze.js` → `game.js` → `render.js` → `main.js`

- `maze.js` defines `MAZE`, `TUNNEL_ROW`, `PACMAN_START`, `GHOST_STARTS`, `PEN_AREA`.
- `game.js` defines game state/rules and exports `window.createGame`, `window.update`, `window.DIRS`.
- `render.js` draws `game.grid` and reads `window.DIRS` at draw time, so it must load after `game.js`.
- `main.js` is the entrypoint: canvas lookup, keyboard, overlay, `requestAnimationFrame` loop. It is the only file that does not export anything.

No ES modules and no imports/exports: every cross-file symbol is attached with `window.X = X` at the bottom of its file. Adding a file means adding a `<script>` tag in the right position, and a new shared symbol needs an explicit `window.X = X`.

## Game-loop constraints (easy to break silently)

- Logic is frame-based, not delta-time. Speeds are cells per frame, so game speed follows display refresh rate.
- Actors move at fractional cell positions and only run grid logic (turning, eating, collisions) when `aligned()` is true (`|v - round(v)| < 1e-3`). Speeds must divide 1 evenly — `PACMAN_SPEED = 0.125` (1/8), `GHOST_SPEED = 0.1` (1/10). A value like `0.13` makes actors drift off-grid and stop turning.
- `MAZE` is the pristine maze and must never be mutated. Each game copies it in `createGame()`; drawing reads `game.grid` so eaten dots disappear.
- Tiles: `1` wall, `2` dot, `3` pen gate, `0` empty. The pen gate and the pen interior (`PEN_AREA`) are walls for every actor; the `actor` argument on `isWall` is kept only for signature compatibility. The pen is decorative since SPEC 02 — ghosts start on row 11 and never enter it.

## Maze geometry

- `MAZE_STR` is 31 strings of 28 characters, parsed into numbers. Keep the 28x31 shape: canvas is `560x620` = 28 × 31 cells at `TILE = 20` in `render.js`.
- Walls are drawn as lines between centers of adjacent wall cells (not per-cell squares). Odd-looking gaps usually mean the wall characters are not contiguous.
- The maze is visually symmetric around the vertical axis between columns 13 and 14; preserve that.

## Spec workflow

This repo's purpose is the spec-driven workflow in `.agents/skills/spec/` and `.agents/skills/spec-impl/` (tracked in `skills-lock.json`).

- Specs go in `specs/NN-slug.md` (folder does not exist yet; starts at `01-`). Never invent or hand-write a spec file for a feature — that is what `/spec` does.
- Header format and states come from `.agents/skills/spec/template.md`: `Draft`, `In review`, `Approved`, `Implemented`, `Obsolete` (or one consistent translated set).
- Implementation is gated on state `Approved`, per branch `spec-NN-slug`, one plan step at a time. Config lives in `specs/.spec-config.yml` (`AutoCreateBranch` defaults `true`, `AutoCommitSteps` defaults `false`).
- `/spec-impl` will not commit unless `AutoCommitSteps: true`; never bypass a failing hook.

## Conventions

- Project language is Spanish: comments, UI strings (`VIDAS`, `GANASTE`), and specs are written in Spanish. Keep new user-facing text Spanish.
- JS style: 2-space indent, single quotes, spaces inside parentheses and brackets (`if ( !dir ) return;`, `game.ghosts[ i ]`), semicolons. Match it in touched files.
- Commit messages use conventional prefixes, e.g. `feat(pacman-game): ...`, `chore(agents): ...`.
