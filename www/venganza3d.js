/* La venganza de Pou — PRIMERA PERSONA 3D REAL (v2.0.0, personajes 3D de la referencia + modo Torre POU.EXE).
   Inspirado en el original «BOU: Trapped Within»: cuidar a Bou en
   una casa cerrada que se corrompe por días y escapar de noche.
   Three.js empaquetado local (www/vendor/three.min.js, MIT, sin CDN:
   la APK funciona offline). Modelos procedurales por código.
   Si WebGL no está disponible, se juega la versión 2D anterior
   (www/venganza.js), que se conserva como respaldo.
   Identidad bloqueada (biblia en www/personajes3d.js y
   PERSONAJES.md): familia Pou de la referencia de Edgar — ojos
   enormes pegados, boca en línea, brazos/pies cortos — cada uno
   con color y diseño propio; mutación = ojos rojos, dientes y
   patas de araña. Movimiento procedural vivo (Liz Videos).
   Terror suave, sin gore. Todo el texto visible en español. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SAVE_KEY = 'pou-venganza-progress';
const SAVE_VERSION = 3; // v2/v1 = guardado de la versión 2D (phase/step)
const FIXED_DT = 1 / 60, MAX_STEPS = 4;
const REDUCED_MOTION = typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Casa ampliada (metros) ----------
   Casa original x -9..9, z -7..7: cocina NO, baño N,
   dormitorio NE, sala de juegos SO, sala SE.
   Ampliación recorrible (sin mover tareas ni popós):
   - Estudio al norte del dormitorio: x 2..9, z -13..-7 (7×6),
     puerta en la pared norte del dormitorio, x=4,2.
   - Patio trasero al sur de la sala de juegos: x -9..2,
     z 7..13 (11×6), puerta en la pared sur, x=-4,5.
   La planta ya no es un rectángulo: es una «S». La colisión
   usa la caja total BOUNDS + paredes con hueco de puerta +
   dos bloqueos «void» en las esquinas que no existen
   (NO sobre cocina/baño y SE bajo la sala). Así el círculo
   del jugador cruza las puertas sin zona muerta entre cuartos.
   Sin luces dinámicas extra: estudio y patio se iluminan con
   el hemisferio/sol existentes y la linterna de noche. */
const HOUSE = { minX: -9, maxX: 9, minZ: -7, maxZ: 7, wallH: 3.1 };
const BOUNDS = { minX: -9, maxX: 9, minZ: -13, maxZ: 13 };
const ROOMS = [
  { id: 'cocina', name: 'Cocina', x0: -9, x1: -3, z0: -7, z1: -1, floor: 0xd96a44, wall: 0xf2c49b },
  { id: 'bano', name: 'Baño', x0: -3, x1: 2, z0: -7, z1: -1, floor: 0x4fa8a0, wall: 0xbfe8e2 },
  { id: 'dormitorio', name: 'Dormitorio', x0: 2, x1: 9, z0: -7, z1: -1, floor: 0x7a6fc0, wall: 0xd8d2f5 },
  { id: 'juegos', name: 'Sala de juegos', x0: -9, x1: 0, z0: -1, z1: 7, floor: 0x58a868, wall: 0xcdeec2 },
  { id: 'sala', name: 'Sala', x0: 0, x1: 9, z0: -1, z1: 7, floor: 0xc98a4b, wall: 0xf5ddba },
  // Zonas nuevas al final: en el borde compartido roomAt()
  // devuelve el cuarto original y el BFS de puertas sigue igual.
  { id: 'estudio', name: 'Estudio', x0: 2, x1: 9, z0: -13, z1: -7, floor: 0x9a7a5a, wall: 0xe2d4f2, sinLuz: true },
  { id: 'patio', name: 'Patio trasero', x0: -9, x1: 2, z0: 7, z1: 13, floor: 0x57a84e, wall: 0x8a5a34, sinLuz: true, outdoor: true },
];
/* Paredes interiores con huecos de puerta de 1.1 m. */
const WALL_T = 0.18;
function wallSeg(x, z, w, d) { return { x, z, w, d }; }
const WALLS = [
  // vertical cocina|baño x=-3, puerta en z=-4
  wallSeg(-3, -5.78, WALL_T, 2.45), wallSeg(-3, -2.22, WALL_T, 2.45),
  // vertical baño|dormitorio x=2, puerta en z=-4
  wallSeg(2, -5.78, WALL_T, 2.45), wallSeg(2, -2.22, WALL_T, 2.45),
  // horizontal norte|sur z=-1, puertas en x=-6, x=0.5(dormitorio-sala vía x=5.5)
  wallSeg(-7.78, -1, 2.45, WALL_T), wallSeg(-2.22, -1, 6.45, WALL_T),
  wallSeg(3.05, -1, 3.8, WALL_T), wallSeg(7.78, -1, 2.45, WALL_T),
  // vertical juegos|sala x=0, puerta en z=3
  wallSeg(0, 0.78, WALL_T, 3.45), wallSeg(0, 5.78, WALL_T, 2.45),
];
/* Paredes de la ampliación sobre las antiguas fachadas, con
   huecos de puerta de 1,1 m (igual que las interiores).
   El resto del perímetro lo cierran BOUNDS y los «void». */
const BOUNDARY_WALLS = [
  // fachada sur z=7 (juegos|sala -> patio), puerta en x=-4,5;
  // x 2..9 lo cierra el void SE, pero el muro se dibuja entero.
  wallSeg(-7.025, 7, 3.95, WALL_T), wallSeg(-0.975, 7, 5.95, WALL_T),
  // fachada norte z=-7 (dormitorio -> estudio), puerta en x=4,2
  // (entre el teléfono x≤3,45 y la cama x≥5: paso libre real).
  wallSeg(2.825, -7, 1.65, WALL_T), wallSeg(6.875, -7, 4.25, WALL_T),
];
/* Esquinas inexistentes de la planta en «S» + hojas de puerta
   abiertas pegadas a la pared (colisión fina, sin bloquear el hueco). */
const VOID_COLLIDERS = [
  { x: -3.5, z: -10, w: 11, d: 6, void: true }, // NO: x -9..2, z -13..-7
  { x: 5.5, z: 10, w: 7, d: 6, void: true },    // SE: x 2..9, z 7..13
  { x: 3.12, z: -7.22, w: 1.05, d: 0.12 },      // hoja del estudio, abierta
  { x: -3.42, z: 6.82, w: 1.05, d: 0.12 },      // hoja del patio, abierta
];
const DOORS = [ // centros de hueco para navegación de Bou
  { x: -3, z: -4, a: 'cocina', b: 'bano' },
  { x: 2, z: -4, a: 'bano', b: 'dormitorio' },
  { x: -6, z: -1, a: 'cocina', b: 'juegos' },
  { x: 5.5, z: -1, a: 'dormitorio', b: 'sala' },
  { x: 0, z: 3, a: 'juegos', b: 'sala' },
  { x: 4.2, z: -7, a: 'dormitorio', b: 'estudio' },
  { x: -4.5, z: 7, a: 'juegos', b: 'patio' },
];
const FURNITURE = [
  { id: 'fridge', x: -8.2, z: -6.2, w: 1.1, d: 0.9, h: 2.0, kind: 'fridge' },
  { id: 'counter', x: -5.6, z: -6.55, w: 3.4, d: 0.8, h: 0.95, kind: 'counter' },
  { id: 'table', x: -5.8, z: -3.4, w: 1.9, d: 1.1, h: 0.78, kind: 'table' },
  { id: 'tub', x: -1.2, z: -6.25, w: 2.4, d: 1.15, h: 0.72, kind: 'tub' },
  { id: 'shower', x: 1.35, z: -6.3, w: 1.0, d: 1.0, h: 2.2, kind: 'shower' },
  { id: 'toilet', x: -2.35, z: -2.0, w: 0.62, d: 0.85, h: 0.72, kind: 'toilet' },
  { id: 'cabinet', x: 1.3, z: -2.1, w: 1.0, d: 0.55, h: 1.15, kind: 'cabinet' },
  { id: 'bed', x: 6.6, z: -5.9, w: 3.2, d: 1.9, h: 0.72, kind: 'bed' },
  { id: 'wardrobe', x: 8.45, z: -3.2, w: 0.9, d: 2.2, h: 2.25, kind: 'wardrobe' },
  { id: 'phone', x: 3.0, z: -6.55, w: 0.9, d: 0.55, h: 0.82, kind: 'phone' },
  { id: 'sofa', x: 4.2, z: 5.6, w: 3.0, d: 1.15, h: 0.95, kind: 'sofa' },
  { id: 'tv', x: 4.2, z: 6.65, w: 2.2, d: 0.35, h: 1.25, kind: 'tv' },
  { id: 'shelf', x: -8.55, z: 2.2, w: 0.7, d: 2.6, h: 1.7, kind: 'shelf' },
  { id: 'rug', x: 4.2, z: 3.6, w: 3.4, d: 2.2, h: 0.03, kind: 'rug', walkable: true },
  // Estudio (decoración con colisión; ninguna tarea vive aquí)
  { id: 'desk', x: 5.5, z: -12.35, w: 2.3, d: 0.85, h: 0.8, kind: 'desk' },
  { id: 'bookshelf', x: 2.5, z: -10.2, w: 0.75, d: 3.6, h: 2.05, kind: 'bookshelf' },
  { id: 'armchair', x: 7.9, z: -8.6, w: 1.05, d: 1.05, h: 0.95, kind: 'armchair', rot: -0.6 },
  { id: 'rugEstudio', x: 5.6, z: -10.1, w: 3.6, d: 2.4, h: 0.03, kind: 'rug', walkable: true },
  { id: 'plantEstudio', x: 8.45, z: -12.45, w: 0.6, d: 0.6, h: 1.1, kind: 'plant' },
  { id: 'lampEstudio', x: 3.3, z: -12.5, w: 0.45, d: 0.45, h: 1.65, kind: 'floorlamp' },
  // Patio trasero
  { id: 'tree', x: -7.4, z: 11.4, w: 0.8, d: 0.8, h: 3.4, kind: 'tree' },
  { id: 'casita', x: -8.05, z: 8.35, w: 1.15, d: 1.05, h: 1.05, kind: 'casita' },
  { id: 'picnic', x: -4.7, z: 10.9, w: 1.9, d: 1.15, h: 0.78, kind: 'picnic' },
  { id: 'swing', x: 0.1, z: 11.7, w: 2.7, d: 0.8, h: 2.2, kind: 'swing' },
];
const COLLIDERS = WALLS.concat(BOUNDARY_WALLS, VOID_COLLIDERS,
  FURNITURE.filter(f => !f.walkable));
const STATIONS = {
  fridge: { x: -8.2, z: -5.2, label: 'Refrigerador', icon: '🍔' },
  table: { x: -5.8, z: -2.4, label: 'Mesa de la cocina', icon: '🧺' },
  soap: { x: 0.6, z: -5.4, label: 'Jabón', icon: '🧼' },
  tub: { x: -1.2, z: -5.1, label: 'Tina', icon: '🛁' },
  shower: { x: 1.35, z: -5.2, label: 'Regadera', icon: '🚿' },
  medicine: { x: 1.3, z: -2.95, label: 'Botiquín', icon: '💊' },
  toilet: { x: -2.35, z: -2.95, label: 'Inodoro', icon: '🚽' },
  bed: { x: 6.6, z: -4.35, label: 'Cama', icon: '🛏️' },
  wardrobe: { x: 7.55, z: -3.2, label: 'Armario', icon: '🎣' },
  phone: { x: 3.0, z: -5.75, label: 'Teléfono', icon: '☎️' },
  ball: { x: -4.5, z: 3.2, label: 'Pelota', icon: '⚽' },
  games: { x: -4.5, z: 3.2, label: 'Sala de juegos', icon: '🧸' },
  door: { x: 8.35, z: 5.2, label: 'Puerta de salida', icon: '🚪' },
  note: { x: 5.2, z: -3.4, label: 'Nota de Poulina', icon: '💌' },
  box: { x: 6.8, z: 1.2, label: 'Caja misteriosa', icon: '📦' },
  battery: { x: -4.2, z: -6.0, label: 'Batería', icon: '🔋' },
  wheels: { x: -7.6, z: 5.9, label: 'Ruedas', icon: '🛞' },
  car: { x: 2.2, z: 1.6, label: 'Carrito de juguete', icon: '🚗' },
  // Sabor de las zonas nuevas (lejos de toda tarea: nunca roban
  // la interacción principal; el columpio distrae de noche).
  columpio: { x: 0.1, z: 10.7, label: 'Columpio', icon: '🛝' },
  escritorio: { x: 5.5, z: -11.3, label: 'Escritorio', icon: '📚' },
};
const COLLECTIBLES = [
  { id: 0, x: -3.8, z: -6.4 }, { id: 1, x: -2.5, z: -1.7 }, { id: 2, x: 8.4, z: -6.4 },
  { id: 3, x: -8.4, z: 0.2 }, { id: 4, x: -1.2, z: 6.4 }, { id: 5, x: 1.0, z: 0.2 },
  { id: 6, x: 8.4, z: 2.6 }, { id: 7, x: 6.8, z: 6.4 }, { id: 8, x: -6.8, z: -1.8 },
];
const NEED_KEYS = ['hambre', 'higiene', 'salud', 'diversion', 'sueno'];
const NEED_LABELS = { hambre: 'Hambre', higiene: 'Higiene', salud: 'Salud', diversion: 'Diversión', sueno: 'Sueño' };
/* Días e historia (biblia resumida): rutina → celos → escape. */
const DAYS = [
  {
    title: 'Día 1 · La rutina',
    steps: [
      { label: 'Recoger comida', hint: 'Ve al refrigerador de la cocina', target: 'fridge', carry: '🍔', need: 'hambre' },
      { label: 'Darle de comer a Bou', hint: 'Lleva la comida hasta Bou', target: 'bou', need: 'hambre', pet: 'bou' },
      { label: 'Recoger el jabón', hint: 'El jabón está en el baño', target: 'soap', carry: '🧼', need: 'higiene' },
      { label: 'Bañar a Bou en la tina', hint: 'Acércate a la tina con el jabón', target: 'tub', need: 'higiene', pet: 'bou' },
      { label: 'Enjuagar a Bou', hint: 'Enjuaga a Bou en la regadera', target: 'shower', need: 'higiene', pet: 'bou' },
      { label: 'Darle su medicina', hint: 'La medicina está en el botiquín', target: 'medicine', need: 'salud', pet: 'bou' },
      { label: 'Jugar con la pelota', hint: 'Juega con Bou en la sala de juegos', target: 'ball', need: 'diversion', pet: 'bou' },
      { label: 'Acostar a Bou a dormir', hint: 'Acuesta a Bou en su cama y apaga la luz', target: 'bed', need: 'sueno', pet: 'bou' },
    ],
  },
  {
    title: 'Día 2 · La llegada y los celos',
    steps: [
      { label: 'Abrir la caja misteriosa', hint: 'Algo se mueve dentro de la caja en la sala…', target: 'box', need: 'diversion' },
      { label: 'Recoger comida para Bou', hint: 'Recoge comida del refrigerador', target: 'fridge', carry: '🍔', need: 'hambre' },
      { label: 'Darle de comer a Bou', hint: 'Lleva la comida hasta Bou', target: 'bou', need: 'hambre', pet: 'bou' },
      { label: 'Recoger comida para Poulina', hint: 'Recoge más comida del refrigerador', target: 'fridge', carry: '🍎', need: 'hambre' },
      { label: 'Darle de comer a Poulina', hint: 'Lleva la comida hasta Poulina', target: 'poulina', need: 'hambre', pet: 'poulina' },
      { label: 'Llevarlos a la sala de juegos', hint: 'Bou y Poulina te siguen: ve a la sala de juegos', target: 'games', auto: true, need: 'diversion' },
      { label: 'Ir de compras', hint: 'Recoge la caja de compras en la puerta', target: 'door', carry: '🧺', need: 'hambre' },
      { label: 'Guardar las compras', hint: 'Deja la caja en la mesa de la cocina', target: 'table', need: 'hambre' },
      { label: 'Revisar el teléfono', hint: 'El teléfono de la recámara no suena bien…', target: 'phone', need: 'salud' },
      { label: 'Leer la nota de Poulina', hint: 'Hay una nota en la recámara…', target: 'note', need: 'sueno' },
    ],
  },
  {
    title: 'Día 3 · ¡Escapa de Bou!',
    steps: [
      { label: 'Encontrar la batería', hint: 'La batería está en la cocina. Muévete despacio: Bou escucha', target: 'battery', carry: '🔋' },
      { label: 'Encontrar las ruedas', hint: 'Las ruedas están en la sala de juegos', target: 'wheels', carry: '🛞' },
      { label: 'Reparar el carrito', hint: 'Repara el carrito de juguete en la sala', target: 'car' },
      { label: '¡Escapar en el carrito!', hint: '¡A la puerta de salida, rápido!', target: 'door', auto: true },
    ],
  },
];
function freshNeeds(v) {
  const n = {}; NEED_KEYS.forEach(k => { n[k] = v; }); return n;
}
function newState() {
  return {
    day: 0, step: 0, carry: null, collected: [], completed: false, ending: null,
    needs: { bou: freshNeeds(55), poulina: freshNeeds(60) },
    flags: { poulinaHere: false, phoneBroken: false, hasCar: false, paleta: false,
      pizza: false, llave: false, cana: false, poulinaSpider: false, medicina: false },
    player: { x: 4.2, z: 2.2, yaw: Math.PI, pitch: 0 },
    bou: { x: 5.8, z: 0.4 }, poulina: { x: 6.8, z: 0.2 },
    giant: { x: 6.6, z: -5.2 }, jealous: 0,
    unlockedDay: 0, bestEscapeTime: null,
  };
}
let S = newState();
let active = false, screen = 'menu', onExit = null, soundOn = true;
let dialogue = [], dialogueT = 0, elapsed = 0;
let runHeld = false, crouching = false, stamina = 100, exhausted = false;
let timeTrial = false, escapeTime = 0, lastEscapeTime = null;
let foodThrow = null, chew = { pet: null, t: 0 }, scrub = null, bubbleT = 0;
/* Modo Torre POU.EXE (v1.9.0): adaptación del build Unity analizado
   (FPS de hordas: 7 zonas/oleadas, jefe gigante, muerte al contacto,
   oscuridad + linterna + ojos rojos). Escala móvil: oleadas cortas,
   jefe de 20 impactos (el original: 99) y sin gore: los Poucitos
   se desvanecen en chispas. No toca el guardado principal. */
