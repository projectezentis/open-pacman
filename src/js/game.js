// game.js
// Estado y reglas. Depende de globals de maze.js: MAZE, TUNNEL_ROW,
// PACMAN_START, GHOST_STARTS, PEN_AREA.

const DIRS = {
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
};
const OPPOSITE = { left: 'right', right: 'left', up: 'down', down: 'up' };

const PACMAN_SPEED = 0.125; // 1/8 celda/frame -> alinea cada 8 frames
const GHOST_SPEED = 0.1;    // 1/10 celda/frame

// Crea una partida nueva. Copia MAZE (pristino) a game.grid para poder comer
// dots sin destruir el original, y reiniciar.
function createGame() {
  const grid = MAZE.map( ( row ) => row.slice() );
  // La celda de inicio de Pacman arranca sin dot.
  grid[ PACMAN_START.y ][ PACMAN_START.x ] = 0;

  let dots = 0;
  for ( const row of grid ) for ( const v of row ) if ( v === 2 ) dots++;

  return {
    state: 'start',
    score: 0,
    lives: 3,
    dotsRemaining: dots,
    grid,
    pacman: {
      x: PACMAN_START.x,
      y: PACMAN_START.y,
      dir: 'left',
      nextDir: null,
      speed: PACMAN_SPEED,
    },
    ghosts: GHOST_STARTS.map( ( g ) => ( {
      x: g.x,
      y: g.y,
      dir: 'up',
      speed: GHOST_SPEED,
      kind: g.kind,
      corner: g.corner || null,
    } ) ),
  };
}

function aligned( v ) {
  return Math.abs( v - Math.round( v ) ) < 1e-3;
}

// Una celda es muro para cualquier actor?
//   bloqueado por pared (1), puerta de la pen (3) e interior de la pen.
//   El parámetro actor se conserva por compatibilidad con canMove().
function isWall( grid, x, y, actor ) {
  if ( y < 0 || y >= grid.length ) return true;
  if ( x < 0 || x >= grid[ 0 ].length ) return true;
  const v = grid[ y ][ x ];
  if ( v === 1 || v === 3 ) return true; // pared y puerta
  if ( y >= PEN_AREA.y0 && y <= PEN_AREA.y1 && x >= PEN_AREA.x0 && x <= PEN_AREA.x1 ) return true;
  return false;
}

// Puede el actor avanzar desde (x,y) en la direccion dir?
function canMove( grid, x, y, dir, actor ) {
  const d = DIRS[ dir ];
  if ( !d ) return false;
  const tx = x + d.x;
  const ty = y + d.y;
  // Tunel: salir por un borde en la fila del tunel siempre es valido.
  if ( ty === TUNNEL_ROW && ( tx < 0 || tx >= grid[ 0 ].length ) ) return true;
  return !isWall( grid, tx, ty, actor );
}

// Campo de distancias (en celdas) desde target a toda celda alcanzable.
// Devuelve un array 2D de numeros; Infinity = inalcanzable.
// Respeta muros, la puerta y el interior de la pen (muro para todos) y el tunel de TUNNEL_ROW.
function distanceField( grid, target ) {
  const H = grid.length;
  const W = grid[ 0 ].length;
  const dist = grid.map( () => new Array( W ).fill( Infinity ) );

  // target debe ser una celda transitable para fantasmas; los roles se
  // encargan de caer a la celda de Pac-Man si su objetivo no lo es.
  if ( isWall( grid, target.x, target.y, 'ghost' ) ) return dist;

  const queue = [ { x: target.x, y: target.y } ];
  dist[ target.y ][ target.x ] = 0;

  for ( let head = 0; head < queue.length; head++ ) {
    const { x, y } = queue[ head ];
    for ( const dir of [ 'up', 'left', 'down', 'right' ] ) {
      const d = DIRS[ dir ];
      let nx = x + d.x;
      const ny = y + d.y;
      // Tunel: la fila TUNNEL_ROW conecta la columna 0 con la W-1.
      if ( ny === TUNNEL_ROW ) {
        if ( nx < 0 ) nx = W - 1;
        else if ( nx >= W ) nx = 0;
      }
      if ( isWall( grid, nx, ny, 'ghost' ) ) continue;
      if ( dist[ ny ][ nx ] !== Infinity ) continue;
      dist[ ny ][ nx ] = dist[ y ][ x ] + 1;
      queue.push( { x: nx, y: ny } );
    }
  }
  return dist;
}

// Direccion que mas acerca a target segun el campo de distancias.
// allowed = direcciones permitidas; desempate fijo: ['up', 'left', 'down', 'right'].
// Devuelve null si ninguna de las permitidas lleva a target.
function stepToward( grid, g, target, allowed ) {
  const W = grid[ 0 ].length;
  const dist = distanceField( grid, target );
  let best = null;
  let bestDist = Infinity;

  for ( const dir of [ 'up', 'left', 'down', 'right' ] ) {
    if ( !allowed.includes( dir ) ) continue;
    const d = DIRS[ dir ];
    let nx = g.x + d.x;
    const ny = g.y + d.y;
    if ( ny === TUNNEL_ROW ) {
      if ( nx < 0 ) nx = W - 1;
      else if ( nx >= W ) nx = 0;
    }
    if ( isWall( grid, nx, ny, 'ghost' ) ) continue;
    const dd = dist[ ny ][ nx ];
    if ( dd < bestDist ) {
      bestDist = dd;
      best = dir;
    }
  }
  return best;
}