const TOWER_WAVES = [3, 6, 5, 5, 4, 3, 8]; // proporción de 3/66/51/52/44/20/84
const TOWER_LINES = [
  'Zona 1 · Se escuchan pasitos en la oscuridad…',
  'Zona 2 · ¡Vienen más! Apunta con la mira y dispara.',
  'Zona 3 · Sus ojos rojos te están mirando.',
  'Zona 4 · No dejes que te toquen.',
  'Zona 5 · La torre se está quedando sin luz…',
  'Zona 6 · Casi llegas arriba. Respira.',
  'Zona 7 · ¡El Pou gigante despertó!',
];
const TOWER_SPAWNS = [
  { x: -7.5, z: -5.5 }, { x: 7.5, z: -5.5 }, { x: -7.5, z: 5.5 }, { x: 7.5, z: 5.5 },
  { x: -6, z: 0.5 }, { x: 5.5, z: 0.5 }, { x: 0.5, z: -5.5 }, { x: -4.5, z: 5.8 },
];
let towerMode = false, towerWave = 0, towerEnemies = [], towerBossHp = 0;
let towerShotCd = 0, towerKills = 0, towerBest = 0;
try { towerBest = parseInt(localStorage.getItem('pou-venganza-torre-best') || '0', 10) || 0; } catch (e) {}
function towerAlive() { return towerEnemies.filter(e => e.alive).length + (towerWave === 6 && towerBossHp > 0 ? 1 : 0); }
function spawnTowerWave(w) {
  towerWave = w;
  towerEnemies = [];
  const n = TOWER_WAVES[w];
  for (let i = 0; i < n; i++) {
    const sp = TOWER_SPAWNS[(i + w * 3) % TOWER_SPAWNS.length];
    towerEnemies.push({ x: sp.x, z: sp.z, alive: true, speed: 1.15 + w * 0.14 + (i % 3) * 0.12, phase: i * 1.37 });
  }
  if (w === 6) { towerBossHp = 20; S.giant = { x: 6.6, z: -5.2 }; }
  dialogue = []; dialogueT = 0;
  say('Torre', TOWER_LINES[w]);
  toast('🗼 ' + TOWER_LINES[w]);
  sfx('phase');
  if (w > towerBest) {
    towerBest = w;
    try { localStorage.setItem('pou-venganza-torre-best', String(towerBest)); } catch (e) {}
  }
}
function startTower() {
  const keep = { collected: S.collected, unlockedDay: S.unlockedDay, bestEscapeTime: S.bestEscapeTime };
  S = newState();
  S.collected = keep.collected; S.unlockedDay = keep.unlockedDay; S.bestEscapeTime = keep.bestEscapeTime;
  S.day = 2; S.step = 0; S.flags.poulinaHere = false;
  S.player = { x: 4.2, z: 2.2, yaw: Math.PI, pitch: 0 };
  towerMode = true; towerKills = 0; towerShotCd = 0; towerBossHp = 0;
  dialogue = []; dialogueT = 0;
  resetRuntime();
  screen = 'playing';
  spawnTowerWave(0);
  showPanels(); refreshHud(true);
  return true;
}
function towerEnd(win) {
  screen = win ? 'win' : 'caught';
  S.ending = win ? 'torre' : null;
  if (win) { towerBest = 7; try { localStorage.setItem('pou-venganza-torre-best', '7'); } catch (e) {} }
  sfx(win ? 'win' : 'caught');
  showPanels();
}
/* Disparo con la mira central (original: raycast, 0,3 s, munición infinita). */
function shootTower() {
  if (!towerMode || screen !== 'playing' || towerShotCd > 0) return false;
  towerShotCd = 0.3;
  sfx('laser');
  const fwdX = -Math.sin(S.player.yaw), fwdZ = -Math.cos(S.player.yaw);
  let best = null, bestScore = 0.86; // coseno mínimo ≈ apuntar de verdad
  const consider = (x, z, ref, maxD) => {
    const dx = x - S.player.x, dz = z - S.player.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.4 || d > (maxD || 18)) return;
    const dot = (dx * fwdX + dz * fwdZ) / d;
    if (dot > bestScore) { bestScore = dot; best = ref; }
  };
  for (const e of towerEnemies) if (e.alive) consider(e.x, e.z, e);
  if (towerWave === 6 && towerBossHp > 0) consider(S.giant.x, S.giant.z, 'boss', 20);
  if (!best) return true; // disparo al aire
  if (best === 'boss') {
    towerBossHp--; towerKills++;
    say('Pou gigante', towerBossHp > 0 ? '¡AU! ¡Eso dolió! (' + towerBossHp + ')' : '¡NOOO! ¡La torre es tuya!');
    sfx('pop');
    if (towerBossHp <= 0 && towerAlive() === 0) towerEnd(true);
  } else {
    best.alive = false; towerKills++;
    sfx('pop');
    if (towerAlive() === 0) {
      if (towerWave >= 6) towerEnd(true);
      else spawnTowerWave(towerWave + 1);
    }
  }
  refreshHud(true);
  return true;
}
function updateTower(dt) {
  if (towerShotCd > 0) towerShotCd -= dt;
  for (const e of towerEnemies) {
    if (!e.alive) continue;
    followPet(e, S.player.x, S.player.z, e.speed, dt, 0);
    if (Math.hypot(S.player.x - e.x, S.player.z - e.z) < 0.85) {
      say('Poucito', '¡Te atrapé!');
      towerEnd(false);
      return;
    }
  }
  if (towerWave === 6 && towerBossHp > 0) {
    followPet(S.giant, S.player.x, S.player.z, 1.05, dt, 0);
    S.bou.x = S.giant.x; S.bou.z = S.giant.z;
    const d = Math.hypot(S.player.x - S.giant.x, S.player.z - S.giant.z);
    if (d < 1.35) { towerEnd(false); return; }
    heartT -= dt;
    if (d < 6 && heartT <= 0) { heartT = clamp(d / 6, 0.45, 1); sfx('heart'); }
  }
}
function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec === null) return '—';
  const m = Math.floor(sec / 60), ss = sec - m * 60;
  return m + ':' + (ss < 10 ? '0' : '') + ss.toFixed(1);
}
function say(who, text) { dialogue.push({ who, text }); if (dialogue.length > 3) dialogue.shift(); }
function currentStep() { const d = DAYS[S.day]; return d ? d.steps[S.step] || null : null; }
function targetPos() {
  const st = currentStep(); if (!st) return null;
  if (st.target === 'bou') return S.day === 2 ? S.giant : S.bou;
  if (st.target === 'poulina') return S.poulina;
  return STATIONS[st.target] || null;
}
function roomAt(x, z) {
  for (const r of ROOMS) if (x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1) return r.id;
  return 'sala';
}
/* Colisión círculo vs AABB con deslizamiento por eje. La caja
   total BOUNDS cierra el perímetro exterior (fachadas, cerca
   del patio y paredes del estudio); BOUNDARY_WALLS y los
   «void» cierran la planta en «S» dejando solo las puertas. */
function hitsWall(x, z, r) {
  if (x < BOUNDS.minX + r || x > BOUNDS.maxX - r || z < BOUNDS.minZ + r || z > BOUNDS.maxZ - r) return true;
  for (const c of COLLIDERS) {
    const dx = Math.max(Math.abs(x - c.x) - c.w / 2, 0);
    const dz = Math.max(Math.abs(z - c.z) - c.d / 2, 0);
    if (dx * dx + dz * dz < r * r) return true;
  }
  return false;
}
function moveActor(p, dx, dz, r) {
  if (!hitsWall(p.x + dx, p.z, r)) p.x += dx;
  if (!hitsWall(p.x, p.z + dz, r)) p.z += dz;
  p.x = clamp(p.x, BOUNDS.minX + r, BOUNDS.maxX - r);
  p.z = clamp(p.z, BOUNDS.minZ + r, BOUNDS.maxZ - r);
}
/* Cámara primera persona sin atravesar paredes: el jugador ya
   colisiona con radio 0,34 (la cámara va en su centro y el
   plano cercano es 0,05), pero si algo lo dejara pegado o
   dentro de un AABB (teletransporte, empuje), la cámara se
   expulsa por el eje más corto con radio propio de 0,18.
   Los «void» se saltan: son esquinas inexistentes enormes y
   expulsar desde ahí teletransportaría la vista. */
function resolveCamera(x, z) {
  const r = 0.18;
  let cx = clamp(x, BOUNDS.minX + r, BOUNDS.maxX - r);
  let cz = clamp(z, BOUNDS.minZ + r, BOUNDS.maxZ - r);
  for (const c of COLLIDERS) {
    if (c.void) continue;
    const dx = cx - c.x, dz = cz - c.z;
    const px = c.w / 2 + r - Math.abs(dx), pz = c.d / 2 + r - Math.abs(dz);
    if (px > 0 && pz > 0) {
      if (px < pz) cx = c.x + (dx >= 0 ? 1 : -1) * (c.w / 2 + r);
      else cz = c.z + (dz >= 0 ? 1 : -1) * (c.d / 2 + r);
    }
  }
  return { x: cx, z: cz };
}
/* Ruta por puertas entre cuartos (para Bou gigante). */
function nextWaypoint(from, to) {
  const rf = roomAt(from.x, from.z), rt = roomAt(to.x, to.z);
  if (rf === rt) return to;
  const prev = { [rf]: null }, queue = [rf];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === rt) break;
    for (const d of DOORS) {
      const nxt = d.a === cur ? d.b : (d.b === cur ? d.a : null);
      if (nxt && !(nxt in prev)) { prev[nxt] = { from: cur, door: d }; queue.push(nxt); }
    }
  }
  if (!(rt in prev)) return to;
  let cur = rt, door = null;
  while (prev[cur]) { door = prev[cur].door; cur = prev[cur].from; }
  return door || to;
}

/* ---------- Guardado v3 con migración desde 2D (v1/v2) ---------- */
function parseSave(raw) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    return (p && typeof p === 'object' && !Array.isArray(p) && p.started) ? p : null;
  } catch (e) { return null; }
}
function migrateSave(p) {
  if (!p) return null;
  const v = Number.isInteger(p.version) ? p.version : 1;
  if (v > SAVE_VERSION) return null; // futuro: no adivinar ni sobrescribir
  const st = newState();
  if (v < 3) { // 2D: phase/step -> día/paso, coleccionables se conservan
    st.day = clamp(Number.isInteger(p.phase) ? p.phase : 0, 0, 2);
    st.step = clamp(Number.isInteger(p.step) ? p.step : 0, 0, DAYS[st.day].steps.length - 1);
    st.carry = typeof p.carry === 'string' ? p.carry : null;
    st.flags.poulinaHere = st.day >= 1;
    st.flags.phoneBroken = st.day >= 2;
    if (st.day === 2) { st.step = 0; st.carry = null; } // escape nuevo: desde la batería
  } else {
    st.day = clamp(Number.isInteger(p.day) ? p.day : 0, 0, 2);
    st.step = clamp(Number.isInteger(p.step) ? p.step : 0, 0, DAYS[st.day].steps.length - 1);
    st.carry = typeof p.carry === 'string' ? p.carry : null;
    if (p.needs && typeof p.needs === 'object') {
      for (const pet of (towerMode ? [] : ['bou', 'poulina'])) {
        if (p.needs[pet]) for (const k of NEED_KEYS) {
          const n = Number(p.needs[pet][k]);
          if (Number.isFinite(n)) st.needs[pet][k] = clamp(n, 0, 100);
        }
      }
    }
    if (p.flags && typeof p.flags === 'object') {
      for (const k of Object.keys(st.flags)) st.flags[k] = !!p.flags[k];
    }
    st.ending = typeof p.ending === 'string' ? p.ending : null;
    // Posición exacta guardada (v2.2.0): continuar te deja donde
    // estabas, no de vuelta en la sala.
    if (p.player && Number.isFinite(p.player.x) && Number.isFinite(p.player.z)) {
      st.player = { x: clamp(p.player.x, BOUNDS.minX + 0.4, BOUNDS.maxX - 0.4),
        z: clamp(p.player.z, BOUNDS.minZ + 0.4, BOUNDS.maxZ - 0.4),
        yaw: Number.isFinite(p.player.yaw) ? p.player.yaw : Math.PI,
        pitch: clamp(Number(p.player.pitch) || 0, -0.9, 0.9) };
      st._posGuardada = true;
    }
    for (const pet of ['bou', 'poulina', 'giant']) {
      if (p[pet] && Number.isFinite(p[pet].x) && Number.isFinite(p[pet].z)) {
        st[pet] = { x: p[pet].x, z: p[pet].z };
      }
    }
    st.jealous = clamp(Number(p.jealous) || 0, 0, 100);
    st.unlockedDay = clamp(Number.isInteger(p.unlockedDay) ? p.unlockedDay : st.day, st.day, 2);
    const bt = Number(p.bestEscapeTime);
    st.bestEscapeTime = Number.isFinite(bt) && bt > 0 ? bt : null;
  }
  const posGuardada = st._posGuardada ? { ...st.player } : null;
  const actoresGuardados = { bou: { ...st.bou }, poulina: { ...st.poulina }, giant: { ...st.giant } };
  st.collected = Array.isArray(p.collected)
    ? p.collected.filter(id => Number.isInteger(id) && id >= 0 && id < COLLECTIBLES.length) : [];
  st.completed = !!p.completed;
  if (st.completed) st.unlockedDay = 2;
  placeActors(st);
  if (posGuardada) {
    st.player = posGuardada;
    st.bou = actoresGuardados.bou; st.poulina = actoresGuardados.poulina;
    st.giant = actoresGuardados.giant;
  }
  delete st._posGuardada;
  return st;
}
function placeActors(st) {
  if (st.day === 2) {
    st.player = { x: 4.2, z: 2.2, yaw: Math.PI, pitch: 0 };
    st.giant = { x: 6.6, z: -5.2 };
    st.bou = { x: 6.6, z: -5.2 };
  } else {
    st.player = { x: 4.2, z: 2.2, yaw: Math.PI, pitch: 0 };
    st.bou = { x: 5.8, z: 0.4 };
    st.poulina = { x: 6.8, z: 0.2 };
  }
}
function loadSave() {
  let p = null;
  try { p = parseSave(localStorage.getItem(SAVE_KEY)); } catch (e) {}
  if (!p) { try { p = parseSave(localStorage.getItem(SAVE_KEY + '-bak')); } catch (e) {} }
  return migrateSave(p);
}
/* Causa raíz del «no se guarda / Continuar no sirve» (v2.2.0):
   solo se guardaba al completar una tarea, sin la posición, y ni
   al salir ni al pausar ni al cerrar la app se guardaba nada; al
   continuar volvías al inicio del paso en la sala y parecía que
   el progreso se había perdido. Ahora: autoguardado cada 2 s
   jugando, al pausar, al salir, al ocultar la app y al cerrarla,
   con día, tarea, necesidades y posición exacta. La Torre nunca
   pisa el guardado principal. */
let lastAutoSave = 0;
function save() {
  if (towerMode) return; // la Torre no toca la partida principal
  try {
    const prev = localStorage.getItem(SAVE_KEY);
    if (prev && parseSave(prev)) localStorage.setItem(SAVE_KEY + '-bak', prev);
  } catch (e) {}
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: SAVE_VERSION, day: S.day, step: S.step, carry: S.carry,
      collected: S.collected, completed: S.completed, ending: S.ending,
      needs: S.needs, flags: S.flags, jealous: S.jealous, started: true,
      unlockedDay: S.unlockedDay, bestEscapeTime: S.bestEscapeTime,
      player: { ...S.player }, bou: { ...S.bou },
      poulina: { ...S.poulina }, giant: { ...S.giant },
      savedAt: Date.now(),
    }));
  } catch (e) {}
}
/* ---------- Flujo de días, tareas y finales ---------- */
let toastMsg = '', toastUntil = 0, toastDay = -1;
function toast(msg, day) { toastMsg = msg; toastDay = (day === undefined ? -1 : day); toastUntil = elapsed + 3.4; const el = $('veng-toast'); if (el) { el.textContent = msg; el.classList.remove('hidden'); } }
function restoreNeed(pet, key, amt) {
  if (!pet || !key || !S.needs[pet]) return;
  S.needs[pet][key] = clamp(S.needs[pet][key] + (amt || 45), 0, 100);
}
function finishEnding(kind) {
  S.ending = kind; S.completed = kind !== 'malo';
  if (S.completed) S.unlockedDay = 2;
  if (timeTrial && S.day === 2 && kind !== 'malo' && escapeTime > 0) {
    lastEscapeTime = escapeTime;
    if (!S.bestEscapeTime || escapeTime < S.bestEscapeTime) S.bestEscapeTime = escapeTime;
  }
  screen = kind === 'malo' ? 'caught' : 'win';
  save(); showPanels(); sfx(kind === 'malo' ? 'caught' : 'win');
}
function completeStep() {
  const st = currentStep(); if (!st) return;
  if (st.need && st.pet) restoreNeed(st.pet, st.need);
  if (st.carry) S.carry = st.carry; else if (st.pet || st.target === 'table' || st.target === 'car') S.carry = null;
  sfx('pop');
  S.step++;
  if (S.step >= DAYS[S.day].steps.length) {
    if (S.day === 0) {
      S.day = 1; S.step = 0; S.carry = null; S.unlockedDay = Math.max(S.unlockedDay, 1);
      say('Bou', '¿Escuchaste eso? Algo llegó a la casa…');
      toast('Día 2 · La llegada y los celos', 1); sfx('phase');
    } else if (S.day === 1) {
      screen = 'note'; showPanels(); save(); return;
    } else {
      finishEnding(S.collected.length >= 9 ? 'popos' : 'bueno');
      return;
    }
  }
  save(); refreshHud(true);
}
function closeNote() {
  if (screen !== 'note') return;
  S.day = 2; S.step = 0; S.carry = null; S.flags.phoneBroken = true;
  S.unlockedDay = 2; escapeTime = 0;
  placeActors(S);
  screen = 'playing';
  say('Bou', 'Ahora tú eres MI mascota… ¡encuéntrame si puedes!');
  toast('Día 3 · ¡Escapa de Bou! Busca la batería y las ruedas', 2);
  sfx('phase'); save(); showPanels(); refreshHud(true);
}
function secretReady() { return S.flags.paleta && S.flags.pizza && S.flags.cana; }
/* Alimentar lanzando la comida a la boca: proyectil en arco + masticar. */
function throwFood(pet) {
  const target = pet === 'poulina' ? S.poulina : S.bou;
  foodThrow = { t: 0, dur: 0.55, pet,
    from: { x: S.player.x, y: 1.35, z: S.player.z },
    to: { x: target.x, y: 0.72, z: target.z } };
  chew = { pet, t: 1.5 };
  say(pet === 'poulina' ? 'Poulina' : 'Bou', '¡Ñam, ñam! ¡Qué rico!');
  sfx('chew');
}
/* Bañar frotando con la esponja: burbujas unos segundos y luego enjuagar. */
function startScrub() {
  if (scrub) return;
  scrub = { t: 0, dur: 2.4 };
  bubbleT = 0;
  say('Bou', '¡Burbujas! Frota, frota…');
  toast('🧽 Frotando con la esponja…');
  sfx('bubbles');
}
function interactStation(id) {
  const st = currentStep();
  // Secretos y easter eggs (no bloquean la tarea principal)
  if (id === 'toilet' && !S.flags.llave) {
    S.flags.llave = true;
    say('Inodoro', '¡Una criatura del inodoro te da una llave dorada!');
    toast('🔑 Conseguiste la llave del armario'); sfx('pop'); save(); return true;
  }
  if (id === 'wardrobe') {
    if (!S.flags.llave) { say('Armario', 'Está cerrado con llave. Algo huele raro en el baño…'); return true; }
    if (!S.flags.cana) {
      S.flags.cana = true; say('Armario', '¡Una caña de pescar! ¿Para qué servirá?');
      toast('🎣 Conseguiste la caña de pescar'); sfx('pop'); save(); return true;
    }
  }
  if (S.day === 2 && id === 'fridge' && !S.flags.paleta) {
    S.flags.paleta = true; say('Congelador', 'Una paleta de hielo casera. Poulina la adoraba…');
    toast('🍦 Paleta de hielo conseguida'); sfx('pop'); save(); return true;
  }
  if (S.day === 2 && id === 'table' && !S.flags.pizza) {
    S.flags.pizza = true; say('Mesa', 'Quedó una pizza fría de anoche.');
    toast('🍕 Pizza conseguida'); sfx('pop'); save(); return true;
  }
  if (id === 'medicine' && S.flags.poulinaSpider && !S.flags.medicina) {
    S.flags.medicina = true; S.carry = '💊';
    say('Botiquín', 'Medicina para curar a Bou herido.');
    toast('💊 Lleva la medicina hasta Bou'); sfx('pop'); save(); return true;
  }
  if (id === 'ball' && S.day === 2) { distractGiant('ball'); return true; }
  if (id === 'bed' && S.day === 2) { distractGiant('sleep'); return true; }
  // Zonas nuevas: sabor de día y, de noche, el columpio que
  // chirría distrae a Bou gigante igual que la pelota.
  if (id === 'columpio') {
    if (S.day === 2) { distractGiant('columpio'); return true; }
    say(S.flags.poulinaHere ? 'Poulina' : 'Bou', '¡El columpio! Empújame, empújame…');
    toast('🛝 El columpio del patio chirría suave'); sfx('ball'); return true;
  }
  if (id === 'escritorio') {
    if (S.day === 2) say('Escritorio', 'Libros de cuentos con tu nombre escrito en cada página…');
    else if (S.flags.poulinaHere) say('Poulina', 'Aquí leo cuentos. Bou siempre se duerme en el mismo.');
    else say('Bou', 'Este es mi estudio. No toques mis cuentos… bueno, uno sí.');
    toast('📚 Estudio: cuentos, globo terráqueo y lámpara'); sfx('pop'); return true;
  }
  if (!st || st.auto) return false;
  if (st.target !== id) return false;
  // Diálogos cortos de terror/reacción (sin cinemática larga)
  if (id === 'box') {
    S.flags.poulinaHere = true;
    say('Poulina', '¡Hola! Soy Poulina. ¿Me cuidas también?');
    say('Bou', '…¿Y ella quién es?');
    S.jealous = clamp(S.jealous + 25, 0, 100);
  }
  if (id === 'phone') {
    S.flags.phoneBroken = true;
    say('Teléfono', 'Alguien arrancó el número 9. No puedes pedir ayuda.');
    say('Bou', 'Nadie va a venir por ti.');
  }
  if (id === 'bou' && S.day === 1) S.jealous = clamp(S.jealous + 10, 0, 100);
  if (id === 'poulina') {
    say('Poulina', '¡Gracias! Estaba delicioso, de verdad.');
    S.jealous = clamp(S.jealous + 30, 0, 100);
    say('Bou', 'Siempre ella… siempre ella.');
  }
  if (id === 'car') {
    S.flags.hasCar = true;
    say('Carrito', '¡El carrito funciona! Ahora sí, ¡a escapar!');
    toast('🚗 ¡Ya tienes el carrito! Corre a la salida');
  }
  if ((id === 'bou' || id === 'poulina') && st.need === 'hambre') throwFood(id);
  if (id === 'tub') { startScrub(); return true; } // completa al terminar de frotar
  if (id === 'ball') sfx('ball');
  if (id === 'shower') sfx('bubbles');
  completeStep();
  return true;
}
let giantDistract = { t: 0, x: 0, z: 0, sleep: false };
function distractGiant(kind) {
  if (kind === 'ball') {
    giantDistract = { t: 6, x: STATIONS.ball.x, z: STATIONS.ball.z, sleep: false };
    say('Bou', '¿La pelota? ¡Mi pelota!');
    toast('⚽ Bou fue por la pelota. ¡Aprovecha!');
  } else if (kind === 'columpio') {
    giantDistract = { t: 6, x: STATIONS.columpio.x, z: STATIONS.columpio.z, sleep: false };
    say('Bou', '¿El columpio? ¡Ese chirrido es mío!');
    toast('🛝 Bou fue al patio por el columpio. ¡Aprovecha!');
  } else {
    giantDistract = { t: 8, x: STATIONS.bed.x, z: STATIONS.bed.z, sleep: true };
    say('Bou', 'Tengo… sueño…');
    toast('💤 Bou se fue a dormir un rato. ¡Muévete!');
  }
  sfx('pop');
}
function nearestInteract() {
  const p = S.player;
  const cands = [];
  for (const id of Object.keys(STATIONS)) {
    const s = STATIONS[id];
    cands.push({ id, x: s.x, z: s.z, label: s.label, icon: s.icon, d: Math.hypot(p.x - s.x, p.z - s.z) });
  }
  if (S.day < 2) cands.push({ id: 'bou', x: S.bou.x, z: S.bou.z, label: 'Bou', icon: '🥔', d: Math.hypot(p.x - S.bou.x, p.z - S.bou.z) });
  else if (S.flags.poulinaSpider) cands.push({ id: 'bou', x: S.giant.x, z: S.giant.z, label: 'Bou herido', icon: '💊', d: Math.hypot(p.x - S.giant.x, p.z - S.giant.z) });
  if (S.flags.poulinaHere && S.day < 2) {
    cands.push({ id: 'poulina', x: S.poulina.x, z: S.poulina.z, label: 'Poulina', icon: '💛', d: Math.hypot(p.x - S.poulina.x, p.z - S.poulina.z) });
  } else if (S.day === 2 && !S.flags.poulinaSpider) {
    cands.push({ id: 'poulina', x: S.poulina.x, z: S.poulina.z, label: 'Poulina', icon: '💛', d: Math.hypot(p.x - S.poulina.x, p.z - S.poulina.z) });
  }
  cands.sort((a, b) => a.d - b.d);
  return cands[0] && cands[0].d <= 1.9 ? cands[0] : null;
}
function interact() {
  if (screen !== 'playing') return false;
  if (towerMode) return shootTower();
  const near = nearestInteract();
  if (!near) { toast(currentStep() ? currentStep().hint : ''); return false; }
  // Final secreto Poulina araña: paleta + pizza + caña junto a Poulina
  if (near.id === 'poulina' && S.day === 2 && secretReady() && !S.flags.poulinaSpider) {
    S.flags.poulinaSpider = true;
    say('Poulina', '¡Mi paleta! ¡Mi pizza! ¡Y la caña! ¡MÍOS!');
    say('Bou', '¡Poulina, no! ¡Esa no eres tú!');
    toast('🕷️ ¡Poulina mutó! Cura a Bou: medicina del botiquín');
    sfx('caught'); save(); refreshHud(true);
    return true;
  }
  if (near.id === 'bou' && S.flags.poulinaSpider && S.flags.medicina) {
    say('Bou', 'Gracias… ahora déjame a mí. ¡Poulina, ven aquí!');
    finishEnding('poulina');
    return true;
  }
  const ok = interactStation(near.id);
  if (!ok) toast(currentStep() ? currentStep().hint : '');
  refreshHud(true);
  return ok;
}