// Objetivo seguro para el BFS: si la celda no es transitable para fantasmas
// (muro o fuera de limites), cae a la celda redondeada de Pac-Man.
function safeGoal( grid, target, pacCell ) {
  if ( isWall( grid, target.x, target.y, 'ghost' ) ) return pacCell;
  return target;
}

function wrapTunnel( a, width ) {
  if ( Math.round( a.y ) === TUNNEL_ROW ) {
    if ( a.x < 0 ) a.x += width;
    else if ( a.x >= width ) a.x -= width;
  }
}

function movePacman( game ) {
  const p = game.pacman;
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( p.x ) && aligned( p.y ) ) {
    p.x = Math.round( p.x );
    p.y = Math.round( p.y );

    // Aplicar giro pendiente si es posible.
    if ( p.nextDir && canMove( grid, p.x, p.y, p.nextDir, 'pacman' ) ) {
      p.dir = p.nextDir;
      p.nextDir = null;
    }
    // Comer dot.
    if ( grid[ p.y ][ p.x ] === 2 ) {
      grid[ p.y ][ p.x ] = 0;
      game.score += 10;
      game.dotsRemaining--;
    }
    // Si no puede seguir, se detiene en la celda.
    if ( !canMove( grid, p.x, p.y, p.dir, 'pacman' ) ) return;
  }

  const d = DIRS[ p.dir ];
  p.x += d.x * p.speed;
  p.y += d.y * p.speed;
  wrapTunnel( p, width );
}

function decideGhost( game, g ) {
  const grid = game.grid;
  const p = game.pacman;
  const pacCell = { x: Math.round( p.x ), y: Math.round( p.y ) };

  if ( g.kind === 'perseguidor' ) {
    // Agresivo: camino mas corto por BFS y sin regla de no invertir.
    const valid = Object.keys( DIRS ).filter(
      ( dir ) => canMove( grid, g.x, g.y, dir, 'ghost' )
    );
    const dir = stepToward( grid, g, pacCell, valid );
    // Sin camino alcanzable: al azar entre las direcciones validas.
    const fallback = valid[ Math.floor( Math.random() * valid.length ) ];
    g.dir = dir || fallback || OPPOSITE[ g.dir ];
    return;
  }

  // Los otros roles no invierten 180 salvo en un callejon sin salida.
  const options = Object.keys( DIRS ).filter(
    ( dir ) => dir !== OPPOSITE[ g.dir ] && canMove( grid, g.x, g.y, dir, 'ghost' )
  );
  const choices = options.length ? options : [ OPPOSITE[ g.dir ] ];
  const randomChoice = () => choices[ Math.floor( Math.random() * choices.length ) ];

  if ( g.kind === 'emboscador' ) {
    // Apunta 4 celdas delante de Pac-Man, recortado a los limites del laberinto.
    const pd = DIRS[ p.dir ];
    const target = {
      x: Math.max( 0, Math.min( grid[ 0 ].length - 1, pacCell.x + pd.x * 4 ) ),
      y: Math.max( 0, Math.min( grid.length - 1, pacCell.y + pd.y * 4 ) ),
    };
    const goal = safeGoal( grid, target, pacCell );
    g.dir = stepToward( grid, g, goal, choices ) || randomChoice();
  } else if ( g.kind === 'guardian' ) {
    // Cerca de Pac-Man (<8 Manhattan) se retira a su esquina; si no, lo persigue.
    const manhattan = Math.abs( pacCell.x - g.x ) + Math.abs( pacCell.y - g.y );
    const target = manhattan < 8 ? g.corner || pacCell : pacCell;
    const goal = safeGoal( grid, target, pacCell );
    g.dir = stepToward( grid, g, goal, choices ) || randomChoice();
  } else if ( g.kind === 'errante' ) {
    // Azar puro entre las direcciones validas (sin invertir).
    g.dir = randomChoice();
  } else {
    // kind desconocido: al azar para no quedarse clavado.
    g.dir = randomChoice();
  }
}

function moveGhost( game, g ) {
  const grid = game.grid;
  const width = grid[ 0 ].length;

  if ( aligned( g.x ) && aligned( g.y ) ) {
    g.x = Math.round( g.x );
    g.y = Math.round( g.y );
    decideGhost( game, g );
    if ( !canMove( grid, g.x, g.y, g.dir, 'ghost' ) ) return;
  }

  const d = DIRS[ g.dir ];
  g.x += d.x * g.speed;
  g.y += d.y * g.speed;
  wrapTunnel( g, width );
}

function resetPositions( game ) {
  const p = game.pacman;
  p.x = PACMAN_START.x;
  p.y = PACMAN_START.y;
  p.dir = 'left';
  p.nextDir = null;
  game.ghosts.forEach( ( g, i ) => {
    g.x = GHOST_STARTS[ i ].x;
    g.y = GHOST_STARTS[ i ].y;
    g.dir = 'up';
  } );
}

function collides( a, b ) {
  return Math.abs( a.x - b.x ) < 0.5 && Math.abs( a.y - b.y ) < 0.5;
}

function update( game ) {
  movePacman( game );
  game.ghosts.forEach( ( g ) => moveGhost( game, g ) );

  for ( const g of game.ghosts ) {
    if ( collides( game.pacman, g ) ) {
      game.lives--;
      if ( game.lives <= 0 ) {
        game.state = 'lost';
        return;
      }
      resetPositions( game );
      break;
    }
  }

  if ( game.dotsRemaining <= 0 ) game.state = 'won';
}

window.createGame = createGame;
window.update = update;
window.DIRS = DIRS;