/* ---------- Simulación (paso fijo) ---------- */
let keys = {}, joy = { x: 0, y: 0, id: null };
let bobT = 0, heartT = 0, flicker = 1, stepSndT = 0;
function isRunning(mag) {
  return (runHeld || keys.run) && !crouching && !exhausted && stamina > 0 && mag > 0.05 && (towerMode || !S.flags.hasCar);
}
function playerSpeed(inputMag) {
  let base = towerMode ? 3.2 : (S.day < 2 ? 2.6 : (S.flags.hasCar ? 4.4 : 1.65)); // arrastrándose hasta el carrito
  if (crouching && !S.flags.hasCar) base *= 0.55; // agachado: lento pero sigiloso
  else if (isRunning(inputMag)) base *= 1.55; // correr: rápido, gasta energía y hace ruido
  return base;
}
function noiseRadius(mag) {
  if (crouching) return 4; // agachado casi no se escucha
  if (isRunning(mag)) return 18; // corriendo, Bou te oye desde lejos
  return (mag > 0.05 && mag < 0.45) ? 6.5 : 13;
}
function followPet(pet, tx, tz, speed, dt, stopDist) {
  const dx = tx - pet.x, dz = tz - pet.z;
  const d = Math.hypot(dx, dz);
  if (d <= stopDist) return d;
  const wp = nextWaypoint(pet, { x: tx, z: tz });
  const wx = wp.x - pet.x, wz = wp.z - pet.z, wd = Math.hypot(wx, wz) || 1;
  const stepLen = Math.min(d - stopDist, speed * dt);
  moveActor(pet, (wx / wd) * stepLen, (wz / wd) * stepLen, 0.32);
  return d;
}
function update(dt) {
  if (screen !== 'playing') return;
  elapsed += dt;
  if (active && !towerMode && elapsed - lastAutoSave >= 2) {
    lastAutoSave = elapsed;
    save(); // autoguardado: cerrar la app no pierde el progreso
  }
  dialogueT += dt;
  if (dialogue.length && dialogueT > 4.2) { dialogue.shift(); dialogueT = 0; }
  // Necesidades bajan despacio; las tareas las restauran.
  for (const pet of ['bou', 'poulina']) {
    if (pet === 'poulina' && !S.flags.poulinaHere) continue;
    for (const k of NEED_KEYS) S.needs[pet][k] = clamp(S.needs[pet][k] - dt * 0.55, 0, 100);
  }
  // Movimiento primera persona relativo a la mirada.
  let ix = joy.x, iz = joy.y;
  if (keys.left) ix -= 1; if (keys.right) ix += 1;
  if (keys.up) iz -= 1; if (keys.down) iz += 1;
  const mag = Math.min(1, Math.hypot(ix, iz));
  const running = isRunning(mag);
  if (running) {
    stamina = clamp(stamina - dt * 24, 0, 100);
    if (stamina <= 0) { exhausted = true; toast('😮‍💨 Sin energía: camina o agáchate para recuperarte'); }
  } else {
    stamina = clamp(stamina + dt * (crouching ? 19 : 13), 0, 100);
    if (exhausted && stamina > 28) exhausted = false;
  }
  const stealth = crouching || (mag > 0.05 && mag < 0.45);
  if (S.day === 2 && !towerMode) escapeTime += dt; // cronómetro del escape
  if (mag > 0.05) {
    const n = Math.hypot(ix, iz);
    ix /= n; iz /= n;
    const yaw = S.player.yaw;
    const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
    const sp = playerSpeed(mag) * mag;
    moveActor(S.player, (rightX * ix - fwdX * iz) * sp * dt, (rightZ * ix - fwdZ * iz) * sp * dt, 0.34);
    bobT += dt * (S.flags.hasCar ? 13 : running ? 12 : crouching ? 5 : 8);
    stepSndT -= dt;
    if (S.day === 2 && stepSndT <= 0) { stepSndT = running ? 0.26 : crouching ? 0.85 : 0.5; if (!crouching) sfx('steps'); }
  }
  S.player.stealth = stealth; S.player.running = running; S.player.crouching = crouching;
  // Mascotas que siguen y reaccionan.
  if (towerMode) {
    updateTower(dt);
    if (screen !== 'playing') return;
  } else if (S.day < 2) {
    followPet(S.bou, S.player.x, S.player.z, S.day === 1 ? 1.9 : 1.6, dt, 1.7);
    if (S.flags.poulinaHere) followPet(S.poulina, S.player.x, S.player.z, 1.7, dt, 1.95);
    // Miradas inquietantes sutiles día 1/2: Bou se queda mirando a veces.
    if (Math.random() < dt * 0.05) say('Bou', S.day === 0 ? 'Te quiero. No te vayas nunca.' : 'Ella no te quiere como yo.');
  } else if (!S.flags.poulinaSpider) {
    // Día 3: persecución con sigilo y distracciones.
    if (giantDistract.t > 0) {
      giantDistract.t -= dt;
      followPet(S.giant, giantDistract.x, giantDistract.z, 2.0, dt, 0.7);
    } else {
      const d = Math.hypot(S.player.x - S.giant.x, S.player.z - S.giant.z);
      const detect = noiseRadius(mag);
      if (d < detect || S.flags.hasCar) {
        followPet(S.giant, S.player.x, S.player.z, S.flags.hasCar ? 2.55 : 1.5, dt, 0);
      } else {
        // Patrulla inquietante por la casa.
        const wp = DOORS[Math.floor(elapsed / 7) % DOORS.length];
        followPet(S.giant, wp.x, wp.z, 0.9, dt, 0.4);
      }
      if (d < 0.95) { finishEnding('malo'); return; }
      heartT -= dt;
      if (d < 5 && heartT <= 0) { heartT = clamp(d / 5, 0.45, 1); sfx('heart'); }
    }
    S.bou.x = S.giant.x; S.bou.z = S.giant.z;
  }
  if (foodThrow) { foodThrow.t += dt; if (foodThrow.t >= foodThrow.dur) foodThrow = null; }
  if (chew.t > 0) chew.t -= dt;
  if (scrub) {
    scrub.t += dt; bubbleT -= dt;
    if (bubbleT <= 0) { bubbleT = 0.45; sfx('bubbles'); }
    if (scrub.t >= scrub.dur) {
      scrub = null;
      say('Bou', '¡Ya estoy limpio y huelo rico!');
      completeStep();
    }
  }
  // Coleccionables popó por proximidad.
  for (const c of (towerMode ? [] : COLLECTIBLES)) {
    if (S.collected.includes(c.id)) continue;
    if (Math.hypot(S.player.x - c.x, S.player.z - c.z) < 0.75) {
      S.collected.push(c.id);
      toast('💩 Popó secreta ' + S.collected.length + ' de 9');
      sfx('pop'); save(); refreshHud(true);
      if (S.collected.length >= 9 && S.day === 2) {
        say('Señora Popó', '¡Nadie toca a mi niño! ¡Bou, a dormir!');
        finishEnding('popos'); return;
      }
    }
  }
  // Tareas automáticas al llegar.
  const st = currentStep();
  if (!towerMode && st && st.auto) {
    const tp = targetPos();
    if (tp && Math.hypot(S.player.x - tp.x, S.player.z - tp.z) < 1.5) completeStep();
  }
  // Luces parpadeantes progresivas: día 2 fallos suaves, noche linterna inestable.
  if (S.day === 1) flicker = Math.random() < 0.09 ? 0.3 : (Math.random() < 0.05 ? 0.65 : 1);
  else if (S.day === 2) flicker = Math.random() < 0.045 ? 0.25 : (Math.random() < 0.04 ? 0.6 : 1);
  else flicker = 1;
}
/* ---------- Audio WebAudio propio ---------- */
let ac = null, master = null, ambientTimer = null;
function audio() {
  if (!soundOn) return null;
  try {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
      master = ac.createDynamicsCompressor();
      master.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  } catch (e) { return null; }
}
function tone(freq, dur, type, vol, slideTo, delay) {
  const ctx = audio(); if (!ctx) return;
  const t0 = ctx.currentTime + (delay || 0);
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(vol || 0.06, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function sfx(name) {
  if (!soundOn) return;
  if (name === 'pop') tone(660, 0.12, 'triangle', 0.07, 990);
  else if (name === 'phase') [392, 523, 659].forEach((f, i) => tone(f, 0.25, 'triangle', 0.07, null, i * 0.12));
  else if (name === 'caught') { tone(220, 0.7, 'sawtooth', 0.09, 55); tone(110, 0.9, 'square', 0.05, 40, 0.1); }
  else if (name === 'win') [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'triangle', 0.08, null, i * 0.13));
  else if (name === 'heart') { tone(58, 0.14, 'sine', 0.16); tone(52, 0.12, 'sine', 0.12, null, 0.16); }
  else if (name === 'start') tone(523, 0.18, 'triangle', 0.07, 784);
  else if (name === 'chew') [0, 0.16, 0.32].forEach(d => tone(180, 0.09, 'square', 0.035, 90, d));
  else if (name === 'bubbles') [0, 0.09, 0.18, 0.3].forEach((d, i) => tone(700 + i * 160, 0.08, 'sine', 0.03, 1200, d));
  else if (name === 'ball') tone(240, 0.16, 'sine', 0.09, 90);
  else if (name === 'steps') tone(95, 0.07, 'triangle', 0.045, 60);
  else if (name === 'knock') [0, 0.22].forEach(d => tone(72, 0.13, 'sine', 0.14, 48, d));
  else if (name === 'laser') tone(1400, 0.16, 'sawtooth', 0.05, 220);
  else if (name === 'breath') tone(320, 0.5, 'sine', 0.02, 210);
}
function ambient() {
  if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; }
  if (!soundOn) return;
  ambientTimer = setInterval(() => {
    if (!active || screen !== 'playing') return;
    if (towerMode) { tone(73, 1.4, 'sine', 0.045); tone(110, 0.9, 'triangle', 0.02, 98, 0.4); if (Math.random() < 0.4) sfx('knock'); }
    else if (S.day === 2) { tone(98, 1.1, 'sine', 0.035); tone(104, 1.1, 'sine', 0.025, null, 0.5); sfx('breath'); if (Math.random() < 0.3) sfx('knock'); }
    else if (S.day === 1) { tone(440, 0.7, 'sine', 0.018, 415); if (Math.random() < 0.25) sfx('knock'); }
    else { tone(523, 0.45, 'sine', 0.016); tone(659, 0.4, 'sine', 0.012, null, 0.35); }
  }, 2600);
}
/* ---------- HUD tablet + diálogo corto ---------- */
let hudT = 0;
function refreshHud(force) {
  const now = elapsed;
  if (!force && now - hudT < 0.25) return;
  hudT = now;
  const dayEl = $('veng3d-day');
  if (dayEl) dayEl.textContent = towerMode
    ? '🗼 Torre POU.EXE · Zona ' + (towerWave + 1) + ' de 7'
    : DAYS[S.day].title;
  const towerEl = $('veng3d-tower');
  if (towerEl) {
    towerEl.classList.toggle('hidden', !towerMode);
    if (towerMode) towerEl.textContent = '👁️ Quedan: ' + towerAlive() +
      (towerWave === 6 && towerBossHp > 0 ? ' · Jefe: ' + towerBossHp + ' impactos' : '') +
      ' · Apunta y toca DISPARAR';
  }
  const hintEl = $('veng3d-hint');
  const st = currentStep();
  if (hintEl) hintEl.textContent = towerMode ? 'Sobrevive a las 7 zonas. Si te tocan, pierdes.' : (st ? st.hint : '');
  const carryEl = $('veng3d-carry');
  if (carryEl) carryEl.textContent = towerMode ? '🎯 Poucitos ahuyentados: ' + towerKills : (S.carry ? 'Llevas: ' + S.carry + ' · ' : '') + '💩 ' + S.collected.length + '/9';
  const tasksEl = $('veng3d-tasks');
  if (tasksEl && tasksEl.dataset && tasksEl.dataset.sig !== (towerMode ? 'torre' + towerWave : S.day + ':' + S.step)) {
    tasksEl.dataset.sig = towerMode ? 'torre' + towerWave : S.day + ':' + S.step;
    tasksEl.innerHTML = towerMode
      ? TOWER_LINES.map((s, i) => '<li class="' + (i < towerWave ? 'done' : (i === towerWave ? 'now' : '')) + '">' +
        (i < towerWave ? '✓ ' : (i === towerWave ? '▶ ' : '· ')) + 'Zona ' + (i + 1) + ' · ' + TOWER_WAVES[i] + ' Poucitos' + (i === 6 ? ' + jefe' : '') + '</li>').join('')
      : DAYS[S.day].steps.map((s, i) =>
      '<li class="' + (i < S.step ? 'done' : (i === S.step ? 'now' : '')) + '">' +
      (i < S.step ? '✓ ' : (i === S.step ? '▶ ' : '· ')) + s.label + '</li>').join('');
  }
  const needsEl = $('veng3d-needs');
  if (needsEl) {
    const pets = towerMode ? [] : (S.flags.poulinaHere || S.day >= 1 ? ['bou', 'poulina'] : ['bou']);
    needsEl.innerHTML = pets.map(pet =>
      '<div class="veng3d-pet"><b>' + (pet === 'bou' ? 'Bou' : 'Poulina') + '</b>' +
      NEED_KEYS.map(k => '<span class="veng3d-need"><i>' + NEED_LABELS[k] + '</i>' +
        '<em><u style="width:' + Math.round(S.needs[pet][k]) + '%"></u></em></span>').join('') +
      '</div>').join('');
  }
  const dlg = $('veng3d-dialogue');
  if (dlg) {
    if (dialogue.length && screen === 'playing') {
      const d = dialogue[0];
      const words = d.text.split(' ');
      const shown = clamp(Math.floor(dialogueT / 0.16) + 1, 1, words.length);
      dlg.innerHTML = '<b>' + d.who + '</b><p>' + words.map((w, i) =>
        i === shown - 1 ? '<mark>' + w + '</mark>' : (i < shown ? w : '<span class="dim">' + w + '</span>')).join(' ') + '</p>';
      dlg.classList.remove('hidden');
    } else dlg.classList.add('hidden');
  }
  const fill = $('veng3d-stamina-fill');
  if (fill && fill.style) fill.style.width = Math.round(stamina) + '%';
  const timer = $('veng3d-timer');
  if (timer) {
    timer.classList.toggle('hidden', !(!towerMode && S.day === 2 && screen === 'playing'));
    timer.textContent = (timeTrial ? '⏱ CONTRARRELOJ ' : '⏱ ') + fmtTime(escapeTime) +
      (S.bestEscapeTime ? ' · Récord ' + fmtTime(S.bestEscapeTime) : '');
  }
  const runBtn = $('veng-run-btn');
  if (runBtn && runBtn.classList) runBtn.classList.toggle('on', !!(runHeld || keys.run));
  const crouchBtn = $('veng-crouch-btn');
  if (crouchBtn && crouchBtn.classList) {
    crouchBtn.classList.toggle('on', crouching);
    if (crouchBtn.setAttribute) crouchBtn.setAttribute('aria-pressed', crouching ? 'true' : 'false');
  }
  const btn = $('veng-interact');
  if (btn && btn.classList) { btn.classList.toggle('ready', towerMode || !!nearestInteract()); btn.textContent = towerMode ? 'DISPARAR' : 'INTERACTUAR'; }
  const toastEl = $('veng-toast');
  if (toastEl && toastDay >= 0 && toastDay !== S.day && elapsed <= toastUntil) {
    // La píldora superior anuncia el día: nunca debe quedar el día anterior.
    toastDay = S.day; toastMsg = DAYS[S.day].title; toastEl.textContent = toastMsg;
  }
  if (toastEl && elapsed > toastUntil) toastEl.classList.add('hidden');
}
const ENDINGS = {
  bueno: ['🎉 ¡ESCAPASTE!', 'Reparaste el carrito, distraíste a Bou y huiste de la casa. ¡Libre!'],
  malo: ['¡AHORA ERES SU MASCOTA!', 'Bou te atrapó en la oscuridad y te encerró en su cuarto. Sin gore: solo su mirada fija… para siempre.'],
  poulina: ['🕷️ FINAL SECRETO DE POULINA', 'Poulina araña llenó la casa de telarañas. Curaste a Bou, él la enfrentó… y ahora te mira fijamente, sin parpadear.'],
  torre: ['🗼 ¡CONQUISTASTE LA TORRE!', 'Sobreviviste a las 7 zonas y ahuyentaste al Pou gigante. Créditos de la adaptación: modo inspirado en el build POU.EXE que compartiste.'],
  popos: ['💩 FINAL SECRETO DE LAS POPÓS', 'La Popó Gigante derrotó a Bou y la Señora Popó te rescató y te cuidó. ¡Final feliz y apestoso!'],
};
function showPanels() {
  const scr = $('venganza-screen');
  if (scr && scr.dataset) scr.dataset.screen = screen;
  const show = (id, on) => { const el = $(id); if (el) el.classList.toggle('hidden', !on); };
  show('veng-menu', screen === 'menu');
  show('veng-pause', screen === 'paused');
  show('veng-caught', screen === 'caught');
  show('veng-win', screen === 'win');
  show('veng-note', screen === 'note');
  const hud = $('veng3d-hud');
  if (hud) hud.classList.toggle('hidden', screen !== 'playing');
  const cont = $('veng-continue-btn');
  if (cont) {
    const guardado = loadSave();
    cont.disabled = !guardado;
    cont.textContent = guardado
      ? '▶ CONTINUAR · Día ' + (guardado.day + 1) + ' · Tarea ' + (guardado.step + 1)
      : '▶ CONTINUAR';
  }
  [1, 2, 3].forEach(n => {
    const b = $('veng-day' + n + '-btn');
    if (b) { b.disabled = (n - 1) > S.unlockedDay; b.textContent = ((n - 1) > S.unlockedDay ? '🔒 ' : '') + 'DÍA ' + n; }
  });
  const tt = $('veng-timetrial-btn');
  if (tt) tt.disabled = S.unlockedDay < 2;
  const best = $('veng-best-time');
  if (best) best.textContent = S.bestEscapeTime
    ? 'Récord de escape: ' + fmtTime(S.bestEscapeTime)
    : (S.unlockedDay < 2 ? 'Completa hasta el Día 3 para desbloquear el contrarreloj' : 'Sin récord de escape todavía');
  const end = ENDINGS[S.ending] || ENDINGS.bueno;
  const wt = $('veng-win-title'); if (wt) wt.textContent = end[0];
  const wx = $('veng-win-text');
  if (wx) wx.textContent = end[1] + ' Coleccionables: ' + S.collected.length + ' de 9.' +
    (lastEscapeTime ? ' Tiempo de escape: ' + fmtTime(lastEscapeTime) + '.' : '') +
    (S.bestEscapeTime ? ' Récord: ' + fmtTime(S.bestEscapeTime) + '.' : '');
  const ct = $('veng-caught-title');
  if (ct) ct.textContent = towerMode ? '👁️ ¡TE ATRAPARON EN LA TORRE!' : ENDINGS.malo[0];
  const cx = $('veng-caught-text');
  if (cx) cx.textContent = towerMode
    ? 'Un Poucito te tocó en la zona ' + (towerWave + 1) + ' de 7. En el original también pierdes al contacto: inténtalo otra vez.'
    : ENDINGS.malo[1];
  const retryBtn = $('veng-caught-retry-btn');
  if (retryBtn) retryBtn.textContent = towerMode ? '↻ REINTENTAR LA TORRE' : '↻ REINTENTAR EL ESCAPE';
  const towerBtn = $('veng-tower-btn');
  if (towerBtn) towerBtn.textContent = '🗼 MODO TORRE POU.EXE' + (towerBest >= 7 ? ' ✓' : (towerBest > 0 ? ' · Zona ' + (towerBest + 1) + '/7' : ''));
  const snd = $('veng-sound-btn');
  if (snd) snd.textContent = soundOn ? '♪ SONIDO: SÍ' : '♪ SONIDO: NO';
  refreshHud(true);
}

/* ---------- Escena Three.js procedural ---------- */
let renderer = null, scene = null, camera = null, threeOK = false;
let compiledScenes = 0;
const tmpFwd = typeof THREE !== 'undefined' ? new THREE.Vector3() : null;
let bouMesh = null, poulinaMesh = null, bossMesh = null, poopMesh = null, carMesh = null;
let marker = null, flashlight = null, hemi = null, sun = null, roomLights = [];
let collectMeshes = [], webGroup = null, stainGroup = null, boxMesh = null;
let batteryMesh = null, wheelsMesh = null, noteMesh = null, ballMesh = null;
let foodMesh = null, bubbleMeshes = [];
let towerMeshes = [], towerLamps = null;
let swingPivots = [], cloudGroup = null; // columpio y nubes del patio
const matCache = {};
const geoCache = {};
function geo(key, make) {
  if (!geoCache[key]) geoCache[key] = make();
  return geoCache[key];
}
function mat(color, rough) {
  const key = color + ':' + (rough || 0.85);
  if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial({ color, roughness: rough || 0.85, metalness: 0.02 });
  return matCache[key];
}
function box(w, h, d, color, x, y, z, parent) {
  const g = geo('b' + w + 'x' + h + 'x' + d, () => new THREE.BoxGeometry(w, h, d));
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || scene).add(m); return m;
}
function cyl(rt, rb, h, color, x, y, z, parent, seg) {
  const g = geo('c' + rt + 'x' + rb + 'x' + h + 'x' + (seg || 14),
    () => new THREE.CylinderGeometry(rt, rb, h, seg || 14));
  const m = new THREE.Mesh(g, mat(color));
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  (parent || scene).add(m); return m;
}
function sph(r, color, x, y, z, parent) {
  const g = geo('s' + r, () => new THREE.SphereGeometry(r, 20, 16));
  const m = new THREE.Mesh(g, mat(color, 0.65));
  m.position.set(x, y, z); m.castShadow = true;
  (parent || scene).add(m); return m;
}
/* Personaje de la biblia compartida (personajes3d.js): identidad
   bloqueada de la referencia, color/diseño propio por personaje.
   La escala histórica (1 = Bou de día) se conserva: la fábrica
   mide ~2,16 de alto y aquí se aplica la mitad. */
function makePou(id, scale) {
  const g = window.Personajes3D.crear(THREE, id, {
    mat: (color, rough) => mat(color, rough),
  });
  g.userData.baseScale = scale || 1;
  g.scale.setScalar((scale || 1) * 0.5);
  scene.add(g);
  return g;
}
function buildHouse() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1426);
  scene.fog = new THREE.Fog(0x1a1426, 15, 36); // casa ampliada: patio/estudio a ~13 m
  camera = new THREE.PerspectiveCamera(72, 16 / 9, 0.05, 60);
  hemi = new THREE.HemisphereLight(0xfff2dd, 0x5a4a6a, 0.85);
  scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffe8bb, 0.9);
  sun.position.set(6, 9, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -12; sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 15; sun.shadow.camera.bottom = -15;
  scene.add(sun);
  // Sin luces dinámicas extra: estudio y patio (sinLuz) usan
  // hemisferio/sol de día y la linterna de noche.
  roomLights = ROOMS.filter(r => !r.sinLuz).map(r => {
    const l = new THREE.PointLight(0xffd9a0, 0.55, 9, 1.6);
    l.position.set((r.x0 + r.x1) / 2, 2.7, (r.z0 + r.z1) / 2);
    scene.add(l); return l;
  });
  flashlight = new THREE.SpotLight(0xfff3cc, 0, 16, 0.62, 0.45, 1.1);
  scene.add(flashlight); scene.add(flashlight.target);
  /* Terreno exterior: el patio y las ventanas ya no miran al vacío. */
  const ground = box(72, 0.1, 72, 0x2e5a34, 0, -0.14, 0);
  ground.castShadow = false;
  /* Suelos por cuarto con variación de material (baldosas;
     el patio es césped, sin baldosas). */
  for (const r of ROOMS) {
    const w = r.x1 - r.x0, d = r.z1 - r.z0;
    const floor = box(w, 0.08, d, r.floor, (r.x0 + r.x1) / 2, -0.04, (r.z0 + r.z1) / 2);
    floor.castShadow = false;
    if (r.outdoor) continue;
    const tileMat = mat(new THREE.Color(r.floor).multiplyScalar(0.82).getHex());
    const tileXf = [];
    for (let x = r.x0 + 1; x < r.x1; x += 1) tileXf.push([x, (r.z0 + r.z1) / 2, 0.03, d]);
    for (let z = r.z0 + 1; z < r.z1; z += 1) tileXf.push([(r.x0 + r.x1) / 2, z, w, 0.03]);
    const tiles = new THREE.InstancedMesh(geo('unitBox', () => new THREE.BoxGeometry(1, 1, 1)), tileMat, tileXf.length);
    const tm4 = new THREE.Matrix4(), tq = new THREE.Quaternion();
    tileXf.forEach((tf, idx) => {
      tm4.compose(new THREE.Vector3(tf[0], 0.006, tf[1]), tq, new THREE.Vector3(tf[2], 0.012, tf[3]));
      tiles.setMatrixAt(idx, tm4);
    });
    tiles.receiveShadow = true;
    scene.add(tiles);
  }
  box(18.6, 0.1, 14.6, 0xf7ead2, 0, HOUSE.wallH + 0.05, 0).castShadow = false; // techo casa
  box(7.6, 0.1, 6.6, 0xf7ead2, 5.5, HOUSE.wallH + 0.05, -10).castShadow = false; // techo estudio
  /* Paredes exteriores por tramos, con huecos reales de puerta
     al estudio (x=4,2 en z=-7) y al patio (x=-4,5 en z=7).
     Los tramos coinciden con BOUNDARY_WALLS/void de colisión. */
  const wallColor = 0xf2dfc4;
  const extWall = (w, d, x, z) => box(w, HOUSE.wallH, d, wallColor, x, HOUSE.wallH / 2, z);
  extWall(11.4, 0.24, -3.5, -7.12);          // norte cocina/baño x -9,2..2,2
  extWall(1.65, 0.24, 2.825, -7.12);         // norte dormitorio, oeste de la puerta
  extWall(4.45, 0.24, 6.975, -7.12);         // norte dormitorio, este de la puerta
  extWall(7.4, 0.24, 5.5, -13.12);           // norte del estudio
  extWall(0.24, 6.24, 1.88, -10);            // oeste del estudio (x=2)
  extWall(0.24, 20.4, 9.12, -3);             // este continuo: estudio+dormitorio+sala
  extWall(0.24, 14.4, -9.12, 0);             // oeste de la casa (el patio lleva cerca)
  extWall(3.95, 0.24, -7.025, 7.12);         // sur juegos, oeste de la puerta al patio
  extWall(5.95, 0.24, -0.975, 7.12);         // sur juegos, este de la puerta
  extWall(7.2, 0.24, 5.6, 7.12);             // sur de la sala x 2..9,2
  /* Marcos, dinteles y hojas abiertas de las puertas nuevas.
     La hoja queda pegada a la pared (colisión fina en
     VOID_COLLIDERS) y el hueco libre sigue siendo de 1,1 m. */
  const doorFrame = (x, z, panelX, panelZ, panelColor) => {
    box(0.12, 2.3, 0.3, 0x8a5a34, x - 0.61, 1.15, z);
    box(0.12, 2.3, 0.3, 0x8a5a34, x + 0.61, 1.15, z);
    box(1.34, 0.16, 0.3, 0x8a5a34, x, 2.38, z);
    box(1.05, 2.2, 0.06, panelColor, panelX, 1.1, panelZ); // hoja abierta
    sph(0.055, 0xffd93b, panelX + (panelX < x ? 0.42 : -0.42), 1.05, panelZ + (panelZ < z ? -0.07 : 0.07));
    const step = box(1.3, 0.07, 0.55, 0xb8a88e, x, 0.035, z); // umbral
    step.castShadow = false;
  };
  doorFrame(4.2, -7, 3.12, -7.22, 0x7a4a9e);   // estudio: hoja morada dentro
  doorFrame(-4.5, 7, -3.42, 6.82, 0x5a8a4a);   // patio: hoja verde en juegos
  /* Farolillo del porche junto a la puerta del patio (emisivo,
     sin luz dinámica) para orientarse de noche. */
  const porch = sph(0.11, 0xffe9a0, -3.55, 2.55, 7.3);
  porch.material = new THREE.MeshStandardMaterial({ color: 0xffe9a0, emissive: 0xffc95e, emissiveIntensity: 0.95 });
  porch.castShadow = false;
  box(0.07, 0.07, 0.34, 0x333333, -3.55, 2.68, 7.16);
  for (const w of WALLS) {
    box(w.w, HOUSE.wallH, w.d, 0xeed9ba, w.x, HOUSE.wallH / 2, w.z);
    box(w.w + 0.05, 0.22, w.d + 0.05, 0x8a5a34, w.x, 0.11, w.z);
  }
  /* Ventanas con luz (sol de día, luna de noche por material). */
  // La ventana sur de juegos se corre (ahí va la puerta al patio)
  // y la del dormitorio pasa a la pared norte del estudio.
  for (const [x, z, ry] of [[-6, -6.98, 0], [5.5, -12.98, 0], [-7.2, 6.98, Math.PI], [4.2, 6.98, Math.PI]]) {
    const win = box(1.7, 1.25, 0.06, 0xbfe6ff, x, 1.85, z);
    win.material = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, emissive: 0x9fd4ff, emissiveIntensity: 0.75, roughness: 0.3 });
    box(1.84, 0.09, 0.1, 0xffffff, x, 2.5, z);
    box(1.84, 0.09, 0.1, 0xffffff, x, 1.2, z);
    box(0.07, 1.3, 0.1, 0xffffff, x, 1.85, z);
    win.rotation.y = ry;
  }
  buildFurniture();
  buildExpansionDecor();
  /* Telarañas y manchas de corrupción (día 3 / día 2). */
  webGroup = new THREE.Group(); stainGroup = new THREE.Group();
  const stainMat = new THREE.MeshBasicMaterial({ color: 0x2e2118, transparent: true, opacity: 0.4 });
  const webMat = new THREE.LineBasicMaterial({ color: 0xe8e8f2, transparent: true, opacity: 0.55 });
  for (const [cx, cz] of [[-8.8, -6.8], [8.8, -6.8], [-8.8, 6.8], [8.8, 6.8], [0.2, -0.8], [-3.2, 6.8]]) {
    const pts = [];
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * Math.PI * 0.5;
      pts.push(new THREE.Vector3(cx, 3.05, cz));
      pts.push(new THREE.Vector3(cx + Math.cos(a) * 1.5 * (cx < 0 ? 1 : -1), 3.05 - Math.sin(a) * 1.3, cz + (cz < 0 ? 0.9 : -0.9)));
    }
    for (let ring = 0.35; ring <= 1; ring += 0.32) {
      for (let i = 0; i < 6; i++) {
        const a1 = (i / 6) * Math.PI * 0.5, a2 = ((i + 1) / 6) * Math.PI * 0.5;
        pts.push(new THREE.Vector3(cx + Math.cos(a1) * 1.5 * ring * (cx < 0 ? 1 : -1), 3.05 - Math.sin(a1) * 1.3 * ring, cz + (cz < 0 ? 0.9 : -0.9) * ring));
        pts.push(new THREE.Vector3(cx + Math.cos(a2) * 1.5 * ring * (cx < 0 ? 1 : -1), 3.05 - Math.sin(a2) * 1.3 * ring, cz + (cz < 0 ? 0.9 : -0.9) * ring));
      }
    }
    webGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), webMat));
  }
  for (let i = 0; i < 14; i++) {
    const stain = new THREE.Mesh(
      geo('stain' + (i % 4), () => new THREE.CircleGeometry(0.35 + (i % 4) * 0.16, 12)),
      stainMat);
    stain.position.set(-8 + (i * 1.37) % 16, 0.8 + (i % 3) * 0.7, i % 2 ? -6.97 : 6.97);
    if (i % 2 === 0) stain.rotation.y = Math.PI;
    stainGroup.add(stain);
  }
  scene.add(webGroup); scene.add(stainGroup);
  /* Personajes y objetos clave. */
  bouMesh = makePou('bou', 1);
  bossMesh = makePou('jefe', 2.1); bossMesh.visible = false;
  poulinaMesh = makePou('poulina', 0.82);
  poopMesh = makePoop(2.6); poopMesh.visible = false;
  carMesh = makeCar();
  ballMesh = sph(0.34, 0xffffff, STATIONS.ball.x, 0.34, STATIONS.ball.z);
  for (let i = 0; i < 6; i++) {
    const patch = sph(0.13, 0x222222, STATIONS.ball.x + Math.cos(i) * 0.27, 0.34 + Math.sin(i * 2) * 0.18, STATIONS.ball.z + Math.sin(i) * 0.27);
    patch.scale.z = 0.4;
  }
  boxMesh = new THREE.Group();
  box(0.85, 0.7, 0.85, 0xb07a3e, 0, 0.35, 0, boxMesh);
  box(0.9, 0.1, 0.9, 0x8a5a2a, 0, 0.74, 0, boxMesh);
  boxMesh.position.set(STATIONS.box.x, 0, STATIONS.box.z);
  scene.add(boxMesh);
  batteryMesh = new THREE.Group();
  cyl(0.14, 0.14, 0.42, 0x2e9e4f, 0, 0.25, 0, batteryMesh);
  cyl(0.06, 0.06, 0.08, 0xd8d8d8, 0, 0.5, 0, batteryMesh);
  batteryMesh.position.set(STATIONS.battery.x, 0.55, STATIONS.battery.z);
  scene.add(batteryMesh);
  wheelsMesh = new THREE.Group();
  for (const sx of [-0.28, 0.28]) {
    const wheel = cyl(0.26, 0.26, 0.14, 0x22242a, sx, 0.26, 0, wheelsMesh, 18);
    wheel.rotation.z = Math.PI / 2;
    const hub = cyl(0.1, 0.1, 0.16, 0xd8d8d8, sx, 0.26, 0, wheelsMesh, 12);
    hub.rotation.z = Math.PI / 2;
  }
  wheelsMesh.position.set(STATIONS.wheels.x, 0, STATIONS.wheels.z);
  scene.add(wheelsMesh);
  noteMesh = box(0.42, 0.03, 0.55, 0xfdf3d8, STATIONS.note.x, 0.62, STATIONS.note.z);
  noteMesh.rotation.y = 0.5;
  collectMeshes = COLLECTIBLES.map(c => {
    const m = makePoop(0.55);
    m.position.set(c.x, 0, c.z);
    return m;
  });
  marker = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0xffd93b }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.06;
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 2.4, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffd93b, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 1.2;
  marker.add(ring); marker.add(beam);
  scene.add(marker);
  /* Comida lanzada a la boca y burbujas de la esponja. */
  /* Modo Torre: pool de Poucitos de ojos rojos brillantes (sin luces
     dinámicas extra: brillo falso con material básico, como pide el
     presupuesto móvil; el original usa 321 luces de ojos). */
  towerMeshes = [];
  for (let i = 0; i < 8; i++) {
    const m = window.Personajes3D.crear(THREE, 'poucito', {
      color: window.Personajes3D.PALETA_POUCITOS[i],
      mat: (color, rough) => mat(color, rough),
    });
    m.userData.baseScale = 0.72;
    m.scale.setScalar(0.36);
    m.visible = false;
    scene.add(m);
    towerMeshes.push(m);
  }
  towerLamps = new THREE.Group();
  for (const [lx, lz] of [[-8.6, -6.6], [8.6, -6.6], [-8.6, 6.6], [8.6, 6.6], [0, -0.6], [5.5, -12.6], [-4.5, 12.6]]) {
    const lamp = sph(0.14, 0x39ff88, lx, 2.75, lz, towerLamps);
    lamp.material = new THREE.MeshBasicMaterial({ color: 0x39ff88 });
    lamp.castShadow = false;
    cyl(0.03, 0.03, 0.35, 0x333333, lx, 2.95, lz, towerLamps, 8);
  }
  towerLamps.visible = false;
  scene.add(towerLamps);
  foodMesh = sph(0.16, 0xf2a541, 0, -5, 0);
  foodMesh.visible = false;
  bubbleMeshes = [];
  for (let i = 0; i < 14; i++) {
    const b = sph(0.05 + (i % 4) * 0.02, 0xdff4ff, STATIONS.tub.x, -5, STATIONS.tub.z);
    b.material = new THREE.MeshStandardMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.65, roughness: 0.15 });
    b.visible = false;
    bubbleMeshes.push(b);
  }
}
function makePoop(scale) {
  const g = window.Personajes3D.crear(THREE, 'popo', {
    mat: (color, rough) => mat(color, rough),
  });
  g.scale.setScalar((scale || 1) * 0.55);
  scene.add(g);
  return g;
}
function makeCar() {
  const g = new THREE.Group();
  box(0.95, 0.34, 1.5, 0xe63b3b, 0, 0.42, 0, g);
  box(0.8, 0.34, 0.75, 0xbfe6ff, 0, 0.74, -0.08, g);
  box(0.86, 0.1, 0.82, 0xc22e2e, 0, 0.95, -0.08, g);
  for (const sx of [-0.5, 0.5]) for (const sz of [-0.52, 0.52]) {
    const wheel = cyl(0.24, 0.24, 0.16, 0x22242a, sx, 0.24, sz, g, 18);
    wheel.rotation.z = Math.PI / 2;
  }
  for (const sx of [-0.3, 0.3]) {
    const light = sph(0.09, 0xfff3b0, sx, 0.48, 0.76, g);
    light.material = new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xffdf70, emissiveIntensity: 0.9 });
  }
  g.position.set(STATIONS.car.x, 0, STATIONS.car.z);
  scene.add(g);
  return g;
}

function buildFurniture() {
  for (const f of FURNITURE) {
    const g = new THREE.Group();
    g.position.set(f.x, 0, f.z);
    if (f.rot) g.rotation.y = f.rot; // colisión AABB aproximada (piezas casi cuadradas)
    scene.add(g);
    if (f.kind === 'fridge') {
      box(f.w, f.h, f.d, 0xe8eef2, 0, f.h / 2, 0, g);
      box(f.w * 0.92, 0.04, 0.04, 0x9aa5ad, 0, 1.35, f.d / 2 + 0.02, g);
      const note = box(0.34, 0.42, 0.02, 0xfff6d8, -0.18, 1.55, f.d / 2 + 0.03, g); // pizzería
      note.rotation.z = -0.06;
      [0xe63b3b, 0x2e9e4f, 0x3b7de6, 0xffd93b].forEach((c, i) =>
        sph(0.045, c, 0.22 - (i % 2) * 0.2, 1.75 - Math.floor(i / 2) * 0.28, f.d / 2 + 0.04, g));
    } else if (f.kind === 'counter') {
      box(f.w, f.h, f.d, 0x9a6a42, 0, f.h / 2, 0, g);
      box(f.w + 0.08, 0.07, f.d + 0.08, 0xf2e6d8, 0, f.h + 0.03, 0, g);
      for (const sx of [-1.1, -0.35, 0.4, 1.15]) cyl(0.17, 0.17, 0.03, 0x333333, sx, f.h + 0.08, 0, g, 16);
      sph(0.16, 0xe6a23b, -1.45, f.h + 0.2, 0.1, g); // pollo
      box(0.3, 0.16, 0.3, 0xf5d76e, 1.45, f.h + 0.14, 0, g); // queso
    } else if (f.kind === 'table') {
      box(f.w, 0.08, f.d, 0xb07a3e, 0, f.h, 0, g);
      for (const sx of [-0.8, 0.8]) for (const sz of [-0.42, 0.42])
        box(0.09, f.h, 0.09, 0x8a5a2a, sx, f.h / 2, sz, g);
      cyl(0.3, 0.34, 0.05, 0xffffff, -0.4, f.h + 0.07, 0, g, 18);
      sph(0.17, 0xe63b3b, 0.45, f.h + 0.16, 0.1, g);
    } else if (f.kind === 'tub') {
      const tub = cyl(0.62, 0.5, f.h, 0xffffff, 0, f.h / 2, 0, g, 22);
      tub.scale.set(1.95, 1, 0.95);
      const water = cyl(0.55, 0.55, 0.06, 0x7fd4f2, 0, f.h - 0.04, 0, g, 22);
      water.scale.set(1.9, 1, 0.9);
      for (let i = 0; i < 9; i++) sph(0.07 + (i % 3) * 0.03, 0xffffff, -0.8 + i * 0.2, f.h + 0.05, (i % 2 ? 0.22 : -0.2), g);
      cyl(0.035, 0.035, 0.5, 0xc8d2da, -1.05, f.h + 0.22, 0, g, 10);
    } else if (f.kind === 'shower') {
      const glass = box(f.w, f.h, f.d, 0xbfe6ff, 0, f.h / 2, 0, g);
      glass.material = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.32, roughness: 0.15 });
      cyl(0.16, 0.2, 0.08, 0xc8d2da, 0, 2.05, 0, g, 14);
      box(0.34, 0.12, 0.22, 0xf7a8c4, 0.1, 0.85, 0.42, g); // jabón
    } else if (f.kind === 'toilet') {
      box(0.58, 0.62, 0.24, 0xffffff, 0, 0.72, -0.3, g);
      const bowl = cyl(0.27, 0.2, 0.45, 0xffffff, 0, 0.3, 0.08, g, 18);
      bowl.scale.z = 1.25;
      const seat = cyl(0.3, 0.3, 0.06, 0xe8eef2, 0, 0.55, 0.08, g, 18);
      seat.scale.z = 1.25;
    } else if (f.kind === 'cabinet') {
      box(f.w, f.h, f.d, 0xffffff, 0, f.h / 2, 0, g);
      box(0.34, 0.11, 0.03, 0xe63b3b, 0, 0.78, f.d / 2 + 0.02, g);
      box(0.11, 0.34, 0.03, 0xe63b3b, 0, 0.78, f.d / 2 + 0.02, g);
      cyl(0.07, 0.07, 0.2, 0xe63b3b, -0.25, f.h + 0.1, 0, g, 12);
    } else if (f.kind === 'bed') {
      box(f.w, 0.34, f.d, 0x8a5a34, 0, 0.28, 0, g);
      box(f.w - 0.12, 0.24, f.d - 0.12, 0xffffff, 0, 0.52, 0, g);
      box(f.w * 0.62, 0.14, f.d - 0.16, 0x5a7de6, 0.55, 0.62, 0, g);
      box(0.72, 0.18, 1.05, 0xfff6e8, -1.1, 0.66, 0, g);
      box(0.16, 1.05, f.d, 0x7a4a26, -f.w / 2 + 0.08, 0.62, 0, g);
    } else if (f.kind === 'wardrobe') {
      box(f.w, f.h, f.d, 0x7a4a26, 0, f.h / 2, 0, g);
      box(0.04, f.h * 0.86, 0.05, 0x5a3418, -f.w / 2 - 0.02, f.h / 2, 0, g);
      sph(0.055, 0xffd93b, -f.w / 2 - 0.06, 1.1, -0.18, g);
      sph(0.055, 0xffd93b, -f.w / 2 - 0.06, 1.1, 0.18, g);
    } else if (f.kind === 'phone') {
      box(f.w, f.h, f.d, 0x9a6a42, 0, f.h / 2, 0, g);
      box(0.52, 0.16, 0.38, 0x333840, 0, f.h + 0.1, 0, g);
      for (let i = 0; i < 9; i++) {
        if (i === 8) continue; // el 9 arrancado por Bou
        box(0.09, 0.03, 0.07, 0xe8eef2, -0.15 + (i % 3) * 0.15, f.h + 0.19, -0.1 + Math.floor(i / 3) * 0.1, g);
      }
    } else if (f.kind === 'sofa') {
      box(f.w, 0.55, f.d, 0x7a4a9e, 0, 0.42, 0, g);
      box(f.w, 0.75, 0.28, 0x6a3e8e, 0, 0.85, f.d / 2 - 0.14, g);
      for (const sx of [-1, 1]) box(0.34, 0.72, f.d, 0x6a3e8e, sx * (f.w / 2 - 0.17), 0.62, 0, g);
      for (const sx of [-0.72, 0.72]) box(1.25, 0.2, 0.82, 0x8a5ab0, sx, 0.72, -0.08, g);
    } else if (f.kind === 'tv') {
      box(f.w, 0.55, f.d, 0x6a4a2e, 0, 0.28, 0, g);
      const screenMesh = box(1.9, 1.05, 0.09, 0x14181f, 0, 1.15, -0.1, g);
      screenMesh.material = new THREE.MeshStandardMaterial({ color: 0x1c2a3a, emissive: 0x2a4a6a, emissiveIntensity: 0.5, roughness: 0.25 });
    } else if (f.kind === 'shelf') {
      box(f.w, f.h, f.d, 0x9a6a42, 0, f.h / 2, 0, g);
      const toyColors = [0xe63b3b, 0x3b7de6, 0xffd93b, 0x2e9e4f, 0xf26aa0];
      toyColors.forEach((c, i) => box(0.42, 0.42, 0.42, c, 0.12, 0.35 + (i % 3) * 0.52, -0.9 + Math.floor(i / 3) * 0.9 + (i % 2) * 0.3, g));
    } else if (f.kind === 'desk') {
      box(f.w, 0.08, f.d, 0x8a5a34, 0, f.h, 0, g);
      for (const sx of [-1, 1]) box(0.12, f.h, f.d - 0.1, 0x7a4a26, sx * (f.w / 2 - 0.12), f.h / 2, 0, g);
      box(0.55, 0.09, 0.4, 0x3b7de6, -0.72, f.h + 0.09, 0, g); // cuentos
      box(0.48, 0.08, 0.36, 0xe63b3b, -0.7, f.h + 0.17, 0.02, g);
      sph(0.24, 0x4fa8d8, 0.78, f.h + 0.36, -0.05, g); // globo terráqueo
      sph(0.1, 0x58a868, 0.68, f.h + 0.44, 0.12, g).scale.z = 0.5;
      cyl(0.05, 0.14, 0.16, 0x5a3418, 0.78, f.h + 0.1, -0.05, g, 10);
      cyl(0.03, 0.03, 0.42, 0x333840, 0.18, f.h + 0.24, -0.22, g, 8); // lámpara emisiva
      const shade = cyl(0.1, 0.17, 0.18, 0xffd93b, 0.18, f.h + 0.5, -0.22, g, 12);
      shade.material = new THREE.MeshStandardMaterial({ color: 0xffd93b, emissive: 0xffb84d, emissiveIntensity: 0.7 });
      box(0.52, 0.07, 0.48, 0x6a4a9e, 0, 0.46, 0.62, g); // silla recogida
      box(0.52, 0.55, 0.07, 0x6a4a9e, 0, 0.78, 0.84, g);
    } else if (f.kind === 'bookshelf') {
      box(0.08, f.h, f.d, 0x7a4a26, -f.w / 2 + 0.04, f.h / 2, 0, g); // fondo contra la pared
      for (const sz of [-1, 1]) box(f.w, f.h, 0.08, 0x8a5a34, 0, f.h / 2, sz * (f.d / 2 - 0.04), g);
      box(f.w, 0.08, f.d, 0x8a5a34, 0, f.h - 0.04, 0, g);
      for (let s = 0; s < 3; s++) box(f.w - 0.08, 0.06, f.d - 0.1, 0x9a6a42, 0.03, 0.28 + s * 0.58, 0, g);
      // Libros: una sola InstancedMesh con color por instancia.
      const bookColors = [0xe63b3b, 0x3b7de6, 0xffd93b, 0x2e9e4f, 0xf26aa0, 0x7a4a9e];
      const perShelf = 16, books = new THREE.InstancedMesh(
        geo('unitBox', () => new THREE.BoxGeometry(1, 1, 1)),
        new THREE.MeshStandardMaterial({ roughness: 0.85 }), perShelf * 3);
      const bm4 = new THREE.Matrix4(), bq = new THREE.Quaternion(), bc = new THREE.Color();
      let bi = 0;
      for (let s = 0; s < 3; s++) for (let i = 0; i < perShelf; i++) {
        const bh = 0.36 + ((i * 7 + s * 3) % 5) * 0.045;
        bm4.compose(new THREE.Vector3(0.08, 0.31 + s * 0.58 + bh / 2, -f.d / 2 + 0.28 + i * 0.2),
          bq, new THREE.Vector3(0.42, bh, 0.15));
        books.setMatrixAt(bi, bm4);
        books.setColorAt(bi, bc.setHex(bookColors[(i + s * 2) % bookColors.length]));
        bi++;
      }
      books.castShadow = true; books.receiveShadow = true;
      g.add(books);
    } else if (f.kind === 'armchair') {
      box(f.w, 0.5, f.d, 0x4a7a8e, 0, 0.38, 0, g);
      box(f.w, 0.85, 0.26, 0x3e6a7e, 0, 0.82, f.d / 2 - 0.13, g);
      for (const sx of [-1, 1]) box(0.24, 0.62, f.d, 0x3e6a7e, sx * (f.w / 2 - 0.12), 0.58, 0, g);
      box(0.55, 0.16, 0.5, 0xffd93b, 0.05, 0.68, 0.12, g); // cojín
    } else if (f.kind === 'plant') {
      cyl(0.26, 0.19, 0.45, 0xb05a3a, 0, 0.22, 0, g, 14);
      for (let i = 0; i < 5; i++) {
        const leaf = sph(0.3, 0x2e8a4a, Math.cos(i * 1.7) * 0.2, 0.78 + (i % 3) * 0.18, Math.sin(i * 1.7) * 0.2, g);
        leaf.scale.set(0.45, 1.3, 0.45); leaf.rotation.z = Math.cos(i * 1.7) * 0.55;
      }
    } else if (f.kind === 'floorlamp') {
      cyl(0.2, 0.24, 0.06, 0x333840, 0, 0.03, 0, g, 14);
      cyl(0.03, 0.03, 1.45, 0x333840, 0, 0.78, 0, g, 8);
      const shade = cyl(0.17, 0.26, 0.34, 0xfff0d0, 0, 1.58, 0, g, 14);
      shade.material = new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffd9a0, emissiveIntensity: 0.8 });
    } else if (f.kind === 'tree') {
      cyl(0.22, 0.34, 1.9, 0x7a4a26, 0, 0.95, 0, g, 12);
      const branch = cyl(0.07, 0.11, 1.1, 0x7a4a26, 0.42, 2.05, 0, g, 8);
      branch.rotation.z = -0.8;
      // Copa: esferas instanciadas (1 llamada) con escala variada.
      const canopy = new THREE.InstancedMesh(
        geo('s1', () => new THREE.SphereGeometry(1, 16, 12)), mat(0x2e8a4a, 0.8), 5);
      const cm4 = new THREE.Matrix4(), cq = new THREE.Quaternion();
      [[0, 2.85, 0, 1.25], [-0.85, 2.45, 0.3, 0.85], [0.85, 2.5, -0.25, 0.9],
       [0.25, 2.4, 0.75, 0.75], [-0.3, 3.35, -0.4, 0.8]].forEach((p, i) => {
        cm4.compose(new THREE.Vector3(p[0], p[1], p[2]), cq, new THREE.Vector3(p[3], p[3] * 0.85, p[3]));
        canopy.setMatrixAt(i, cm4);
      });
      canopy.castShadow = true; canopy.receiveShadow = true;
      g.add(canopy);
      box(0.34, 0.4, 0.34, 0xe6a23b, 0.48, 1.55, 0.28, g); // casita de pájaros
      const roofB = box(0.44, 0.07, 0.44, 0xc22e2e, 0.48, 1.8, 0.28, g);
      roofB.rotation.z = 0.0;
      cyl(0.07, 0.07, 0.04, 0x3a2418, 0.48, 1.58, 0.47, g, 10).rotation.x = Math.PI / 2;
    } else if (f.kind === 'casita') {
      box(f.w, 0.72, f.d, 0xd9a05a, 0, 0.36, 0, g);
      for (const sx of [-1, 1]) {
        const roof = box(0.78, 0.08, f.d + 0.24, 0xc22e2e, sx * 0.3, 0.92, 0, g);
        roof.rotation.z = -sx * 0.62;
      }
      const hole = cyl(0.27, 0.27, 0.06, 0x3a2418, 0, 0.38, f.d / 2 + 0.01, g, 16);
      hole.rotation.x = Math.PI / 2;
      sph(0.11, 0xffffff, 0.38, 0.11, f.d / 2 + 0.28, g); // huesito de Bou
    } else if (f.kind === 'picnic') {
      box(f.w, 0.09, 0.95, 0xb07a3e, 0, f.h, 0, g);
      for (const sz of [-1, 1]) {
        box(f.w - 0.15, 0.07, 0.3, 0x9a6a42, 0, 0.45, sz * 0.72, g); // bancas
        for (const sx of [-1, 1]) {
          const leg = box(0.09, 0.85, 0.09, 0x8a5a2a, sx * 0.72, 0.4, sz * 0.42, g);
          leg.rotation.x = sz * 0.42;
        }
      }
      cyl(0.035, 0.035, 1.7, 0xe8eef2, 0, 1.35, 0, g, 8); // sombrilla
      const umbrella = cyl(0.06, 1.25, 0.42, 0xf26aa0, 0, 2.15, 0, g, 10);
      umbrella.castShadow = true;
      sph(0.15, 0xe63b3b, -0.5, f.h + 0.16, 0.1, g); // sandía de picnic
    } else if (f.kind === 'swing') {
      // Marco en A + barra; cada columpio cuelga de un pivote que
      // se balancea en syncScene (sin colisión propia: manda el AABB).
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const post = cyl(0.05, 0.05, 2.35, 0x3b7de6, sx * 1.28, 1.05, sz * 0.34, g, 10);
        post.rotation.x = sz * 0.3;
      }
      const bar = cyl(0.05, 0.05, 2.85, 0x2e5aa8, 0, 2.18, 0, g, 10);
      bar.rotation.z = Math.PI / 2;
      swingPivots = [];
      for (const sx of [-0.62, 0.62]) {
        const pivot = new THREE.Group();
        pivot.position.set(sx, 2.18, 0);
        g.add(pivot);
        for (const cx of [-0.24, 0.24]) cyl(0.016, 0.016, 1.55, 0x9aa5ad, cx, -0.78, 0, pivot, 6);
        box(0.62, 0.07, 0.34, sx < 0 ? 0xe63b3b : 0xffd93b, 0, -1.58, 0, pivot);
        swingPivots.push(pivot);
      }
    } else if (f.kind === 'rug') {
      const rug = cyl(1, 1, 0.03, f.id === 'rugEstudio' ? 0x5a7de6 : 0x9e4a6e, 0, 0.02, 0, g, 26);
      rug.scale.set(f.w / 2, 1, f.d / 2); rug.castShadow = false;
    }
  }
  /* Puerta de salida este con letrero y luz bajo la puerta. */
  const door = box(0.14, 2.25, 1.25, 0x5a8a4a, 8.95, 1.12, STATIONS.door.z);
  box(0.06, 0.34, 0.8, 0x2e9e4f, 8.86, 2.45, STATIONS.door.z);
  sph(0.06, 0xffd93b, 8.84, 1.05, STATIONS.door.z - 0.42);
  const under = box(0.05, 0.05, 1.15, 0xffe9a0, 8.88, 0.04, STATIONS.door.z);
  under.material = new THREE.MeshBasicMaterial({ color: 0xffe9a0 });
  /* Cubos de juguete en sala de juegos. */
  [[-6.6, 4.6, 0xe63b3b], [-5.9, 4.7, 0x3b7de6], [-6.25, 4.05, 0xffd93b], [-2.2, 5.8, 0xf26aa0]]
    .forEach(([x, z, c]) => { const cube = box(0.55, 0.55, 0.55, c, x, 0.28, z); cube.rotation.y = x; });
  const plant = new THREE.Group(); plant.position.set(0.7, 0, 0.4); scene.add(plant);
  cyl(0.24, 0.18, 0.42, 0xb05a3a, 0, 0.21, 0, plant, 14);
  for (let i = 0; i < 7; i++) {
    const leaf = sph(0.3, 0x2e8a4a, Math.cos(i) * 0.22, 0.75 + (i % 3) * 0.16, Math.sin(i) * 0.22, plant);
    leaf.scale.set(0.45, 1.25, 0.45); leaf.rotation.z = Math.cos(i) * 0.55;
  }
}
/* Decoración de la ampliación, ligera para móvil: casi todo va
   en InstancedMesh (cerca, camino, flores, hierba, setos,
   nubes, árboles lejanos, guirnalda) con materiales cacheados
   y sin luces dinámicas extra. Sin colisión propia: manda el
   perímetro (BOUNDS/void) y los AABB de FURNITURE. */
function buildExpansionDecor() {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(),
    e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(),
    col = new THREE.Color();
  const instanced = (geoKey, makeGeo, material, list, colors, parent) => {
    const mesh = new THREE.InstancedMesh(geo(geoKey, makeGeo), material, list.length);
    list.forEach((t, i) => {
      e.set(0, t[6] || 0, 0); q.setFromEuler(e);
      m4.compose(v.set(t[0], t[1], t[2]), q, sc.set(t[3], t[4], t[5]));
      mesh.setMatrixAt(i, m4);
      if (colors) mesh.setColorAt(i, col.setHex(colors[i % colors.length]));
    });
    mesh.castShadow = true; mesh.receiveShadow = true;
    (parent || scene).add(mesh);
    return mesh;
  };
  const rnd = i => { const n = Math.sin(i * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
  const unitBox = () => new THREE.BoxGeometry(1, 1, 1);
  const unitSph = () => new THREE.SphereGeometry(1, 14, 10);
  /* Cerca de madera del patio (sur, este y oeste; el norte es la casa). */
  const pickets = [];
  for (let x = -8.82; x <= 1.86; x += 0.37) pickets.push([x, 0.57, 12.95, 0.17, 1.15, 0.05]);
  for (let z = 7.35; z <= 12.9; z += 0.37) {
    pickets.push([1.95, 0.57, z, 0.17, 1.15, 0.05, Math.PI / 2]);
    pickets.push([-8.95, 0.57, z, 0.17, 1.15, 0.05, Math.PI / 2]);
  }
  instanced('unitBox', unitBox, mat(0xc9a06a), pickets);
  for (const y of [0.32, 0.88]) {
    box(11, 0.09, 0.05, 0xa87f4e, -3.5, y, 12.9);
    box(0.05, 0.09, 6, 0xa87f4e, 1.9, y, 10);
    box(0.05, 0.09, 6, 0xa87f4e, -8.9, y, 10);
  }
  for (const [px, pz] of [[-8.95, 12.95], [1.95, 12.95], [1.95, 7.2], [-8.95, 7.2]]) {
    box(0.2, 1.35, 0.2, 0x8a5a34, px, 0.67, pz);
    sph(0.13, 0x8a5a34, px, 1.42, pz);
  }
  /* Camino de piedras: puerta -> mesa de picnic -> columpio. */
  instanced('unitCyl', () => new THREE.CylinderGeometry(1, 1, 1, 12), mat(0xb8a88e, 0.95),
    [[-4.5, 7.75], [-4.62, 8.65], [-4.42, 9.55], [-3.55, 10.05], [-2.55, 10.35], [-1.5, 10.55], [-0.55, 10.62]]
      .map(p => [p[0], 0.03, p[1], 0.44, 0.06, 0.36]));
  /* Flores junto a la cerca y matas de hierba por el césped. */
  const foliage = [], flowers = [];
  for (let i = 0; i < 34; i++) {
    const alongSouth = i < 22;
    const fx = alongSouth ? -8.5 + i * 0.47 : 1.58;
    const fz = alongSouth ? 12.55 : 7.7 + (i - 22) * 0.42;
    foliage.push([fx, 0.17, fz, 0.24, 0.19, 0.24]);
    flowers.push([fx + (rnd(i) - 0.5) * 0.2, 0.36, fz + (rnd(i + 50) - 0.5) * 0.2, 0.09, 0.09, 0.09]);
  }
  instanced('s1low', unitSph, mat(0x2e7a3e, 0.85), foliage);
  instanced('s1low', unitSph, new THREE.MeshStandardMaterial({ roughness: 0.7 }), flowers,
    [0xf26aa0, 0xffd93b, 0xe63b3b, 0xffffff, 0x9a7de6]);
  const tufts = [];
  for (let i = 0; i < 90 && tufts.length < 64; i++) {
    const tx = -8.7 + rnd(i + 100) * 10.4, tz = 7.35 + rnd(i + 200) * 5.3;
    if (Math.abs(tx + 4.5) < 0.75 && tz < 10.2) continue; // no sobre el camino
    if (FURNITURE.some(f => f.z > 7 && Math.abs(tx - f.x) < f.w / 2 + 0.25 && Math.abs(tz - f.z) < f.d / 2 + 0.25)) continue;
    tufts.push([tx, 0.13, tz, 0.11, 0.27, 0.11, rnd(i) * 3]);
  }
  instanced('unitCone', () => new THREE.ConeGeometry(1, 1, 7), mat(0x3f9e4d, 0.9), tufts);
  /* Setos redondos en las esquinas del patio. */
  instanced('s1low', unitSph, mat(0x2e7a3e, 0.85),
    [[-8.5, 0.42, 12.45, 0.52, 0.45, 0.52], [-6.1, 0.38, 12.55, 0.46, 0.4, 0.46],
     [1.55, 0.42, 8.35, 0.5, 0.45, 0.5], [1.55, 0.38, 9.85, 0.44, 0.4, 0.44]]);
  /* Guirnalda de foquitos casa -> árbol (emisiva falsa, sin luz). */
  const bulbs = [];
  for (let i = 0; i <= 11; i++) {
    const t = i / 11;
    bulbs.push([-3.55 + (-7.3 + 3.55) * t, 2.62 - Math.sin(t * Math.PI) * 0.42, 7.3 + (11.2 - 7.3) * t,
      0.055, 0.07, 0.055]);
  }
  const bulbMesh = instanced('s1low', unitSph,
    new THREE.MeshBasicMaterial({ color: 0xffd98a }), bulbs);
  bulbMesh.castShadow = false;
  /* Árboles lejanos tras la cerca y al norte del estudio. */
  const farTrunks = [], farCanopy = [];
  [[-11, 15.5], [-5, 16.5], [1.5, 15.8], [5.5, 14.5], [-12.5, 9], [4, -16], [9.5, -15.5], [-2, -15.8]]
    .forEach((p, i) => {
      const h = 2.6 + rnd(i + 7) * 1.4;
      farTrunks.push([p[0], h / 2, p[1], 0.22, h, 0.22]);
      farCanopy.push([p[0], h + 1.1, p[1], 1.5 + rnd(i) * 0.7, 1.3, 1.5]);
    });
  instanced('unitCyl', () => new THREE.CylinderGeometry(1, 1, 1, 8), mat(0x5a3d22), farTrunks);
  instanced('s1low', unitSph, mat(0x27543a, 0.9), farCanopy);
  /* Nubes planas sobre el patio (se mueven en syncScene). */
  cloudGroup = new THREE.Group();
  const cloudParts = [];
  [[-6, 8.2, 11], [0.5, 9, 14], [-11, 8.6, 4], [6, 8.8, -12]].forEach(c => {
    cloudParts.push([c[0], c[1], c[2], 1.7, 0.42, 1.0]);
    cloudParts.push([c[0] + 1.15, c[1] - 0.08, c[2] + 0.2, 1.15, 0.36, 0.85]);
    cloudParts.push([c[0] - 1.1, c[1] - 0.1, c[2] - 0.15, 1.05, 0.34, 0.8]);
  });
  const clouds = instanced('s1low', unitSph,
    new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 1, transparent: true, opacity: 0.88 }),
    cloudParts, null, cloudGroup);
  clouds.castShadow = false; clouds.receiveShadow = false;
  scene.add(cloudGroup);
  /* Cuadro en el estudio: la familia Pou pintada a mano. */
  box(1.5, 1.05, 0.07, 0x8a5a34, 7.55, 1.95, -12.94);
  box(1.32, 0.88, 0.05, 0xbfe6ff, 7.55, 1.95, -12.9);
  sph(0.2, 0xd98e52, 7.3, 1.88, -12.86).scale.z = 0.35;  // Bou pintado
  sph(0.17, 0xf0a4c0, 7.78, 1.86, -12.86).scale.z = 0.35; // Poulina pintada
  sph(0.13, 0xffd93b, 7.55, 2.24, -12.86).scale.z = 0.35; // sol
}
/* Animación viva compartida: respiración, parpadeo, mirada,
   brazos/pies en contramarcha, araña y reacciones. */
function animatePou(mesh, x, z, opts) {
  if (!mesh) return;
  const hop = opts.hop && !REDUCED_MOTION ? Math.abs(Math.sin(elapsed * 7 + (opts.phase || 0))) * 0.14 : 0;
  mesh.position.set(x, hop, z);
  mesh.scale.setScalar((opts.scale || mesh.userData.baseScale || 1) * 0.5);
  // Opts reales de Personajes3D.animar: lookX/lookY (mirada),
  // mouthOpen/armsUp/squash (reacciones). No existen opts
  // «reaccion»/«look» en la fábrica; se usan los de verdad:
  // masticar abre la boca y alza los brazos, frotar en la tina
  // aplasta a Bou, y la mirada es fija si asusta o vaga si no
  // (el mesh ya rota hacia el jugador: lookX es local).
  const chewing = chew.t > 0 && opts.petId && chew.pet === opts.petId;
  const scrubbed = !!scrub && opts.petId === 'bou';
  window.Personajes3D.animar(mesh, elapsed, {
    walk: opts.hop ? 1 : 0,
    phase: opts.phase || 0,
    reducedMotion: REDUCED_MOTION,
    scary: !!opts.scary,
    spider: !!opts.spider,
    armsUp: !!opts.armsUp || chewing,
    mouthOpen: !!opts.scary || chewing,
    squash: scrubbed && !REDUCED_MOTION ? Math.sin(elapsed * 11) * 0.05 : 0,
    lookX: opts.scary || REDUCED_MOTION ? 0 : Math.sin(elapsed * 0.7 + (opts.phase || 0)) * 0.025,
    lookY: S.day === 2 && !towerMode ? -0.01 : 0.035,
  });
  mesh.rotation.y = Math.atan2(S.player.x - x, S.player.z - z);
}
function syncScene() {
  if (!threeOK) return;
  const day = S.day;
  const warm = day === 0, tense = day === 1;
  hemi.intensity = (warm ? 0.62 : tense ? 0.42 * flicker : 0.13);
  sun.intensity = warm ? 0.72 : tense ? 0.38 * flicker : 0.05;
  sun.color.setHex(day === 2 ? 0x8fb4ff : 0xffe8bb);
  scene.background.setHex(day === 2 ? 0x070a18 : tense ? 0x4a4460 : 0x8fc3e8);
  scene.fog.color.copy(scene.background);
  roomLights.forEach((l, i) => {
    l.intensity = day === 2 ? 0.06 : (tense ? 0.32 * (i % 2 ? flicker : 1) : 0.42);
    l.color.setHex(day === 2 ? 0x7a8fd0 : 0xffd9a0);
  });
  flashlight.intensity = day === 2 ? 2.4 * flicker : 0;
  webGroup.visible = day === 2 || S.flags.poulinaSpider;
  stainGroup.visible = day >= 1;
  boxMesh.visible = !towerMode && day === 1 && S.step === 0;
  batteryMesh.visible = !towerMode && day === 2 && S.step === 0;
  wheelsMesh.visible = !towerMode && day === 2 && S.step <= 1;
  noteMesh.visible = !towerMode && day === 1 && S.step >= 9;
  ballMesh.visible = true;
  collectMeshes.forEach((m, i) => {
    m.visible = !towerMode && !S.collected.includes(i);
    m.rotation.y = elapsed * 1.4 + i;
    m.position.y = REDUCED_MOTION ? 0 : Math.sin(elapsed * 2.4 + i) * 0.05;
  });
  const tp = targetPos();
  marker.visible = !towerMode && screen === 'playing' && !!tp;
  if (tp) {
    marker.position.set(tp.x, 0, tp.z);
    const s = 1 + Math.sin(elapsed * 4) * 0.12;
    marker.scale.set(s, 1, s);
  }
  if (towerLamps) towerLamps.visible = towerMode;
  towerMeshes.forEach((m, i) => {
    const e = towerMode ? towerEnemies[i] : null;
    m.visible = !!(e && e.alive);
    if (e && e.alive) animatePou(m, e.x, e.z, { hop: true, phase: e.phase, scary: true, armsUp: true, scale: 0.72 });
  });
  bouMesh.visible = !towerMode;
  if (bossMesh) {
    bossMesh.visible = towerMode && towerWave === 6 && towerBossHp > 0;
    if (bossMesh.visible) animatePou(bossMesh, S.giant.x, S.giant.z, {
      hop: false, phase: 0.6, scary: true, scale: 2.1,
    });
  }
  const jealousScary = day === 1 && S.jealous >= 55;
  animatePou(bouMesh, day === 2 ? S.giant.x : S.bou.x, day === 2 ? S.giant.z : S.bou.z, {
    hop: day < 2, phase: 0, scary: day === 2 || jealousScary, petId: 'bou',
    spider: day === 2 && !S.flags.poulinaSpider,
    scale: day === 2 ? 2.35 : 1 + S.jealous / 420,
  });
  poulinaMesh.visible = !towerMode && (S.flags.poulinaHere || day >= 1);
  animatePou(poulinaMesh, S.poulina.x, S.poulina.z, {
    hop: day < 2, phase: 1.7, scary: S.flags.poulinaSpider, petId: 'poulina',
    spider: S.flags.poulinaSpider, scale: S.flags.poulinaSpider ? 2.1 : 0.82,
  });
  /* Patio vivo: columpios balanceándose y nubes a la deriva. */
  swingPivots.forEach((pivot, i) => {
    pivot.rotation.x = REDUCED_MOTION ? 0 : Math.sin(elapsed * 1.55 + i * 2.1) * 0.17;
  });
  if (cloudGroup) cloudGroup.position.x = REDUCED_MOTION ? 0 : Math.sin(elapsed * 0.045) * 2.2;
  if (foodMesh) {
    foodMesh.visible = !!foodThrow;
    if (foodThrow) {
      const k = clamp(foodThrow.t / foodThrow.dur, 0, 1);
      foodMesh.position.set(
        foodThrow.from.x + (foodThrow.to.x - foodThrow.from.x) * k,
        foodThrow.from.y + (foodThrow.to.y - foodThrow.from.y) * k + Math.sin(k * Math.PI) * 0.55,
        foodThrow.from.z + (foodThrow.to.z - foodThrow.from.z) * k);
      foodMesh.rotation.y = elapsed * 9;
    }
  }
  bubbleMeshes.forEach((b, i) => {
    b.visible = !!scrub;
    if (scrub) {
      const a = elapsed * 2.2 + i * 1.7;
      b.position.set(STATIONS.tub.x + Math.cos(a) * 0.55, 0.75 + ((elapsed * 0.5 + i * 0.13) % 0.8), STATIONS.tub.z + Math.sin(a) * 0.3);
    }
  });
  poopMesh.visible = S.ending === 'popos';
  if (poopMesh.visible) poopMesh.position.set(S.giant.x + 1.6, 0, S.giant.z);
  carMesh.visible = !towerMode && day === 2;
  if (S.flags.hasCar && day === 2) {
    carMesh.position.set(S.player.x, 0, S.player.z);
    carMesh.rotation.y = S.player.yaw + Math.PI;
  } else {
    carMesh.position.set(STATIONS.car.x, 0, STATIONS.car.z);
    carMesh.rotation.y = 0.6;
  }
  /* Cámara primera persona con balanceo y altura según estado. */
  const eye = crouching ? 0.95 : (towerMode ? 1.55 : (day === 2 ? (S.flags.hasCar ? 1.28 : 0.72) : 1.55));
  const bob = REDUCED_MOTION ? 0 : Math.sin(bobT * 2) * 0.035;
  const camPos = resolveCamera(S.player.x, S.player.z); // sin atravesar paredes
  camera.position.set(camPos.x, eye + bob, camPos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = S.player.yaw;
  camera.rotation.x = S.player.pitch;
  camera.rotation.z = REDUCED_MOTION ? 0 : Math.sin(bobT) * 0.008;
  tmpFwd.set(0, 0, -1).applyEuler(camera.rotation);
  flashlight.position.copy(camera.position);
  flashlight.target.position.copy(camera.position).add(tmpFwd.multiplyScalar(8));
}

/* ---------- Arranque, entrada y bucle ---------- */
let raf = null, last = 0, stepAcc = 0, inputBound = false;
function initThree() {
  if (threeOK) return true;
  if (typeof THREE === 'undefined') return false;
  try {
    const wrap = $('veng3d-wrap');
    if (!wrap) return false;
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    if (!renderer || !renderer.getContext()) return false;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.domElement.id = 'veng3d-canvas';
    renderer.domElement.setAttribute('aria-label', 'La venganza de Pou en primera persona 3D');
    wrap.appendChild(renderer.domElement);
    buildHouse();
    threeOK = true;
    resize();
    // Precompila shaders al entrar (r128: renderer.compile) para
    // evitar el tirón del primer frame con cada material nuevo.
    if (renderer.compile && scene && camera) { renderer.compile(scene, camera); compiledScenes++; }
    return true;
  } catch (e) {
    threeOK = false;
    return false;
  }
}
function resize() {
  if (!threeOK || !renderer) return;
  const wrap = $('veng3d-wrap');
  const w = (wrap && wrap.clientWidth) || window.innerWidth || 960;
  const h = (wrap && wrap.clientHeight) || window.innerHeight || 540;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
function runLoop() {
  if (raf) cancelAnimationFrame(raf);
  stepAcc = 0; last = performance.now();
  const tick = t => {
    if (!active) return;
    const frameDt = (t - last) / 1000;
    last = t;
    stepAcc += Math.min(Math.max(frameDt, 0), MAX_STEPS * FIXED_DT);
    let steps = 0;
    while (stepAcc >= FIXED_DT && steps < MAX_STEPS) {
      update(FIXED_DT);
      stepAcc -= FIXED_DT; steps++;
    }
    if (screen === 'menu') elapsed += Math.min(frameDt, 0.05);
    syncScene();
    refreshHud(false);
    if (renderer && scene && camera) renderer.render(scene, camera);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
function resetRuntime() {
  runHeld = false; crouching = false; stamina = 100; exhausted = false;
  timeTrial = false; escapeTime = 0; lastEscapeTime = null;
  foodThrow = null; scrub = null; chew = { pet: null, t: 0 };
}
function startDay(day, trial) {
  towerMode = false;
  day = clamp(day, 0, 2);
  if (day > S.unlockedDay) { toast('🔒 Ese día aún está bloqueado'); return false; }
  const keep = { collected: S.collected, unlockedDay: S.unlockedDay, bestEscapeTime: S.bestEscapeTime };
  S = newState();
  S.collected = keep.collected; S.unlockedDay = keep.unlockedDay; S.bestEscapeTime = keep.bestEscapeTime;
  S.day = day; S.step = 0;
  S.flags.poulinaHere = day >= 2;
  S.flags.phoneBroken = day >= 2;
  if (day === 1) S.jealous = 25;
  placeActors(S);
  giantDistract = { t: 0, x: 0, z: 0, sleep: false };
  dialogue = []; dialogueT = 0;
  resetRuntime();
  timeTrial = !!trial && day === 2;
  screen = 'playing';
  say('Bou', day === 0 ? '¡Hola! Soy Bou. ¿Me cuidas? Tengo hambre…'
    : day === 1 ? '¿Escuchaste eso? Algo llegó a la casa…' : 'Ahora tú eres MI mascota…');
  save(); showPanels();
  toast(timeTrial ? '⏱ Contrarreloj: escapa lo más rápido que puedas' : DAYS[day].title, day);
  sfx('start');
  return true;
}
function newGame() {
  towerMode = false;
  const keep = { unlockedDay: S.unlockedDay, bestEscapeTime: S.bestEscapeTime };
  S = newState();
  S.unlockedDay = keep.unlockedDay; S.bestEscapeTime = keep.bestEscapeTime;
  resetRuntime();
  giantDistract = { t: 0, x: 0, z: 0, sleep: false };
  dialogue = []; dialogueT = 0;
  say('Bou', '¡Hola! Soy Bou. ¿Me cuidas? Tengo hambre…');
  screen = 'playing';
  save(); showPanels(); toast(DAYS[0].title, 0); sfx('start');
}
function continueGame() {
  towerMode = false;
  const p = loadSave();
  if (!p) { newGame(); return; }
  S = p; dialogue = []; dialogueT = 0;
  resetRuntime();
  screen = 'playing';
  showPanels(); toast(DAYS[S.day].title, S.day);
}
function restartDay() {
  const keepCollected = S.collected;
  const day = S.day;
  const flags = S.flags;
  S.step = 0; S.carry = null; S.collected = keepCollected;
  if (day === 2) { S.flags.hasCar = false; S.flags.poulinaSpider = false; S.flags.medicina = false; }
  if (day === 0) S.flags = { poulinaHere: false, phoneBroken: false, hasCar: false, paleta: false, pizza: false, llave: flags.llave, cana: flags.cana, poulinaSpider: false, medicina: false };
  placeActors(S);
  screen = 'playing';
  save(); showPanels(); toast('Día reiniciado: ' + DAYS[day].title, day);
}
function retryEscape() {
  if (towerMode) { startTower(); return; }
  giantDistract = { t: 0, x: 0, z: 0, sleep: false };
  resetRuntime();
  S.day = 2; S.step = 0; S.carry = null; S.ending = null;
  S.flags.hasCar = false; S.flags.poulinaSpider = false; S.flags.medicina = false;
  placeActors(S);
  screen = 'playing';
  save(); showPanels(); toast('Otra vez: busca la batería y las ruedas');
}
function disposeScene() {
  // Liberación de memoria al volver al menú: geometrías, materiales y renderer.
  if (scene) {
    scene.traverse(o => {
      if (o.geometry && o.geometry.dispose) o.geometry.dispose();
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      ms.forEach(m => { if (m.dispose) m.dispose(); });
    });
  }
  for (const k of Object.keys(matCache)) delete matCache[k];
  for (const k of Object.keys(geoCache)) delete geoCache[k];
  if (renderer) {
    if (renderer.dispose) renderer.dispose();
    if (renderer.domElement && renderer.domElement.remove) renderer.domElement.remove();
  }
  renderer = null; scene = null; camera = null; threeOK = false;
  bouMesh = poulinaMesh = bossMesh = poopMesh = carMesh = marker = null;
  flashlight = hemi = sun = null; roomLights = []; collectMeshes = [];
  webGroup = stainGroup = boxMesh = batteryMesh = wheelsMesh = noteMesh = ballMesh = null;
  foodMesh = null; bubbleMeshes = []; towerMeshes = []; towerLamps = null;
  swingPivots = []; cloudGroup = null;
}
function exitToSelector() {
  save(); // salir nunca pierde el progreso
  active = false;
  window.__VENG3D_ACTIVE = false;
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; }
  disposeScene();
  resetRuntime();
  const scr = $('venganza-screen');
  if (scr) scr.classList.add('hidden');
  if (onExit) onExit();
}
function play2D() {
  active = false;
  window.__VENG3D_ACTIVE = false;
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; }
  disposeScene();
  const wrap = $('veng3d-wrap'); if (wrap) wrap.classList.add('hidden');
  const hud = $('veng3d-hud'); if (hud) hud.classList.add('hidden');
  const c2d = $('venganza-canvas'); if (c2d) c2d.classList.remove('hidden');
  if (window.Venganza2D) window.Venganza2D.start(onExit);
}
function start(exitCb) {
  onExit = exitCb || null;
  if (!initThree()) {
    // Respaldo 2D claro en español si no hay WebGL.
    window.__VENG3D_ACTIVE = false;
    if (window.Venganza2D) {
      window.Venganza2D.start(exitCb);
      setTimeout(() => {
        const el = $('veng-toast');
        if (el) { el.textContent = 'Tu dispositivo no pudo iniciar el 3D: juegas la versión 2D'; el.classList.remove('hidden'); }
      }, 60);
    }
    return;
  }
  window.__VENG3D_ACTIVE = true;
  active = true;
  screen = 'menu';
  const scr = $('venganza-screen');
  if (scr) scr.classList.remove('hidden');
  const wrap = $('veng3d-wrap'); if (wrap) wrap.classList.remove('hidden');
  const c2d = $('venganza-canvas'); if (c2d) c2d.classList.add('hidden');
  S = loadSave() || newState();
  dialogue = [];
  resize();
  showPanels();
  ambient();
  runLoop();
}
function setupInput() {
  if (inputBound) return;
  inputBound = true;
  const joyEl = $('veng-joy'), knob = $('veng-joy-knob');
  if (joyEl) {
    const setKnob = (dx, dy) => {
      if (knob) knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
    };
    const moveJoy = e => {
      if (joy.id !== e.pointerId) return;
      const r = joyEl.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const max = r.width / 2, len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      joy.x = dx / max; joy.y = dy / max;
      setKnob(dx * 0.55, dy * 0.55);
    };
    joyEl.addEventListener('pointerdown', e => {
      if (!window.__VENG3D_ACTIVE) return;
      e.preventDefault(); joy.id = e.pointerId;
      try { joyEl.setPointerCapture(e.pointerId); } catch (err) {}
      moveJoy(e);
    });
    joyEl.addEventListener('pointermove', e => { if (window.__VENG3D_ACTIVE) moveJoy(e); });
    const endJoy = e => {
      if (joy.id !== e.pointerId) return;
      joy.id = null; joy.x = 0; joy.y = 0; setKnob(0, 0);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => joyEl.addEventListener(ev, endJoy));
  }
  /* Arrastrar en la mitad derecha / canvas para mirar. */
  let look = { id: null, x: 0, y: 0 };
  const wrap = $('veng3d-wrap');
  if (wrap) {
    wrap.addEventListener('pointerdown', e => {
      if (!window.__VENG3D_ACTIVE || screen !== 'playing') return;
      look = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { wrap.setPointerCapture(e.pointerId); } catch (err) {}
    });
    wrap.addEventListener('pointermove', e => {
      if (look.id !== e.pointerId || screen !== 'playing') return;
      const dx = e.clientX - look.x, dy = e.clientY - look.y;
      look.x = e.clientX; look.y = e.clientY;
      S.player.yaw -= dx * 0.0052;
      S.player.pitch = clamp(S.player.pitch - dy * 0.0042, -0.85, 0.85);
    });
    const endLook = e => { if (look.id === e.pointerId) look.id = null; };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => wrap.addEventListener(ev, endLook));
  }
  const btn = $('veng-interact');
  if (btn) btn.addEventListener('pointerdown', e => {
    if (!window.__VENG3D_ACTIVE) return;
    e.preventDefault(); audio(); interact();
  });
  const bind = (id, fn) => {
    const el = $(id);
    if (el) el.addEventListener('click', () => { if (window.__VENG3D_ACTIVE) fn(); });
  };
  bind('veng-new-btn', () => { audio(); newGame(); ambient(); });
  [1, 2, 3].forEach(n => bind('veng-day' + n + '-btn', () => { audio(); startDay(n - 1, false); ambient(); }));
  bind('veng-tower-btn', () => { audio(); startTower(); ambient(); });
  bind('veng-timetrial-btn', () => { audio(); startDay(2, true); ambient(); });
  const runBtn = $('veng-run-btn');
  if (runBtn) {
    const on = e => { if (!window.__VENG3D_ACTIVE) return; e.preventDefault(); runHeld = true; refreshHud(true); };
    const off = () => { runHeld = false; refreshHud(true); };
    runBtn.addEventListener('pointerdown', on);
    ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture'].forEach(ev => runBtn.addEventListener(ev, off));
  }
  const crouchBtn = $('veng-crouch-btn');
  if (crouchBtn) crouchBtn.addEventListener('pointerdown', e => {
    if (!window.__VENG3D_ACTIVE || screen !== 'playing') return;
    e.preventDefault(); crouching = !crouching; refreshHud(true);
  });
  bind('veng-continue-btn', () => { audio(); continueGame(); ambient(); });
  bind('veng-menu-exit-btn', exitToSelector);
  bind('veng-2d-btn', play2D);
  bind('veng-pause-btn', () => { if (screen === 'playing') { screen = 'paused'; save(); showPanels(); } });
  bind('veng-resume-btn', () => { screen = 'playing'; showPanels(); });
  bind('veng-restart-btn', restartDay);
  bind('veng-pause-exit-btn', exitToSelector);
  bind('veng-caught-retry-btn', retryEscape);
  bind('veng-caught-exit-btn', exitToSelector);
  bind('veng-win-again-btn', () => { newGame(); ambient(); });
  bind('veng-win-exit-btn', exitToSelector);
  bind('veng-note-close-btn', closeNote);
  bind('veng-sound-btn', () => {
    soundOn = !soundOn; showPanels(); ambient();
    if (soundOn) sfx('pop');
  });
  window.addEventListener('keydown', e => {
    if (!active || !window.__VENG3D_ACTIVE) return;
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    if (k === 'arrowright' || k === 'd') keys.right = true;
    if (k === 'arrowup' || k === 'w') keys.up = true;
    if (k === 'arrowdown' || k === 's') keys.down = true;
    if (k === 'shift') keys.run = true;
    if (k === 'q') S.player.yaw += 0.16;
    if (k === 'e' && e.shiftKey) S.player.yaw -= 0.16;
    if (e.repeat) return;
    if ((k === 'e' && !e.shiftKey) || k === ' ') interact();
    if (k === 'c') { crouching = !crouching; refreshHud(true); }
    if (k === 'escape' || k === 'p') {
      if (screen === 'playing') { screen = 'paused'; showPanels(); }
      else if (screen === 'paused') { screen = 'playing'; showPanels(); }
    }
  });
  window.addEventListener('keyup', e => {
    if (!window.__VENG3D_ACTIVE) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
    if (k === 'arrowup' || k === 'w') keys.up = false;
    if (k === 'arrowdown' || k === 's') keys.down = false;
    if (k === 'shift') keys.run = false;
  });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active) {
      save(); // cerrar/minimizar la app no pierde el progreso
      if (screen === 'playing') { screen = 'paused'; showPanels(); }
    }
  });
  window.addEventListener('pagehide', () => { if (active) save(); });
  window.addEventListener('beforeunload', () => { if (active) save(); });
}
setupInput();
/* Solo toma el control si Three.js cargó; si no, queda la versión 2D. */
if (typeof THREE !== 'undefined') {
  window.Venganza = { start, stop: exitToSelector, get active() { return active; } };
}
function diagnostics() {
  if (!renderer || !renderer.info) return null;
  const info = renderer.info;
  return {
    calls: info.render.calls, triangles: info.render.triangles,
    points: info.render.points, lines: info.render.lines,
    geometries: info.memory.geometries, textures: info.memory.textures,
    programs: info.programs ? info.programs.length : 0,
    pixelRatio: renderer.getPixelRatio ? renderer.getPixelRatio() : null,
    compiled: compiledScenes,
  };
}
window.VENGANZA3D_TEST = {
  diagnostics,
  start, newGame, continueGame, interact, interactStation, closeNote, startDay, disposeScene, fmtTime, startTower, shootTower, spawnTowerWave,
  retryEscape, restartDay, update, loadSave, migrateSave, hitsWall, moveActor, save, exitToSelector,
  nextWaypoint, nearestInteract, distractGiant, finishEnding, secretReady,
  get state() {
    return { active, screen, day: S.day, step: S.step, carry: S.carry,
      collected: [...S.collected], completed: S.completed, ending: S.ending,
      needs: JSON.parse(JSON.stringify(S.needs)), flags: { ...S.flags },
      player: { ...S.player }, bou: { ...S.bou }, poulina: { ...S.poulina },
      giant: { ...S.giant }, jealous: S.jealous,
      unlockedDay: S.unlockedDay, bestEscapeTime: S.bestEscapeTime,
      stamina, exhausted, crouching, running: !!(runHeld || keys.run),
      timeTrial, escapeTime, lastEscapeTime, flicker,
      foodThrow: !!foodThrow, scrubbing: !!scrub, chewing: chew.t > 0,
      threeOK,
      tower: { mode: towerMode, wave: towerWave, alive: towerAlive(), bossHp: towerBossHp, kills: towerKills, best: towerBest,
        enemies: towerEnemies.map(e => ({ x: e.x, z: e.z, alive: e.alive })) },
      stepLabel: currentStep() ? currentStep().label : null,
      dialogue: dialogue.map(d => ({ ...d })), toast: toastMsg, dayTitle: DAYS[S.day].title };
  },
  teleport(x, z, yaw) { S.player.x = x; S.player.z = z; if (yaw !== undefined) S.player.yaw = yaw; },
  teleportGiant(x, z) { S.giant.x = x; S.giant.z = z; },
  teleportPet(pet, x, z) { S[pet].x = x; S[pet].z = z; },
  setDayStep(day, step) { S.day = day; S.step = step; placeActors(S); screen = 'playing'; refreshHud(true); },
  setKeys(k) { keys = { ...k }; },
  setRun(v) { runHeld = !!v; },
  setCrouch(v) { crouching = !!v; },
  setStamina(v) { stamina = clamp(v, 0, 100); exhausted = stamina <= 0; },
  setUnlockedDay(v) { S.unlockedDay = clamp(v, 0, 2); },
  setJoy(x, y) { joy.x = x; joy.y = y; },
  collectAll() { S.collected = COLLECTIBLES.map(c => c.id); },
  TOWER_WAVES,
  say, clearDialogue() { dialogue = []; dialogueT = 0; },
  DAYS, STATIONS, COLLECTIBLES,
  ROOMS, DOORS, BOUNDS, roomAt, resolveCamera,
};
})();
