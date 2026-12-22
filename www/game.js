/* Pou de regreso a casa con Liam — reconstrucción HTML5 Canvas del
   Flash original "POU BACK HOME" v1.0 (5xPLAY.com).
   Todo el arte se dibuja por código (Canvas propio, inspirado en lo
   observado, sin copiar assets del SWF original).
   Controles: flechas del teclado + Z para flotar (X es alias, porque la
   página en español decía X; en el juego original la tecla es Z),
   y botones táctiles grandes en Android (multi-toque).
   Esquemas táctiles: 'arrows' (◀ ▶) o 'drag' (joystick por arrastre
   en la esquina inferior izquierda + SALTAR y FLOTAR a la derecha).
   Los botones se pueden mover de sitio y cambiar de tamaño por
   separado en Ajustes (se guarda en localStorage 'pou-btn-layout').
   El juego es siempre horizontal: al pulsar Jugar y al empezar cada
   nivel se intenta bloquear la orientación a paisaje (plugin de
   Capacitor ScreenOrientation si está, si no screen.orientation).
   El canvas ocupa toda la pantalla: el fondo (cielo, árboles, suelo)
   se dibuja a lo ancho de todo el canvas, sin franjas negras.
   Giroscopio (si el teléfono lo tiene): inclinar el teléfono mueve
   a Pou y, mientras flota, controla la subida/bajada; se puede
   cambiar entre giroscopio y botones en Ajustes, y al detectar
   giroscopio al empezar a jugar aparece un mensaje que lo explica.
   Mecánica fiel: caminar, saltar, flotar subiendo de forma continua
   (FLOTAR es un interruptor), la puerta nunca está bloqueada: al
   tocarla, el nivel se completa. Caer no pierde el nivel: Pou
   reaparece en el spawn con una pequeña penalización de score.
   Score: 3000 por nivel, baja ~25/s. Estrellas por score restante:
   >=2000: 3, >=1000: 2, si no 1.
   Modos (justo después del título, antes de la historia): 'normal'
   (el juego actual, con todos los límites del globo), 'kids' (mismo
   juego, control por apuntado en el canvas y sin límites del globo)
   y 'adult' (el más difícil: flotar gasta una barra de aire de ~4 s
   que se recarga en el suelo, hay ráfagas de viento que empujan solo
   al flotar, más pinchos, túneles desde el nivel 2, globo aún mayor
   60x76, aire más lento 130 px/s y el score baja a 40/s).
   Límites del globo (modos normal y adulto): al flotar Pou crece
   (hitbox 54x68 en normal, 60x76 en adulto) y no cabe por túneles
   bajos; los pinchos revientan el globo (nivel fallido); flotando
   no empuja cajas ni presiona el botón pesado que abre la compuerta
   de la puerta; y en el aire el movimiento tiene inercia y es más
   lento (150 px/s en normal, 130 px/s en adulto).
   Estilo Red Ball 4 (modos normal y adulto): rampas/colinas con
   pendiente, plataformas móviles horizontales, resortes, 3 estrellas
   coleccionables por nivel (+150 cada una, contador ★ n/3 en el HUD),
   puntos de control (banderas) que cambian el reaparecer, puentes de
   madera y plataformas como colinas verdes redondeadas. En Kids solo
   cambia la animación (squash & stretch, inclinación, parpadeo y
   celebración al llegar a casa); sus niveles no se tocan.
   Estilo del video original (modos normal y adulto): muros de borde
   marrones con textura de piedra que enmarcan el nivel, casita de
   perro de madera en vez de casa grande (su posición varía: derecha,
   izquierda o arriba al centro flotando), cajas de madera con tablón
   diagonal y esquinas metálicas, plataformas móviles como barras
   amarillas/azules, pinchos crema sobre franja verde, botón naranja,
   rocas grises empujables que pesan, enemigo naranja con pinchos que
   patrulla, ventiladores azules que soplan hacia arriba, rueda de
   madera giratoria y estrellas marrones con pinchos. Niveles 3-24
   rediseñados a mano siguiendo el video (fosos con pinchos, cajas
   apiladas o colgando, elevadores, casita en posiciones variadas).
   Música: loop alegre tipo chiptune con melodía, bajo y percusión,
   más efectos de sonido (salto, estrella, checkpoint, botón, globo).
   Logo: www/logo.webp (imagen de Liam + Pou) en título y modo. */
(() => {
'use strict';

/* ---------- Utilidades ---------- */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
// Zona muerta con reescalado (skill input-systems): dentro de la zona
// no hay movimiento y justo fuera empieza desde 0, sin salto brusco.
function applyDeadzone(v, dead) {
  const d = dead === undefined ? 0.12 : dead;
  const a = Math.abs(v);
  if (a <= d) return 0;
  return Math.sign(v) * Math.min(1, (a - d) / (1 - d));
}
// Accesibilidad: si el sistema pide movimiento reducido, sin sacudida
// de pantalla ni partículas decorativas.
const REDUCED_MOTION = typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function mulberry32(seed) {
  let t = seed >>> 0;
  return () => {
    t += 0x6D2B79F5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- Constantes ---------- */
const W = 960, H = 720;          // canvas interno 4:3
const GROUND_Y = 640;            // parte superior del suelo
const LEVEL_COUNT = 24;
const WALK_SPEED = 200;          // px/s caminando
const FLOAT_SPEED = 180;         // px/s lateral mientras flota (kids / apuntado)
const FLOAT_SPEED_AIR = 150;     // px/s lateral en el aire, modo normal (con inercia)
const FLOAT_SPEED_ADULT = 130;   // px/s lateral en el aire, modo adulto (con inercia)
const JUMP_VY = -560;
const GRAVITY = 1400;
const FLOAT_RISE = -75;          // subida continua al flotar (normal y kids)
const FLOAT_RISE_ADULT = -120;   // subida en adulto: más rápida para que 4 s de aire alcancen a subir a la casa
const SCORE_START = 3000;
const SCORE_DECAY = 25;          // puntos por segundo (normal y kids)
const SCORE_DECAY_ADULT = 40;    // puntos por segundo en modo adulto
const FALL_PENALTY = 100;
const NORMAL_W = 40, NORMAL_H = 52;   // hitbox de Pou normal
const BALLOON_W = 54, BALLOON_H = 68; // hitbox de Pou globo (modo normal)
const ADULT_BALLOON_W = 60, ADULT_BALLOON_H = 76; // hitbox de Pou globo (modo adulto)
const AIR_MAX = 4;               // segundos de flotación continua en modo adulto
const SPRING_VY = -950;          // impulso hacia arriba al tocar un resorte
const STAR_BONUS = 150;          // puntos por cada estrella coleccionable
const STAR_COUNT = 3;            // estrellas coleccionables por nivel (normal y adulto)
const WALL = 24;                 // grosor de los muros de borde del nivel (estilo original)
const FAN_LIFT = -320;           // impulso vertical del ventilador azul
const FAN_RANGE = 200;           // altura de la columna de aire del ventilador
const ENEMY_W = 44, ENEMY_H = 40; // tamaño del enemigo naranja con pinchos
// Sensación de plataforma (skills platformer + physics-tuning):
const COYOTE_TIME = 0.10;        // gracia para saltar tras salir de un borde
const JUMP_BUFFER_TIME = 0.12;   // pulsación anticipada que salta al aterrizar
const JUMP_CUT = 0.45;           // soltar pronto = salto corto (altura variable)
const FALL_GRAVITY_MULT = 1.35;  // caer un poco más rápido que subir
const APEX_HANG_MULT = 0.55;     // gravedad suave cerca de la cima si se mantiene
const GROUND_ACCEL = 2600;       // px/s² para llegar a la velocidad de caminar
const GROUND_FRICTION = 3200;    // px/s² para frenar al soltar la dirección
const FIXED_DT = 1 / 60;         // paso fijo de simulación (independiente de Hz)
const MAX_STEPS = 4;             // tope de pasos por frame (sin espiral de muerte)

/* ---------- Estado ---------- */
const canvas = $('game');
const ctx = canvas.getContext('2d', { alpha: false });
const cfg = window.POU_SUPABASE_CONFIG || {};
const sb = (window.supabase && window.supabase.createClient && cfg.url && cfg.anonKey)
  ? window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

let state = 'selector';          // selector | title | story | modeSelect | levelSelect | playing | levelComplete | paused | failed | venganza
let level = 0;                   // índice 0..23
let score = SCORE_START;
let totalScore = 0;
let best = 0;
try { const b0 = parseInt(localStorage.getItem('pou-best'), 10); if (Number.isFinite(b0) && b0 > 0) best = b0; } catch (e) {}
let unlocked = 1;                // niveles desbloqueados (1..24)
let timePlayed = 0;
let running = false, last = 0, frame = 0, elapsed = 0;
let floatMode = false;
let leftHeld = false, rightHeld = false;
let world = null, player = null, particles = [];
let musicOn = true;
let completedLevel = 0;          // índice del nivel recién completado
let levelStars = 0;
let starsCollected = 0;          // estrellas coleccionables recogidas en este nivel
// Animación estilo Red Ball 4 (solo modo Kids): squash al aterrizar,
// fase del paso al caminar y celebración al llegar a casa.
let squashT = 0;                 // 1 justo al aterrizar, decae a 0
let walkPhase = 0;               // avanza con cada paso al caminar
let celebrating = false;         // giro/salto de celebración al cruzar la puerta (Kids)
let deflateT = 0;                // disco plano breve al desinflarse (estilo video)
let levelStarsByLevel = new Array(LEVEL_COUNT).fill(0); // estrellitas guardadas por nivel
let celebrateT = 0;              // segundos de celebración transcurridos
// Reaparición tras reventar el globo: desde el último checkpoint.
let pendingSpawn = null;
// Sensación de salto y feedback (skills platformer + game-feel).
let coyoteT = 0;                 // tiempo de gracia restante tras el borde
let jumpBufferT = 0;             // pulsación de salto guardada antes de aterrizar
let jumpHeld = false;            // botón/tecla de salto mantenido
let jumpCutDone = true;          // el corte de altura ya se aplicó en este salto
let trauma = 0;                  // sacudida de pantalla 0..1 (decae sola)
let shakeOn = true;              // ajuste del jugador (se guarda)
try { shakeOn = localStorage.getItem('pou-shake') !== '0'; } catch (e) {}
let stepAcc = 0;                 // acumulador del paso fijo
let scoreEl = null, lastScoreShown = -1; // HUD sin tocar el DOM cada frame
function addTrauma(amount) {
  if (!shakeOn || REDUCED_MOTION) return;
  trauma = Math.min(1, trauma + amount);
}
function emitDust(x, y, n, spread) {
  if (REDUCED_MOTION) return;
  for (let i = 0; i < n; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 30, y: y - 2,
      vx: (Math.random() - 0.5) * (spread || 130), vy: -15 - Math.random() * 45,
      life: 0.35 + Math.random() * 0.3, max: 0.65, size: 2 + Math.random() * 3,
      dust: true,
    });
  }
  if (particles.length > 90) particles.splice(0, particles.length - 90);
}

/* ---------- Modo de juego: 'normal' | 'kids' | 'adult' ---------- */
let gameMode = 'normal';
try {
  const m = localStorage.getItem('pou-mode');
  if (m === 'kids' || m === 'normal' || m === 'adult') gameMode = m;
} catch (e) {}
// Energía de flotación (solo adulto): segundos de aire que quedan.
let airLeft = AIR_MAX;
// Viento (solo adulto): ráfagas horizontales que empujan solo al flotar.
let wind = { dir: 1, strength: 0.4, timer: 3 };
function updateAirHud() {
  const wrap = $('air-wrap');
  if (!wrap) return;
  wrap.classList.toggle('hidden', gameMode !== 'adult');
  if (gameMode !== 'adult') return;
  const fill = $('air-fill');
  fill.style.width = Math.round((airLeft / AIR_MAX) * 100) + '%';
  fill.classList.toggle('low', airLeft < 1);
  const arrow = $('wind-arrow');
  const n = wind.strength < 0.55 ? 1 : wind.strength < 0.8 ? 2 : 3;
  arrow.textContent = (wind.dir > 0 ? '→' : '←').repeat(n);
}
const MODE_LABELS = { normal: 'NORMAL', kids: 'KIDS', adult: 'ADULTO' };
function updateModeLine() {
  const el = $('mode-line');
  if (el) el.textContent = 'MODO: ' + (MODE_LABELS[gameMode] || 'NORMAL');
}
// Apuntado del modo Kids: punto del mundo al que Pou se dirige (null = sin tocar).
let kidsTarget = null;
let kidsPointerId = null;
function setGameMode(mode) {
  gameMode = (mode === 'kids') ? 'kids' : (mode === 'adult') ? 'adult' : 'normal';
  try { localStorage.setItem('pou-mode', gameMode); } catch (e) {}
  applyGameMode();
}
function applyGameMode() {
  document.getElementById('game-shell').classList.toggle('kids-mode', gameMode === 'kids');
  const badge = $('mode-badge');
  if (badge) {
    badge.classList.toggle('hidden', gameMode === 'normal');
    badge.textContent = gameMode === 'kids' ? 'KIDS' : 'ADULTO';
  }
  updateModeLine();
  updateAirHud();
  updateStarHud();
}

/* ---------- Orientación horizontal ---------- */
// El juego abre y se juega en horizontal aunque la rotación automática
// del teléfono esté apagada. Dos capas:
//  1) bloqueo nativo (plugin Capacitor y luego screen.orientation.lock),
//     intentado al cargar, en cada gesto y al volver a primer plano;
//  2) respaldo CSS: si el bloqueo falla y el viewport sigue en vertical,
//     todo el juego se gira 90° con la clase `rotated` en #game-shell.
let landscapeLocked = false;     // true si el bloqueo a paisaje tuvo éxito
let landscapeLockTried = false;
let lockAttempts = 0;            // intentos reales de bloqueo (para pruebas)
let lastLockAttempt = 0;         // para no insistir más de 1 vez cada 1.5 s
async function lockLandscape() {
  if (landscapeLocked) return true;
  const now = Date.now();
  if (now - lastLockAttempt < 1500) return false;
  lastLockAttempt = now;
  lockAttempts++;
  landscapeLockTried = true;
  try {
    // 1) Plugin de Capacitor (APK Android, @capacitor/screen-orientation).
    const cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScreenOrientation;
    if (cap && typeof cap.lock === 'function') {
      await cap.lock({ orientation: 'landscape' });
      landscapeLocked = true; updateLandscapeMode(); return true;
    }
  } catch (e) { /* cae al siguiente método */ }
  try {
    // 2) API web estándar (navegador / WebView).
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      await screen.orientation.lock('landscape');
      landscapeLocked = true; updateLandscapeMode(); return true;
    }
  } catch (e) { /* el bloqueo no se pudo aplicar */ }
  landscapeLocked = false; updateLandscapeMode(); return false;
}
function isPortrait() {
  try { return window.innerHeight > window.innerWidth; } catch (e) { return false; }
}
// true cuando el respaldo CSS está girando el juego 90°.
function isRotated() {
  try { return document.getElementById('game-shell').classList.contains('rotated'); }
  catch (e) { return false; }
}
// Decide si hace falta el giro CSS y actualiza el aviso. Se llama en
// resize(), tras cada intento de bloqueo y al volver a primer plano.
function updateLandscapeMode() {
  const shell = document.getElementById('game-shell');
  if (!shell) return;
  shell.classList.toggle('rotated', isPortrait() && !landscapeLocked);
  updateRotateHint();
  applyControlMode(); // el giroscopio se desactiva mientras rotated
}
function updateRotateHint() {
  const el = $('rotate-hint');
  if (!el) return;
  // Último recurso: solo se muestra si la pantalla está en vertical,
  // el bloqueo falló Y el giro CSS no se pudo aplicar (no debería pasar).
  el.classList.toggle('hidden', !(isPortrait() && !landscapeLocked && !isRotated()));
}
// Convierte un punto de pantalla (cliente) a coordenadas locales del
// elemento (origen en su esquina superior izquierda, en su propio
// sistema de coordenadas, sin transformar). Con el giro CSS de 90° en
// sentido horario, el eje local +x apunta hacia abajo en la pantalla y
// el +y hacia la izquierda: localX = v*W, localY = (1-u)*H, con
// u/v las fracciones del punto dentro del rect ya girado.
function screenToLocal(clientX, clientY, el) {
  const r = el.getBoundingClientRect();
  if (!isRotated()) return { x: clientX - r.left, y: clientY - r.top };
  const u = r.width ? (clientX - r.left) / r.width : 0;
  const v = r.height ? (clientY - r.top) / r.height : 0;
  return { x: v * el.clientWidth, y: (1 - u) * el.clientHeight };
}
// Deltas de puntero (pantalla) a deltas locales (juego) con el giro CSS:
// un arrastre hacia la derecha de la pantalla girada es local +x.
function screenDeltaToLocal(dx, dy) {
  if (!isRotated()) return { dx, dy };
  return { dx: dy, dy: -dx };
}

/* ---------- Esquema de control táctil: 'arrows' | 'drag' ---------- */
let controlScheme = 'arrows';
try {
  const s = localStorage.getItem('pou-control-scheme');
  if (s === 'drag' || s === 'arrows') controlScheme = s;
} catch (e) {}
let joyX = 0;                    // desplazamiento horizontal del joystick (-1..1)
let joyActiveId = null;          // pointerId del dedo que mueve el joystick
function setControlScheme(scheme) {
  controlScheme = (scheme === 'drag') ? 'drag' : 'arrows';
  try { localStorage.setItem('pou-control-scheme', controlScheme); } catch (e) {}
  applyControlScheme();
}
function applyControlScheme() {
  document.getElementById('game-shell').classList.toggle('scheme-drag', controlScheme === 'drag');
  const a = $('scheme-arrows-btn'), d = $('scheme-drag-btn');
  if (a) a.classList.toggle('selected', controlScheme === 'arrows');
  if (d) d.classList.toggle('selected', controlScheme === 'drag');
  updateJoystickVisibility();
}
function updateJoystickVisibility() {
  const j = $('joystick');
  if (!j) return;
  // Visible solo en modo arrastre y cuando el giroscopio no lo sustituye.
  const show = controlScheme === 'drag' && !gyroActive();
  j.classList.toggle('hidden', !show);
}

/* ---------- Aviso temporal (toast) dentro del juego ---------- */
let toastTimer = null;
function showToast(text) {
  const el = $('toast');
  if (!el) return;
  el.textContent = text;
  el.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

/* ---------- Posición y tamaño de los botones (por botón) ---------- */
const BTN_DEFS = [
  { id: 'left-btn', label: 'Izquierda' },
  { id: 'right-btn', label: 'Derecha' },
  { id: 'jump-btn', label: 'Saltar' },
  { id: 'float-btn', label: 'Flotar' },
  { id: 'joystick', label: 'Joystick' },
];
const DEFAULT_BTN_LAYOUT = {
  'left-btn': { xPct: 7, yPct: 86, scale: 1 },
  'right-btn': { xPct: 19, yPct: 86, scale: 1 },
  'jump-btn': { xPct: 81, yPct: 86, scale: 1 },
  'float-btn': { xPct: 93, yPct: 86, scale: 1 },
  'joystick': { xPct: 12, yPct: 84, scale: 1 },
};
const BTN_SCALE_MIN = 0.7, BTN_SCALE_MAX = 1.6;
let btnLayout = {};
let editing = false;             // modo edición de controles
let editReturnState = 'title';
function cloneLayout(src) {
  const out = {};
  for (const d of BTN_DEFS) out[d.id] = { ...DEFAULT_BTN_LAYOUT[d.id], ...(src[d.id] || {}) };
  return out;
}
function loadBtnLayout() {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem('pou-btn-layout') || '{}') || {}; } catch (e) { stored = {}; }
  btnLayout = cloneLayout(stored);
  for (const d of BTN_DEFS) {
    const l = btnLayout[d.id];
    l.xPct = clamp(+l.xPct || 0, 4, 96);
    l.yPct = clamp(+l.yPct || 0, 12, 96);
    l.scale = clamp(Math.round((+l.scale || 1) * 10) / 10, BTN_SCALE_MIN, BTN_SCALE_MAX);
  }
}
function saveBtnLayout() {
  try { localStorage.setItem('pou-btn-layout', JSON.stringify(btnLayout)); } catch (e) {}
}
function applyBtnLayout() {
  for (const d of BTN_DEFS) {
    const el = $(d.id);
    if (!el) continue;
    const l = btnLayout[d.id];
    el.style.position = 'absolute';
    el.style.left = l.xPct + '%';
    el.style.top = l.yPct + '%';
    el.style.transform = 'translate(-50%,-50%) scale(' + l.scale + ')';
    el.style.margin = '0';
  }
  updateBtnSizeLabels();
}
function updateBtnSizeLabels() {
  for (const d of BTN_DEFS) {
    const el = $('size-val-' + d.id);
    if (el) el.textContent = btnLayout[d.id].scale.toFixed(1) + '×';
  }
}
function setBtnScale(id, scale) {
  if (!btnLayout[id]) return;
  btnLayout[id].scale = clamp(Math.round(scale * 10) / 10, BTN_SCALE_MIN, BTN_SCALE_MAX);
  saveBtnLayout();
  applyBtnLayout();
}
function resetBtnLayout() {
  try { localStorage.removeItem('pou-btn-layout'); } catch (e) {}
  btnLayout = cloneLayout({});
  applyBtnLayout();
}
function buildBtnSizeList() {
  const list = $('btn-size-list');
  if (!list) return;
  list.innerHTML = '';
  for (const d of BTN_DEFS) {
    const row = document.createElement('div');
    row.className = 'btn-size-row';
    const label = document.createElement('span');
    label.className = 'btn-size-label';
    label.textContent = d.label;
    const ctl = document.createElement('div');
    ctl.className = 'btn-size-ctl';
    const minus = document.createElement('button');
    minus.type = 'button'; minus.textContent = '−';
    minus.setAttribute('aria-label', 'Hacer más pequeño: ' + d.label);
    minus.addEventListener('click', () => setBtnScale(d.id, btnLayout[d.id].scale - 0.1));
    const val = document.createElement('span');
    val.className = 'btn-size-val';
    val.id = 'size-val-' + d.id;
    const plus = document.createElement('button');
    plus.type = 'button'; plus.textContent = '+';
    plus.setAttribute('aria-label', 'Hacer más grande: ' + d.label);
    plus.addEventListener('click', () => setBtnScale(d.id, btnLayout[d.id].scale + 0.1));
    ctl.appendChild(minus); ctl.appendChild(val); ctl.appendChild(plus);
    row.appendChild(label); row.appendChild(ctl);
    list.appendChild(row);
  }
  updateBtnSizeLabels();
}
// Arrastre de botones en modo edición: mueve el botón por % del área de juego.
function setupEditDrag(id) {
  const el = $(id);
  if (!el) return;
  let dragId = null;
  const frame = $('game-frame');
  const move = e => {
    if (dragId !== e.pointerId) return;
    // Posición local dentro del marco (con el giro CSS, convertida).
    const l = screenToLocal(e.clientX, e.clientY, frame);
    if (!frame.clientWidth || !frame.clientHeight) return;
    const xPct = clamp(l.x / frame.clientWidth * 100, 4, 96);
    // Reserva ~70px arriba para no tapar el HUD.
    const yMin = clamp(70 / frame.clientHeight * 100, 12, 30);
    const yPct = clamp(l.y / frame.clientHeight * 100, yMin, 96);
    btnLayout[id].xPct = Math.round(xPct * 10) / 10;
    btnLayout[id].yPct = Math.round(yPct * 10) / 10;
    applyBtnLayout();
  };
  el.addEventListener('pointerdown', e => {
    if (!editing) return;
    e.preventDefault();
    e.stopImmediatePropagation(); // que no se disparen los controles normales
    dragId = e.pointerId;
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
    el.classList.add('pressed');
  });
  el.addEventListener('pointermove', move);
  const end = e => {
    if (dragId !== e.pointerId) return;
    dragId = null;
    el.classList.remove('pressed');
    saveBtnLayout();
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => el.addEventListener(ev, end));
}
function enterEditMode() {
  editReturnState = state;
  if (state === 'playing') running = false;
  editing = true;
  settingsOpen = false;
  $('settings-screen').classList.add('hidden');
  document.getElementById('game-shell').classList.add('editing');
  $('edit-hint').classList.remove('hidden');
}
function exitEditMode() {
  editing = false;
  document.getElementById('game-shell').classList.remove('editing');
  $('edit-hint').classList.add('hidden');
  // Se vuelve a Ajustes, de donde se entró.
  settingsOpen = true;
  updateGyroStatus();
  $('settings-screen').classList.remove('hidden');
}

/* ---------- Joystick por arrastre (esquema 'drag') ---------- */
function setupJoystick() {
  const base = $('joystick'), knob = $('joystick-knob');
  if (!base || !knob) return;
  const center = () => {
    const r = base.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, radius: Math.max(20, r.width / 2) };
  };
  const move = e => {
    if (joyActiveId !== e.pointerId) return;
    const c = center();
    // Deltas en pantalla → locales (con el giro CSS, derecha física
    // de la pantalla girada = derecha del juego).
    const d = screenDeltaToLocal((e.clientX - c.x) / c.radius, (e.clientY - c.y) / c.radius);
    let dx = d.dx, dy = d.dy;
    const len = Math.hypot(dx, dy);
    if (len > 1) { dx /= len; dy /= len; }
    joyX = dx;
    knob.style.transform = 'translate(calc(-50% + ' + (dx * c.radius * 0.55) + 'px), calc(-50% + ' + (dy * c.radius * 0.55) + 'px))';
  };
  base.addEventListener('pointerdown', e => {
    if (editing) return; // en modo edición el botón se arrastra, no mueve a Pou
    e.preventDefault();
    joyActiveId = e.pointerId;
    try { base.setPointerCapture(e.pointerId); } catch (err) {}
    move(e);
    Music.start();
  });
  base.addEventListener('pointermove', move);
  const end = e => {
    if (joyActiveId !== e.pointerId) return;
    joyActiveId = null;
    joyX = 0;
    knob.style.transform = 'translate(-50%,-50%)';
  };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => base.addEventListener(ev, end));
  base.addEventListener('contextmenu', e => e.preventDefault());
}

/* ---------- Giroscopio / modo de control ---------- */
// 'buttons' = botones táctiles ◀ ▶ (siempre disponible).
// 'gyro' = inclinar el teléfono (solo si se detecta giroscopio).
let controlMode = 'buttons';
let hasStoredChoice = false;
try {
  const storedMode = localStorage.getItem('pou-control-mode');
  if (storedMode === 'gyro' || storedMode === 'buttons') { controlMode = storedMode; hasStoredChoice = true; }
} catch (e) {}
let gyroAvailable = false;       // true cuando llega un evento deviceorientation válido
let gyroPromptShown = false;     // emergente mostrada una vez por sesión
let gyroPopupOpen = false;
let settingsOpen = false;
let settingsReturnState = 'title';
let tiltX = 0, tiltY = 0;        // inclinación -1..1 (horizontal / adelante-atrás)
let neutralGamma = null, neutralBeta = null; // postura de referencia al empezar el nivel
let gyroCalibrated = false;

// Giroscopio realmente en uso: con el giro CSS activo los ejes del
// sensor ya no corresponden al juego, así que se usan los botones.
// La preferencia guardada no cambia: el giro vuelve solo si el
// bloqueo a paisaje llega a funcionar.
function gyroActive() { return controlMode === 'gyro' && gyroAvailable && !isRotated(); }

/* ---------- Apuntado del modo Kids (tocar el canvas) ---------- */
function canvasTransform() {
  const cw = canvas.width, ch = canvas.height;
  const scale = Math.min(cw / W, ch / H);
  return { scale, ox: Math.floor((cw - W * scale) / 2), oy: Math.floor((ch - H * scale) / 2) };
}
// Convierte un punto de la pantalla (cliente) a coordenadas del mundo.
// Con el giro CSS activo, primero se pasa a coordenadas locales del
// canvas con screenToLocal() (la matemática del giro está ahí).
function worldFromClient(clientX, clientY) {
  const t = canvasTransform();
  const l = screenToLocal(clientX, clientY, canvas);
  const bx = l.x * (canvas.width / Math.max(1, canvas.clientWidth));
  const by = l.y * (canvas.height / Math.max(1, canvas.clientHeight));
  return { x: (bx - t.ox) / t.scale, y: (by - t.oy) / t.scale };
}
function setupKidsPointing() {
  const down = e => {
    if (gameMode !== 'kids' || state !== 'playing' || !running || editing) return;
    e.preventDefault();
    kidsPointerId = e.pointerId;
    kidsTarget = worldFromClient(e.clientX, e.clientY);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    Music.start();
  };
  const move = e => {
    if (kidsPointerId !== e.pointerId || !kidsTarget) return;
    kidsTarget = worldFromClient(e.clientX, e.clientY);
  };
  const up = e => {
    if (kidsPointerId !== e.pointerId) return;
    kidsPointerId = null;
    kidsTarget = null;
    // Al soltar: deja de flotar y de moverse.
    if (floatMode) { floatMode = false; applyPlayerSize(); updateFloatButton(); }
    if (player) player.vx = 0;
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave'].forEach(ev => canvas.addEventListener(ev, up));
  canvas.addEventListener('contextmenu', e => e.preventDefault());
}

/* ---------- Progreso (localStorage, claves preservadas) ---------- */
// Guardado versionado con respaldo (skill save-systems): la v1 no
// llevaba campo `version` (guardados ya en teléfonos); la v2 lo
// añade sin cambiar el resto, así que la migración es solo leerlo.
// Antes de sobrescribir se copia el guardado anterior a
// 'pou-progress-bak' y si el principal está corrupto se lee el
// respaldo. Un guardado de una versión futura no se toca.
const SAVE_VERSION = 2;
let progressFromNewer = false;
function parseProgress(raw) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    return (p && typeof p === 'object' && !Array.isArray(p)) ? p : null;
  } catch (e) { return null; }
}
function loadProgress() {
  progressFromNewer = false;
  let p = null;
  try { p = parseProgress(localStorage.getItem('pou-progress')); } catch (e) {}
  if (!p) {
    try { p = parseProgress(localStorage.getItem('pou-progress-bak')); } catch (e) {}
  }
  if (!p) return;
  const v = Number.isInteger(p.version) ? p.version : 1;
  if (v > SAVE_VERSION) {
    // Guardado de una versión más nueva del juego: no adivinar ni
    // sobrescribirlo; se juega con valores por defecto esta sesión.
    progressFromNewer = true;
    return;
  }
  if (Number.isInteger(p.unlocked)) unlocked = clamp(p.unlocked, 1, LEVEL_COUNT);
  else if (Number.isInteger(p.current_level)) unlocked = clamp(p.current_level, 1, LEVEL_COUNT);
  if (Number.isInteger(p.totalScore)) totalScore = Math.max(0, p.totalScore);
  if (Number.isInteger(p.best)) best = Math.max(best, p.best);
  else if (Number.isInteger(p.high_score)) best = Math.max(best, p.high_score);
  if (Number.isInteger(p.total_time_played)) timePlayed = Math.max(0, p.total_time_played);
  if (Array.isArray(p.levelStars)) {
    levelStarsByLevel = Array.from({ length: LEVEL_COUNT }, (_, i) =>
      clamp(Number.isInteger(p.levelStars[i]) ? p.levelStars[i] : 0, 0, 3));
  }
}
function saveProgress() {
  if (progressFromNewer) return; // no pisar un guardado más nuevo
  const data = {
    version: SAVE_VERSION,
    unlocked, totalScore, best, levelStars: levelStarsByLevel.slice(),
    level_index: level, current_level: unlocked,
    high_score: best, total_time_played: Math.floor(timePlayed),
  };
  try {
    const prev = localStorage.getItem('pou-progress');
    if (prev && parseProgress(prev)) localStorage.setItem('pou-progress-bak', prev);
  } catch (e) {}
  try { localStorage.setItem('pou-progress', JSON.stringify(data)); } catch (e) {}
  if (best > 0) { try { localStorage.setItem('pou-best', String(best)); } catch (e) {} }
  syncSupabase(data);
}
async function syncSupabase(data) {
  if (!sb) return;
  try {
    const { data: s } = await sb.auth.getSession();
    const user = s && s.session && s.session.user;
    if (!user) return;
    await sb.from('user_progress').upsert({
      user_id: user.id,
      current_level: data.current_level,
      high_score: data.high_score,
      total_time_played: data.total_time_played,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id' });
  } catch (e) { console.warn('Supabase: no se pudo sincronizar', e); }
}
async function loadRemoteProgress() {
  if (!sb) return;
  try {
    const { data: s } = await sb.auth.getSession();
    const user = s && s.session && s.session.user;
    if (!user) return;
    const { data, error } = await sb.from('user_progress')
      .select('current_level,high_score,total_time_played').eq('user_id', user.id).maybeSingle();
    if (error || !data) return;
    unlocked = Math.max(unlocked, clamp(data.current_level || 1, 1, LEVEL_COUNT));
    best = Math.max(best, data.high_score || 0);
    timePlayed = Math.max(timePlayed, data.total_time_played || 0);
    saveProgress();
  } catch (e) { console.warn('Supabase: no se pudo leer progreso', e); }
}

/* ---------- Giroscopio ---------- */
function applyControlMode() {
  document.getElementById('game-shell').classList.toggle('gyro-mode', gyroActive());
  const gyroBtn = $('setting-gyro-btn'), btnBtn = $('setting-buttons-btn');
  gyroBtn.classList.toggle('selected', controlMode === 'gyro');
  btnBtn.classList.toggle('selected', controlMode === 'buttons');
  gyroBtn.disabled = !gyroAvailable;
  updateGyroStatus();
  updateJoystickVisibility();
}
function updateGyroStatus() {
  const el = $('gyro-status');
  if (!el) return;
  if (gyroAvailable && isRotated()) {
    el.textContent = 'Giro de pantalla activo: se usan los botones. El giroscopio vuelve cuando el bloqueo a paisaje funcione.';
    return;
  }
  el.textContent = gyroAvailable
    ? 'Giroscopio detectado ✓. Inclina el teléfono para moverte y flotar.'
    : 'Giroscopio no detectado en este teléfono: se usan los botones.';
}
function setControlMode(mode) {
  controlMode = (mode === 'gyro') ? 'gyro' : 'buttons';
  hasStoredChoice = true;
  try { localStorage.setItem('pou-control-mode', controlMode); } catch (e) {}
  applyControlMode();
  if (gyroActive() && state === 'playing') {
    showToast('Giroscopio activo: inclina el teléfono para moverte y flotar');
  }
}
// iOS pide permiso para el giroscopio dentro de un gesto del usuario.
async function requestGyroPermission() {
  try {
    if (typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission === 'function') {
      await DeviceOrientationEvent.requestPermission();
    }
  } catch (e) { /* sin permiso: se queda en botones */ }
}
function onDeviceOrientation(e) {
  if (e.gamma == null || e.beta == null) return;
  // Con el giro CSS activo se ignoran los eventos: los ejes del sensor
  // no corresponden al juego y la calibración quedaría viciada.
  if (isRotated()) return;
  if (!gyroCalibrated) { neutralGamma = e.gamma; neutralBeta = e.beta; gyroCalibrated = true; }
  tiltX = clamp((e.gamma - neutralGamma) / 25, -1, 1);
  tiltY = clamp((e.beta - neutralBeta) / 25, -1, 1);
  if (!gyroAvailable) {
    gyroAvailable = true;
    applyControlMode();
    maybeShowGyroPopup();
  }
}
window.addEventListener('deviceorientation', onDeviceOrientation);
function maybeShowGyroPopup() {
  // Solo al empezar a jugar, solo si hay giroscopio y el usuario aún no eligió.
  if (!gyroAvailable || hasStoredChoice || gyroPromptShown || isRotated()) return;
  if (state !== 'playing' || gyroPopupOpen || settingsOpen) return;
  gyroPromptShown = true;
  gyroPopupOpen = true;
  running = false;
  $('gyro-popup').classList.remove('hidden');
}
function chooseGyroMode(mode) {
  setControlMode(mode);
  $('gyro-popup').classList.add('hidden');
  gyroPopupOpen = false;
  if (state === 'playing') {
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }
}
function openSettings() {
  settingsReturnState = state;
  if (state === 'playing') running = false;
  settingsOpen = true;
  updateGyroStatus();
  $('settings-screen').classList.remove('hidden');
}
function closeSettings() {
  $('settings-screen').classList.add('hidden');
  settingsOpen = false;
  if (settingsReturnState === 'playing' && state === 'playing') {
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }
}

/* ---------- Niveles ---------- */
/* Cada nivel: spawn, plataformas [x,y,w,h], cajas {x,y,w,h},
   plataformas móviles {x,y,w,h,baseY,amp,speed} (verticales) o
   {axis:'x',baseX,ampX} (horizontales), casa {x, platY},
   techos bajos [x,y,w,h] (túnel: hueco libre 56px, cabe Pou normal
   de 52px pero no el globo de 68px), pinchos {x,y,w,h},
   botón pesado {x,y,w,h} y compuerta {x,y,w,h,open} en la puerta.
   La casa es una CASITA DE PERRO de madera (estilo video original):
   paredes beige de 90px de ancho, tejado triangular marrón y puerta
   en arco de 30x42; la puerta es la zona que completa el nivel.
   Objetos del video (solo normal y adulto): rocas {x,y,r} (redondas,
   empujables, pesan y presionan el botón), enemigos {x,y,w,h,baseX,
   range,speed} (erizo naranja que patrulla), ventiladores {x,y,w,h}
   (soplan hacia arriba), ruedas {cx,cy,r,len,angle,speed} (tablón
   de madera que gira alrededor de su centro) y estrellas con
   pinchos {x,y,r,color} (peligro estático, como un pincho).
   Estilo Red Ball 4 (modos normal y adulto): rampas {x,y,w,h,dir}
   (colinas verdes con pendiente; dir=1 sube hacia la derecha),
   resortes {x,y,w,h} (impulsan hacia arriba), estrellas
   coleccionables {x,y,taken} (3 por nivel, +150 cada una),
   puntos de control {x,y,w,h,baseY,active} (banderas: el reaparecer
   pasa a ser ahí) y puentes de madera (plataformas marcadas en
   `wood`, misma colisión que una plataforma normal).
   Los techos, pinchos, botón, compuerta, rampas, resortes, estrellas
   y checkpoints SOLO existen en los modos normal y adulto; en modo
   Kids el mundo es limpio (sin peligros ni bloqueos) y solo cambia
   la animación. En adulto hay más: túneles desde el nivel 2,
   pinchos desde el nivel 3 (y un pincho extra en el suelo).
   La puerta se deriva de la casita: rect de 30x42 sobre la plataforma. */
function buildLevel(n, mode) {
  const kids = mode === 'kids';
  const adult = mode === 'adult';
  const ground = [0, GROUND_Y, W, H - GROUND_Y];
  if (n === 1) {
    return {
      spawn: { x: 90, y: 580 },
      plats: [ground, [560, 470, 300, 44]],
      boxes: [],
      moving: [],
      ceilings: [],
      spikes: [],
      button: null,
      gate: null,
      // 1 estrella y 1 resorte opcionales (no cambian el nivel 1 original).
      slopes: [],
      springs: kids ? [] : [{ x: 95, y: GROUND_Y - 16, w: 44, h: 16, anim: 0 }],
      stars: kids ? [] : [{ x: 700, y: 400, taken: false }],
      checkpoints: [],
      wood: [],
      rocks: [], enemies: [], fans: [], wheels: [], hazardStars: [], planks: [],
      house: { x: 710, platY: 470 },
      hint: 'Muévete con las flechas y salta · Pulsa FLOTAR (Z) para inflarte y subir · ¡Llega a la casa!',
    };
  }
  if (n === 2) {
    return {
      spawn: { x: 80, y: 580 },
      plats: [ground, [120, 420, 720, 44], [460, 464, 40, 176]], // plataforma larga + pilar central
      boxes: [{ x: 150, y: 376, w: 44, h: 44 }],
      moving: [],
      ceilings: adult ? [[150, 540, 150, 44]] : [], // túnel bajo en adulto desde el nivel 2
      spikes: [],
      button: null,
      gate: null,
      slopes: [],
      springs: kids ? [] : [{ x: 95, y: GROUND_Y - 16, w: 44, h: 16, anim: 0 }],
      stars: kids ? [] : [{ x: 400, y: 340, taken: false }],
      checkpoints: [],
      wood: [],
      rocks: [], enemies: [], fans: [], wheels: [], hazardStars: [], planks: [],
      house: { x: 770, platY: 420 },
      hint: '',
    };
  }
  // Niveles 3-24 rediseñados a mano siguiendo el video original
  // (ref-video/CATALOGO-VIDEO.md): bloques de tierra, plataformas
  // flotantes con hierba, cajas apiladas o colgando, elevadores,
  // fosos con pinchos y casita en posiciones variadas (derecha,
  // izquierda o arriba al centro flotando). Los elementos de la
  // v1.1.4 (rampas, resortes, estrellas, checkpoints, móviles) se
  // reparten con dificultad creciente; los objetos nuevos del video
  // (roca, enemigo, ventilador, rueda, estrella con pinchos) van
  // solo en normal y adulto. En Kids el mundo queda limpio.
  return handLevel(n, kids, adult);
}
/* Tabla de niveles 3-24 hechos a mano (aproximados al video, no copias
   píxel a píxel). Coordenadas en el mundo 960x720, suelo en y=640.
   Campos: spawn, plats [x,y,w,h] (los tramos de suelo son plataformas
   con y=640; un foso es un hueco entre dos tramos con su piso a y=700),
   boxes {x,y,w,h,hanging?}, moving {x,y,w,h,baseY,amp,speed} vertical
   o {axis:'x',baseX,ampX} horizontal (color: 'yellow'|'blue'|'orange'),
   ceilings [x,y,w,h] (túnel bajo o pilar desde arriba), spikes,
   button {x,y} (la compuerta se deriva de la puerta), slopes,
   springs, stars, checkpoints, rocks {x,y,r} (centro y radio),
   enemies {x,y,w,h,baseX,range,speed}, fans {x,y,w,h},
   wheels {cx,cy,r,len,angle,speed}, hazardStars {x,y,r,color},
   planks [{x,y,w,h}] (tablones decorativos con tornillos),
   house {x, platY}, tunnel (true = túnel bajo en x=150).
   Los campos que faltan se rellenan con los valores por defecto de
   handLevel (rampas, resortes, estrellas y checkpoints). */
const HAND_LEVELS = {
  3: {
    plats: [[0, 640, 960, 80], [560, 470, 300, 44], [300, 520, 140, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }],
    house: { x: 710, platY: 470 },
    tunnel: true,
  },
  4: {
    plats: [[0, 640, 300, 80], [560, 640, 400, 80], [300, 700, 260, 20],
      [420, 380, 200, 44], [180, 520, 140, 20], [640, 520, 140, 20]],
    boxes: [{ x: 380, y: 656, w: 44, h: 44 }, { x: 380, y: 612, w: 44, h: 44 }],
    spikes: [{ x: 470, y: 684, w: 60, h: 16 }],
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 520, platY: 380 },
    tunnel: true,
  },
  5: {
    plats: [[0, 640, 960, 80], [640, 420, 260, 44], [200, 540, 130, 20], [400, 460, 130, 20]],
    boxes: [{ x: 300, y: 596, w: 44, h: 44 }],
    moving: [{ x: 520, y: 380, w: 120, h: 18, baseY: 380, amp: 40, speed: 1.0 }],
    spikes: [{ x: 560, y: 624, w: 44, h: 16 }],
    house: { x: 770, platY: 420 },
  },
  6: {
    plats: [[0, 640, 340, 80], [620, 640, 340, 80], [340, 700, 280, 20],
      [660, 420, 260, 44], [440, 540, 120, 20]],
    moving: [{ x: 560, y: 430, w: 120, h: 18, baseY: 430, amp: 50, speed: 0.9 }],
    boxes: [{ x: 760, y: 596, w: 44, h: 44 }],
    spikes: [{ x: 380, y: 684, w: 200, h: 16 }],
    button: { x: 700, y: 632 },
    slopes: [{ x: 820, y: 600, w: 60, h: 40, dir: 1 }, { x: 880, y: 600, w: 60, h: 40, dir: -1 }],
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 790, platY: 420 },
    tunnel: true,
  },
  7: {
    plats: [[0, 640, 300, 80], [640, 640, 320, 80], [300, 700, 340, 20],
      [620, 470, 300, 44], [380, 540, 140, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 790, y: 596, w: 44, h: 44 }],
    moving: [{ x: 560, y: 380, w: 120, h: 18, baseY: 380, amp: 45, speed: 0.9 }],
    spikes: [{ x: 340, y: 684, w: 260, h: 16 }],
    button: { x: 700, y: 632 },
    planks: [{ x: 330, y: 330, w: 26, h: 180 }, { x: 590, y: 330, w: 26, h: 180 }],
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 770, platY: 470 },
    tunnel: true,
  },
  8: {
    plats: [[0, 640, 960, 80], [660, 420, 260, 44], [300, 520, 160, 20], [520, 560, 40, 80]],
    boxes: [{ x: 518, y: 516, w: 44, h: 44 }],
    moving: [{ x: 560, y: 400, w: 120, h: 18, baseY: 400, amp: 40, speed: 1.0, color: 'blue' }],
    spikes: [{ x: 600, y: 624, w: 44, h: 16 }],
    button: { x: 470, y: 632 },
    rocks: [{ x: 360, y: 492, r: 28 }],
    checkpoints: [
      { x: 430, y: 592, w: 24, h: 48, baseY: 640, active: false },
      { x: 420, y: 472, w: 24, h: 48, baseY: 520, active: false },
    ],
    house: { x: 790, platY: 420 },
    tunnel: true,
  },
  9: {
    plats: [[0, 640, 960, 80], [640, 400, 260, 44], [180, 540, 130, 20], [380, 470, 130, 20], [560, 340, 120, 20]],
    boxes: [{ x: 300, y: 596, w: 44, h: 44 }, { x: 450, y: 426, w: 44, h: 44 }, { x: 700, y: 596, w: 44, h: 44 }],
    moving: [
      { x: 300, y: 380, w: 120, h: 18, axis: 'x', baseX: 300, ampX: 70, speed: 0.8 },
      { x: 620, y: 300, w: 120, h: 18, baseY: 300, amp: 40, speed: 1.0 },
    ],
    spikes: [{ x: 560, y: 624, w: 44, h: 16 }],
    button: { x: 620, y: 632 },
    house: { x: 770, platY: 400 },
  },
  10: {
    plats: [[0, 640, 960, 80], [660, 420, 260, 44], [200, 540, 140, 20], [420, 470, 140, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 740, y: 596, w: 44, h: 44 }],
    moving: [{ x: 560, y: 330, w: 120, h: 18, baseY: 330, amp: 40, speed: 1.0 }],
    spikes: [{ x: 600, y: 624, w: 44, h: 16 }],
    button: { x: 680, y: 632 },
    fans: [{ x: 300, y: 584, w: 56, h: 56 }, { x: 520, y: 414, w: 56, h: 56 }],
    house: { x: 790, platY: 420 },
  },
  11: {
    plats: [[0, 640, 960, 80], [660, 420, 260, 44], [300, 540, 130, 20], [480, 460, 130, 20]],
    boxes: [{ x: 120, y: 596, w: 44, h: 44 }, { x: 120, y: 552, w: 44, h: 44 }, { x: 700, y: 596, w: 44, h: 44 }],
    moving: [{ x: 350, y: 380, w: 120, h: 18, axis: 'x', baseX: 350, ampX: 60, speed: 0.8 }],
    planks: [{ x: 600, y: 300, w: 26, h: 180 }],
    spikes: [{ x: 560, y: 624, w: 44, h: 16 }],
    button: { x: 620, y: 632 },
    springs: [{ x: 210, y: 624, w: 44, h: 16, anim: 0 }],
    house: { x: 790, platY: 420 },
    tunnel: true,
  },
  12: {
    spawn: { x: 850, y: 580 },
    plats: [[0, 640, 960, 80], [60, 420, 260, 44], [380, 540, 130, 20], [560, 470, 130, 20]],
    boxes: [{ x: 620, y: 596, w: 44, h: 44 }],
    moving: [
      { x: 330, y: 400, w: 120, h: 18, baseY: 400, amp: 45, speed: 0.9 },
      { x: 700, y: 330, w: 120, h: 18, baseY: 330, amp: 40, speed: 1.0, color: 'blue' },
    ],
    enemies: [{ x: 450, y: 600, w: 44, h: 40, baseX: 450, range: 120, speed: 0.9 }],
    spikes: [{ x: 360, y: 624, w: 44, h: 16 }],
    button: { x: 780, y: 632 },
    springs: [{ x: 880, y: 624, w: 44, h: 16, anim: 0 }],
    house: { x: 170, platY: 420 },
    tunnel: true,
  },
  13: {
    plats: [[0, 640, 960, 80], [300, 540, 200, 100], [660, 540, 260, 44], [120, 520, 130, 20]],
    boxes: [{ x: 340, y: 496, w: 44, h: 44 }, { x: 390, y: 496, w: 44, h: 44 }, { x: 700, y: 596, w: 44, h: 44 }],
    moving: [{ x: 520, y: 380, w: 120, h: 18, baseY: 380, amp: 50, speed: 0.9, color: 'blue' }],
    ceilings: [[700, 0, 44, 160]],
    spikes: [{ x: 560, y: 624, w: 44, h: 16 }],
    button: { x: 600, y: 632 },
    slopes: [],
    springs: [{ x: 95, y: 624, w: 44, h: 16, anim: 0 }],
    checkpoints: [
      { x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false },
      { x: 185, y: 472, w: 24, h: 48, baseY: 520, active: false },
    ],
    house: { x: 790, platY: 540 },
    tunnel: true,
  },
  14: {
    plats: [[0, 640, 320, 80], [600, 640, 360, 80], [320, 700, 280, 20],
      [660, 420, 260, 44], [420, 540, 120, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 840, y: 596, w: 44, h: 44 }],
    moving: [{ x: 300, y: 380, w: 120, h: 18, axis: 'x', baseX: 300, ampX: 70, speed: 0.8, color: 'blue' }],
    hazardStars: [{ x: 520, y: 600, r: 20, color: 'brown' }, { x: 620, y: 600, r: 20, color: 'brown' }],
    spikes: [{ x: 340, y: 684, w: 240, h: 16 }],
    button: { x: 760, y: 632 },
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 790, platY: 420 },
    tunnel: true,
  },
  15: {
    plats: [[0, 640, 960, 80], [660, 420, 260, 44], [200, 540, 130, 20], [400, 470, 130, 20]],
    boxes: [{ x: 300, y: 596, w: 44, h: 44 }, { x: 450, y: 426, w: 44, h: 44 }, { x: 840, y: 596, w: 44, h: 44 }],
    moving: [
      { x: 560, y: 330, w: 120, h: 18, baseY: 330, amp: 40, speed: 1.0, color: 'blue' },
      { x: 250, y: 380, w: 120, h: 18, axis: 'x', baseX: 250, ampX: 60, speed: 0.8, color: 'orange' },
    ],
    enemies: [{ x: 500, y: 600, w: 44, h: 40, baseX: 500, range: 100, speed: 1.1 }],
    spikes: [{ x: 620, y: 624, w: 44, h: 16 }],
    button: { x: 760, y: 632 },
    checkpoints: [
      { x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false },
      { x: 265, y: 492, w: 24, h: 48, baseY: 540, active: false },
    ],
    house: { x: 790, platY: 420 },
  },
  16: {
    plats: [[0, 640, 960, 80], [660, 420, 260, 44], [200, 540, 140, 20], [420, 470, 140, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 470, y: 426, w: 44, h: 44 }, { x: 840, y: 596, w: 44, h: 44 }],
    moving: [{ x: 350, y: 360, w: 120, h: 18, axis: 'x', baseX: 350, ampX: 60, speed: 0.8, color: 'orange' }],
    fans: [{ x: 300, y: 584, w: 56, h: 56 }, { x: 520, y: 414, w: 56, h: 56 }],
    spikes: [{ x: 600, y: 624, w: 44, h: 16 }],
    button: { x: 760, y: 632 },
    house: { x: 790, platY: 420 },
  },
  17: {
    plats: [[0, 640, 960, 80], [680, 460, 260, 44], [200, 540, 130, 20], [420, 470, 130, 20]],
    boxes: [{ x: 450, y: 426, w: 44, h: 44 }],
    moving: [{ x: 300, y: 380, w: 120, h: 18, axis: 'x', baseX: 300, ampX: 70, speed: 0.8 }],
    spikes: [{ x: 700, y: 624, w: 110, h: 16 }],
    button: { x: 620, y: 632 },
    house: { x: 810, platY: 460 },
  },
  18: {
    plats: [[0, 640, 300, 80], [620, 640, 340, 80], [300, 700, 320, 20],
      [660, 420, 260, 44], [420, 540, 120, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 700, y: 596, w: 44, h: 44 }],
    moving: [
      { x: 200, y: 380, w: 120, h: 18, axis: 'x', baseX: 200, ampX: 60, speed: 0.8 },
      { x: 500, y: 330, w: 120, h: 18, axis: 'x', baseX: 500, ampX: 60, speed: 0.8, color: 'blue' },
      { x: 650, y: 300, w: 120, h: 18, axis: 'x', baseX: 650, ampX: 50, speed: 0.7, color: 'orange' },
    ],
    ceilings: [[380, 0, 44, 140], [760, 0, 44, 120]],
    spikes: [{ x: 340, y: 684, w: 240, h: 16 }],
    button: { x: 800, y: 632 },
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 790, platY: 420 },
    tunnel: true,
  },
  19: {
    plats: [[0, 640, 320, 80], [620, 640, 340, 80], [320, 700, 300, 20], [660, 420, 260, 44]],
    boxes: [{ x: 380, y: 656, w: 44, h: 44 }, { x: 780, y: 596, w: 44, h: 44 }],
    moving: [
      { x: 420, y: 520, w: 120, h: 18, baseY: 520, amp: 60, speed: 0.9 },
      { x: 250, y: 380, w: 120, h: 18, axis: 'x', baseX: 250, ampX: 60, speed: 0.8, color: 'blue' },
    ],
    spikes: [{ x: 500, y: 684, w: 100, h: 16 }],
    button: { x: 700, y: 632 },
    stars: [
      { x: 480, y: 440, taken: false },
      { x: 105, y: 324, taken: false },
      { x: 680, y: 350, taken: false },
    ],
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 790, platY: 420 },
    tunnel: true,
  },
  20: {
    plats: [[0, 640, 300, 80], [660, 640, 300, 80], [300, 700, 180, 20], [480, 700, 180, 20],
      [200, 540, 130, 20], [640, 540, 130, 20], [400, 300, 160, 44]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 700, y: 596, w: 44, h: 44 }],
    moving: [
      { x: 300, y: 380, w: 120, h: 18, axis: 'x', baseX: 300, ampX: 60, speed: 0.8, color: 'orange' },
      { x: 560, y: 380, w: 120, h: 18, axis: 'x', baseX: 560, ampX: 60, speed: 0.8, color: 'orange' },
    ],
    hazardStars: [{ x: 480, y: 600, r: 20, color: 'brown' }],
    spikes: [{ x: 320, y: 684, w: 140, h: 16 }, { x: 500, y: 684, w: 140, h: 16 }],
    button: { x: 820, y: 632 },
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 480, platY: 300 },
  },
  21: {
    plats: [[0, 640, 960, 80], [400, 300, 160, 44], [200, 540, 130, 20], [640, 540, 130, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 720, y: 596, w: 44, h: 44 }],
    wheels: [{ cx: 480, cy: 520, r: 75, len: 150, angle: 0, speed: 0.5 }],
    enemies: [{ x: 650, y: 600, w: 44, h: 40, baseX: 650, range: 120, speed: 1.1 }],
    spikes: [{ x: 300, y: 624, w: 80, h: 16 }],
    button: { x: 820, y: 632 },
    house: { x: 480, platY: 300 },
  },
  22: {
    plats: [[0, 640, 300, 80], [620, 640, 340, 80], [300, 700, 320, 20],
      [660, 420, 260, 44], [420, 540, 120, 20]],
    boxes: [
      { x: 380, y: 200, w: 44, h: 44, hanging: true },
      { x: 520, y: 200, w: 44, h: 44, hanging: true },
      { x: 840, y: 596, w: 44, h: 44 },
    ],
    moving: [{ x: 250, y: 380, w: 120, h: 18, axis: 'x', baseX: 250, ampX: 60, speed: 0.8, color: 'orange' }],
    hazardStars: [{ x: 600, y: 600, r: 22, color: 'white' }],
    rocks: [{ x: 460, y: 672, r: 28 }],
    spikes: [{ x: 340, y: 684, w: 80, h: 16 }],
    button: { x: 760, y: 632 },
    checkpoints: [{ x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false }],
    house: { x: 790, platY: 420 },
    tunnel: true,
  },
  23: {
    plats: [[0, 640, 960, 80], [660, 400, 260, 44], [180, 540, 130, 20], [380, 470, 130, 20], [560, 340, 120, 20]],
    boxes: [{ x: 150, y: 596, w: 44, h: 44 }, { x: 450, y: 426, w: 44, h: 44 }, { x: 880, y: 596, w: 44, h: 44 }],
    moving: [{ x: 560, y: 300, w: 120, h: 18, baseY: 300, amp: 40, speed: 1.0 }],
    fans: [{ x: 300, y: 584, w: 56, h: 56 }],
    enemies: [{ x: 500, y: 600, w: 44, h: 40, baseX: 500, range: 100, speed: 1.2 }],
    wheels: [{ cx: 700, cy: 520, r: 60, len: 120, angle: 0, speed: 0.6 }],
    spikes: [{ x: 620, y: 624, w: 44, h: 16 }],
    button: { x: 820, y: 632 },
    checkpoints: [
      { x: 250, y: 592, w: 24, h: 48, baseY: 640, active: false },
      { x: 245, y: 492, w: 24, h: 48, baseY: 540, active: false },
    ],
    house: { x: 790, platY: 400 },
  },
  24: {
    spawn: { x: 850, y: 580 },
    plats: [[0, 640, 300, 80], [560, 640, 400, 80], [300, 700, 260, 20],
      [60, 420, 260, 44], [380, 540, 120, 20], [640, 520, 130, 20]],
    boxes: [{ x: 700, y: 596, w: 44, h: 44 }],
    moving: [
      { x: 500, y: 380, w: 120, h: 18, axis: 'x', baseX: 500, ampX: 60, speed: 0.8, color: 'orange' },
      { x: 250, y: 300, w: 120, h: 18, axis: 'x', baseX: 250, ampX: 60, speed: 0.8 },
    ],
    fans: [{ x: 100, y: 584, w: 56, h: 56 }],
    spikes: [{ x: 400, y: 524, w: 80, h: 16 }, { x: 320, y: 684, w: 220, h: 16 }],
    button: { x: 800, y: 632 },
    springs: [{ x: 880, y: 624, w: 44, h: 16, anim: 0 }],
    checkpoints: [
      { x: 700, y: 592, w: 24, h: 48, baseY: 640, active: false },
      { x: 690, y: 472, w: 24, h: 48, baseY: 520, active: false },
    ],
    house: { x: 170, platY: 420 },
    tunnel: true,
  },
};
/* Construye un nivel hecho a mano a partir de HAND_LEVELS, rellenando
   los elementos de la v1.1.4 (rampas, resortes, estrellas y
   checkpoints) cuando la tabla no los fija, y quitando los peligros
   en modo Kids (mundo limpio). */
function handLevel(n, kids, adult) {
  const spec = HAND_LEVELS[n];
  const house = spec.house;
  const plats = spec.plats.map(p => p.slice());
  // Escalones flotantes (sin el suelo y sin la plataforma de la casa),
  // ordenados por x: sirven para rampas, estrellas y checkpoints.
  const steps = plats.filter(p => p[1] !== GROUND_Y &&
    !(p[0] <= house.x && house.x <= p[0] + p[2] && p[1] === house.platY))
    .sort((a, b) => a[0] - b[0]);
  const groundAt = (x0, x1) => plats.some(p => p[1] === GROUND_Y && p[0] <= x0 && p[0] + p[2] >= x1);
  const boxes = (spec.boxes || []).map(b => ({ ...b }));
  const moving = (spec.moving || []).map(m => ({
    ...m,
    color: m.color || (m.axis === 'x' ? 'blue' : 'yellow'),
  }));
  const ceilings = (spec.ceilings || []).map(c => c.slice());
  // Túnel bajo (normal y adulto): losa a y=540 sobre el suelo (hueco
  // libre 56px). Pou normal (52px) pasa andando; el globo no cabe.
  if (!kids && spec.tunnel) ceilings.push([150, 540, 150, 44]);
  // Pinchos (normal desde el nivel 4; adulto desde el 3 y con un
  // pincho extra en el suelo).
  let spikes = kids ? [] : (spec.spikes || []).map(s => ({ ...s }));
  if (adult && !kids && n >= 3 && groundAt(200, 244)) {
    spikes.push({ x: 200, y: GROUND_Y - 16, w: 44, h: 16 });
  }
  // Botón pesado + compuerta en la puerta (normal y adulto): la
  // compuerta se deriva de la puerta de la casita y queda abierta
  // una vez activada.
  const door = doorRect({ house });
  const GATE_COLORS = [
    { main: '#ffb400', dark: '#8a5a00', light: '#ffd77c' },  // amarillo
    { main: '#e33d1e', dark: '#7a1500', light: '#ff9a7a' },  // rojo
    { main: '#ff7f2a', dark: '#8a4d00', light: '#ffa860' },  // naranja
    { main: '#2aa9f2', dark: '#1a4d7a', light: '#7ed0f7' },  // azul
  ];
  const gateColor = GATE_COLORS[n % GATE_COLORS.length];
  const button = (!kids && spec.button)
    ? { x: spec.button.x, y: spec.button.y, w: 56, h: 8, pressed: false, color: gateColor } : null;
  const gate = button
    ? { x: door.x - 6, y: door.y, w: door.w + 12, h: door.h, open: false, openT: 0, color: gateColor } : null;
  // ---- Elementos estilo Red Ball 4 (solo normal y adulto) ----
  let slopes = [], springs = [], stars = [], checkpoints = [], wood = [];
  if (!kids) {
    if (spec.slopes) { slopes = spec.slopes.map(s => ({ ...s })); }
    else {
      // Colina en el suelo (dos rampas que forman un bache), solo si
      // el suelo está completo en esa zona (no hay foso).
      if (groundAt(310, 420)) {
        slopes.push(
          { x: 310, y: GROUND_Y - 40, w: 55, h: 40, dir: 1 },
          { x: 365, y: GROUND_Y - 40, w: 55, h: 40, dir: -1 },
        );
      }
      // Rampa entre escalones: une el final de un escalón con el
      // siguiente, para subir caminando sin saltar el hueco.
      const rampBetween = (a, b) => {
        if (!a || !b) return;
        const x = a[0] + a[2], w = b[0] - x, y = b[1], h = a[1] - b[1];
        if (w >= 50 && h > 10) slopes.push({ x, y, w, h, dir: 1 });
      };
      rampBetween(steps[0], steps[1]);
      if (n >= 8) rampBetween(steps[1], steps[2]);
    }
    // Puente de madera: el escalón más largo se dibuja como tablones.
    if (spec.wood) { wood = spec.wood.map(w => w.slice()); }
    else if (steps.length) {
      let longest = steps[0];
      for (const s of steps) if (s[2] > longest[2]) longest = s;
      wood.push(longest);
    }
    if (spec.springs) { springs = spec.springs.map(s => ({ ...s })); }
    else {
      // Resorte en el suelo, a la izquierda; desde el nivel 9, otro
      // sobre el escalón más alto que no tenga caja encima.
      if (groundAt(95, 139)) springs.push({ x: 95, y: GROUND_Y - 16, w: 44, h: 16, anim: 0 });
      if (n >= 9) {
        const free = steps.filter(s =>
          !boxes.some(b => b.y === s[1] - 40 && b.x + b.w > s[0] && b.x < s[0] + s[2]));
        const top = free.length ? free[free.length - 1] : null;
        if (top) springs.push({ x: top[0] + top[2] / 2 - 22, y: top[1] - 16, w: 44, h: 16, anim: 0 });
      }
    }
    if (spec.stars) { stars = spec.stars.map(s => ({ ...s })); }
    else {
      // 3 estrellas: sobre el primer escalón, sobre el resorte y
      // sobre la plataforma de la casa, junto a su borde izquierdo.
      const s0 = steps[0];
      if (s0) stars.push({ x: s0[0] + s0[2] / 2 - 12, y: s0[1] - 70, taken: false });
      if (springs.length) stars.push({ x: springs[0].x + 10, y: springs[0].y - 300, taken: false });
      stars.push({ x: house.x - 42, y: house.platY - 70, taken: false });
    }
    if (spec.checkpoints) { checkpoints = spec.checkpoints.map(c => ({ ...c })); }
    else {
      // Punto de control en el suelo antes del botón y, desde el
      // nivel 8, otro sobre el primer escalón.
      if (groundAt(430, 454)) {
        checkpoints.push({ x: 430, y: GROUND_Y - 48, w: 24, h: 48, baseY: GROUND_Y, active: false });
      }
      if (n >= 8 && steps[0]) {
        checkpoints.push({ x: steps[0][0] + steps[0][2] / 2 - 12, y: steps[0][1] - 48, w: 24, h: 48, baseY: steps[0][1], active: false });
      }
    }
  }
  // ---- Objetos nuevos del video (solo normal y adulto) ----
  const rocks = kids ? [] : (spec.rocks || []).map(r => ({ ...r }));
  const enemies = kids ? [] : (spec.enemies || []).map(e => ({ ...e, phase: 0 }));
  const fans = kids ? [] : (spec.fans || []).map(f => ({ ...f }));
  const wheels = kids ? [] : (spec.wheels || []).map(w => ({ ...w }));
  const hazardStars = kids ? [] : (spec.hazardStars || []).map(h => ({ ...h }));
  const planks = (spec.planks || []).map(p => ({ ...p }));
  return {
    spawn: spec.spawn ? { ...spec.spawn } : { x: 70, y: 580 },
    plats, boxes, moving, ceilings, spikes, button, gate,
    slopes, springs, stars, checkpoints, wood,
    rocks, enemies, fans, wheels, hazardStars, planks,
    respawn: null,
    house: { ...house },
    hint: '',
  };
}
// Puerta de la casita de perro: 30px de ancho y 42 de alto, centrada
// en la casita (la casita mide 90px de ancho sobre su plataforma).
function doorRect(lv) {
  return { x: lv.house.x - 15, y: lv.house.platY - 42, w: 30, h: 42 };
}
// Rect (AABB) de una roca gris, a partir de su centro y su radio.
function rockRect(r) {
  return { x: r.x - r.r, y: r.y - r.r, w: r.r * 2, h: r.r * 2 };
}
// Altura de la superficie de una rampa en una posición x (estilo Red
// Ball 4): dir=1 sube hacia la derecha, dir=-1 sube hacia la izquierda.
// `y` es el punto más alto de la rampa y `y + h` el más bajo.
function slopeSurfaceY(s, x) {
  const t = clamp((x - s.x) / s.w, 0, 1);
  return s.dir === 1 ? s.y + s.h * (1 - t) : s.y + s.h * t;
}
// Zona que completa el nivel: la parte baja de la puerta. Así, parado
// ENCIMA de una compuerta cerrada no se completa (hay que cruzarla).
function doorTriggerRect(lv) {
  const d = doorRect(lv);
  return { x: d.x, y: d.y + 30, w: d.w, h: 36 };
}
// Rects sólidos extra: muros de borde del nivel (estilo original: el
// mundo es una caja cerrada), techos bajos y compuerta cerrada (son
// suelo para aterrizar y paredes por los lados/por debajo).
function solidRects() {
  if (!world) return [];
  const list = [
    { x: 0, y: 0, w: WALL, h: H },            // muro izquierdo
    { x: W - WALL, y: 0, w: WALL, h: H },     // muro derecho
    { x: 0, y: 0, w: W, h: WALL },            // muro superior
  ].concat((world.ceilings || []).map(c => ({ x: c[0], y: c[1], w: c[2], h: c[3] })));
  if (world.gate && !world.gate.open) {
    list.push({ x: world.gate.x, y: world.gate.y, w: world.gate.w, h: world.gate.h });
  }
  // Regla del video (Normal y Adulto): las bases/plataformas, las
  // móviles y los postes son SÓLIDOS por abajo, por los lados y por
  // arriba. Flotando, Pou se frena bajo la base y debe rodear su
  // borde; no la atraviesa. En Kids no se añaden: el apuntado sigue
  // libre y ayudado, como hasta ahora.
  if (gameMode !== 'kids') {
    for (const p of world.plats) list.push({ x: p[0], y: p[1], w: p[2], h: p[3] });
    for (const m of world.moving) list.push({ x: m.x, y: m.y, w: m.w, h: m.h });
    for (const p of (world.planks || [])) list.push({ x: p.x, y: p.y, w: p.w, h: p.h });
  }
  return list;
}
// Empuja a Pou fuera de cualquier sólido por el eje de menor
// penetración (desliza bajo la base o contra el borde, sin daño).
// Varias pasadas para esquinas y plataformas móviles que empujan.
function resolveSolids() {
  const solids = solidRects();
  for (let pass = 0; pass < 3; pass++) {
    let hit = false;
    for (const s of solids) {
      if (!intersects(player, s)) continue;
      hit = true;
      const pl = player.x + player.w - s.x, pr = s.x + s.w - player.x;
      const pu = player.y + player.h - s.y, pd = s.y + s.h - player.y;
      const m = Math.min(pl, pr, pu, pd);
      if (m === pl) { player.x = s.x - player.w; if (player.vx > 0) player.vx = 0; }
      else if (m === pr) { player.x = s.x + s.w; if (player.vx < 0) player.vx = 0; }
      else if (m === pu) { player.y = s.y - player.h; if (player.vy > 0) player.vy = 0; player.ground = true; }
      else if (Math.min(pl, pr) <= 12 && player.vy < 0) {
        // Corrección de esquina (skill platformer): si solo roza el
        // borde de la base al subir, se desliza hacia fuera y sigue
        // subiendo en vez de frenarse en seco. Bajo el centro de la
        // base no aplica: ahí Pou se aprieta y debe rodear el borde.
        player.x = pl < pr ? s.x - player.w : s.x + s.w;
      } else {
        player.y = s.y + s.h;
        if (player.vy < 0) player.vy = 0;
        if (floatMode) squashT = Math.max(squashT, 0.8); // se aprieta contra la base
      }
      if (floatMode && (m === pl || m === pr)) squashT = Math.max(squashT, 0.6);
      player.x = clamp(player.x, WALL, W - WALL - player.w);
    }
    if (!hit) break;
  }
}
// Plataformas de apoyo sin asignar arrays nuevos cada frame: la
// lista y los rects de móviles/compuerta se reutilizan (los que
// llaman solo la recorren en el momento, no la guardan).
function allPlats(lv) {
  let cache = lv._allPlats;
  if (!cache) cache = lv._allPlats = { list: [], moving: [], gate: [0, 0, 0, 0] };
  const list = cache.list;
  list.length = 0;
  for (const p of lv.plats) list.push(p);
  for (let i = 0; i < lv.moving.length; i++) {
    const m = lv.moving[i];
    const r = cache.moving[i] || (cache.moving[i] = [0, 0, 0, 0]);
    r[0] = m.x; r[1] = m.y; r[2] = m.w; r[3] = m.h;
    list.push(r);
  }
  for (const c of (lv.ceilings || [])) list.push(c);
  if (lv.gate && !lv.gate.open) {
    const r = cache.gate;
    r[0] = lv.gate.x; r[1] = lv.gate.y; r[2] = lv.gate.w; r[3] = lv.gate.h;
    list.push(r);
  }
  return list;
}

/* ---------- Setup / flujo ---------- */
function setupLevel(idx) {
  level = idx;
  world = buildLevel(idx + 1, gameMode);
  world.boxes = world.boxes.map(b => ({ ...b, vx: 0, vy: 0, ground: false }));
  world.moving = world.moving.map(m => ({ ...m }));
  // Rocas (con velocidad y apoyo, como las cajas), enemigos (fase de
  // patrulla aleatoria) y ruedas (ángulo inicial propio).
  world.rocks = (world.rocks || []).map(r => ({ ...r, vx: 0, vy: 0, ground: false }));
  world.enemies = (world.enemies || []).map(e => ({ ...e, phase: Math.random() * 6.28 }));
  world.wheels = (world.wheels || []).map(w => ({ ...w }));
  // Reintento tras reventar el globo: se reaparece en el último
  // checkpoint del mismo nivel (si lo había); si no, en el inicio.
  const start = (pendingSpawn && pendingSpawn.level === idx)
    ? { x: pendingSpawn.x, y: pendingSpawn.y } : world.spawn;
  pendingSpawn = null;
  player = {
    x: start.x, y: start.y, w: NORMAL_W, h: NORMAL_H,
    vx: 0, vy: 0, ground: false, face: 1, groundPlat: null,
  };
  score = SCORE_START;
  starsCollected = 0;
  squashT = 0; walkPhase = 0;
  coyoteT = 0; jumpBufferT = 0; jumpHeld = false; jumpCutDone = true; trauma = 0;
  celebrating = false; celebrateT = 0;
  floatMode = false;
  leftHeld = rightHeld = false;
  kidsTarget = null;
  kidsPointerId = null;
  particles = [];
  // Modo adulto: aire lleno y primera ráfaga de viento al empezar.
  airLeft = AIR_MAX;
  wind = { dir: Math.random() < 0.5 ? -1 : 1, strength: 0.3 + Math.random() * 0.4, timer: 3 + Math.random() * 3 };
  updateAirHud();
  updateStarHud();
  updateFloatButton();
  $('level-label').textContent = String(idx + 1);
  $('score').textContent = String(score);
  const hint = $('hint-bar');
  if (gameMode !== 'kids' && idx < 8 && world.button && world.gate && !world.hint) {
    world.hint = 'La compuerta solo se queda abierta con peso sobre el botón del mismo color: empuja una caja encima y luego flota a la casa';
  }
  if (gameMode === 'kids' && idx === 0) {
    hint.textContent = '¡Toca la pantalla! Apunta arriba para flotar y abajo para caminar hasta la casa';
  } else if (world.hint) { hint.textContent = world.hint; }
  else hint.textContent = '';
  updateHintVisibility();
  $('pause-status').textContent = 'Nivel ' + (idx + 1) + ' · llega a la casa';
}

/* La barra de instrucciones nunca tapa un menú: se oculta mientras
   haya un overlay abierto (título, historia, niveles, pausa, fin). */
function updateHintVisibility() {
  const hint = $('hint-bar');
  const overlayOpen = state !== 'playing';
  const show = !overlayOpen && !!world && !!world.hint;
  hint.classList.toggle('hidden', !show);
}

const REGRESO_SCREENS = ['selector-screen', 'title-screen', 'story-screen', 'mode-screen',
  'levels-screen', 'complete-screen', 'fail-screen', 'pause-screen'];
function showOnly(id) {
  REGRESO_SCREENS.forEach(s => $(s).classList.toggle('hidden', s !== id));
  if (!id) REGRESO_SCREENS.forEach(s => $(s).classList.add('hidden'));
  // En el selector y en La venganza se ocultan el HUD y los controles
  // de Regreso a casa: son juegos totalmente separados.
  const shell = document.getElementById('game-shell');
  shell.classList.toggle('selector-mode', id === 'selector-screen');
  if (id !== null) shell.classList.remove('venganza-mode');
  // Los ajustes y el emergente del giroscopio son independientes: se cierran al cambiar de pantalla.
  $('gyro-popup').classList.add('hidden');
  $('settings-screen').classList.add('hidden');
  gyroPopupOpen = false;
  settingsOpen = false;
  updateHintVisibility();
}
function showTitle() { state = 'title'; running = false; showOnly('title-screen'); draw(); }
// Selector de juego: siempre al abrir la app. Cada juego tiene sus
// pantallas, su bucle y su guardado, sin mezclarse.
function showSelector() {
  state = 'selector'; running = false;
  leftHeld = rightHeld = false;
  Music.stop();
  showOnly('selector-screen');
  draw();
}
function chooseVenganza() {
  state = 'venganza'; running = false;
  leftHeld = rightHeld = false;
  Music.stop();
  showOnly(null);
  document.getElementById('game-shell').classList.add('venganza-mode');
  lockLandscape();
  if (window.Venganza) window.Venganza.start(showSelector);
}
function showStory() { state = 'story'; showOnly('story-screen'); }
function showMode() { state = 'modeSelect'; running = false; showOnly('mode-screen'); }
function showLevels() {
  state = 'levelSelect'; running = false;
  $('total-score').textContent = String(totalScore);
  updateBestLabels();
  const grid = $('level-grid');
  grid.innerHTML = '';
  for (let i = 0; i < LEVEL_COUNT; i++) {
    const b = document.createElement('button');
    const isUnlocked = i < unlocked;
    const st = levelStarsByLevel[i] || 0;
    b.innerHTML = isUnlocked
      ? '<span class="level-num">' + (i + 1) + '</span><span class="level-stars">' +
        '★'.repeat(st) + '<i>' + '★'.repeat(3 - st) + '</i></span>'
      : '🔒';
    b.className = isUnlocked ? (i + 1 < unlocked ? 'done' : '') : 'locked';
    b.disabled = !isUnlocked;
    b.setAttribute('aria-label', 'Nivel ' + (i + 1) + (isUnlocked ? '' : ' bloqueado'));
    b.addEventListener('click', () => { if (isUnlocked) startLevel(i); });
    grid.appendChild(b);
  }
  showOnly('levels-screen');
}
function startLevel(idx) {
  setupLevel(idx);
  state = 'playing';
  showOnly(null);
  lockLandscape(); // siempre horizontal al empezar cada nivel
  gyroCalibrated = false; // la postura neutra se toma del primer evento de giroscopio del nivel
  applyControlMode();
  running = true;
  stepAcc = 0;
  last = performance.now();
  requestAnimationFrame(loop);
  maybeShowGyroPopup(); // si el giroscopio ya se detectó antes de empezar
}
function pauseGame() {
  if (state !== 'playing') return;
  state = 'paused'; running = false;
  showOnly('pause-screen');
}
function resumeGame() {
  if (state !== 'paused') return;
  state = 'playing';
  showOnly(null);
  running = true;
  stepAcc = 0;
  last = performance.now();
  requestAnimationFrame(loop);
}
function restartLevel() {
  pendingSpawn = null;
  startLevel(level);
  showToast('Nivel reiniciado');
}
function starsFor(s) { return s >= 2000 ? 3 : s >= 1000 ? 2 : 1; }
function completeLevel() {
  running = false;
  state = 'levelComplete';
  completedLevel = level;
  levelStars = starsFor(Math.floor(score));
  levelStarsByLevel[level] = Math.max(levelStarsByLevel[level] || 0, levelStars);
  totalScore += Math.floor(score);
  best = Math.max(best, totalScore);
  unlocked = Math.max(unlocked, Math.min(LEVEL_COUNT, level + 2));
  saveProgress();
  updateBestLabels();
  $('level-score').textContent = String(Math.floor(score));
  $('complete-total-score').textContent = String(totalScore);
  const starsEl = $('stars');
  starsEl.innerHTML = '';
  for (let i = 0; i < 3; i++) {
    const s = document.createElement('span');
    s.textContent = '★';
    // Las estrellas caen/brillan al aparecer, como en el original.
    s.className = (i < levelStars ? 'on ' : '') + 'pop';
    starsEl.appendChild(s);
  }
  drawCompletePou(); // cara grande de Pou a la izquierda (estilo original)
  $('complete-next-btn').style.visibility = level >= LEVEL_COUNT - 1 ? 'hidden' : 'visible';
  showOnly('complete-screen');
  Music.jingle();
}

// Cara grande de Pou en la pantalla LEVEL COPLETE (estilo original:
// la cara ocupa la izquierda de la pantalla). Se dibuja en el canvas
// pequeño #complete-pou cuando se completa el nivel.
function drawCompletePou() {
  const c = $('complete-pou');
  if (!c) return;
  const c2 = c.getContext('2d');
  if (!c2) return;
  const W2 = c.width, H2 = c.height;
  c2.clearRect(0, 0, W2, H2);
  c2.save();
  c2.translate(W2 / 2, H2 / 2 + 6);
  const sc = Math.min(W2, H2) / 86;
  c2.scale(sc, sc);
  // Cuerpo: pera redondeada (mismo dibujo que en el juego, en grande).
  const g = c2.createLinearGradient(0, -32, 0, 32);
  g.addColorStop(0, '#f2c79b'); g.addColorStop(0.55, '#eab887'); g.addColorStop(1, '#dd9f66');
  c2.fillStyle = g; c2.strokeStyle = '#c98d55'; c2.lineWidth = 2;
  c2.beginPath();
  c2.moveTo(0, -32);
  c2.bezierCurveTo(14, -32, 24, -18, 27, -2);
  c2.bezierCurveTo(29, 14, 24, 28, 12, 31);
  c2.quadraticCurveTo(0, 33, -12, 31);
  c2.bezierCurveTo(-24, 28, -29, 14, -27, -2);
  c2.bezierCurveTo(-24, -18, -14, -32, 0, -32);
  c2.closePath(); c2.fill(); c2.stroke();
  // Brillo suave arriba a la izquierda.
  c2.globalAlpha = 0.20; c2.fillStyle = '#fff';
  c2.beginPath(); c2.ellipse(-12, -14, 6, 12, -0.25, 0, Math.PI * 2); c2.fill();
  c2.globalAlpha = 1;
  // Ojos enormes mirando arriba a la derecha.
  const eye = (ex) => {
    c2.fillStyle = '#fff'; c2.strokeStyle = '#191919'; c2.lineWidth = 2.5;
    c2.beginPath(); c2.arc(ex, -20, 11.5, 0, Math.PI * 2); c2.fill(); c2.stroke();
    c2.fillStyle = '#111';
    c2.beginPath(); c2.arc(ex + 3, -22, 6.5, 0, Math.PI * 2); c2.fill();
    c2.fillStyle = '#fff';
    c2.beginPath(); c2.arc(ex + 1, -25, 2.2, 0, Math.PI * 2); c2.fill();
  };
  eye(-11); eye(11);
  // Boca grande abierta.
  c2.fillStyle = '#7e2f1c'; c2.strokeStyle = '#5e1f10'; c2.lineWidth = 2;
  c2.beginPath(); c2.ellipse(0, 3, 11, 8.5, -0.08, 0, Math.PI * 2); c2.fill(); c2.stroke();
  c2.restore();
}

/* ---------- Física ---------- */
function doJump() {
  player.vy = JUMP_VY; player.ground = false; player.groundPlat = null;
  coyoteT = 0; jumpBufferT = 0; jumpCutDone = false;
  Music.sfx('jump');
  emitDust(player.x + player.w / 2, player.y + player.h, 5, 90);
}
function jump() {
  if (state !== 'playing' || !running || floatMode) return;
  jumpHeld = true;
  // En el suelo o dentro de la gracia tras el borde: salta ya. En el
  // aire: guarda la pulsación y salta en cuanto aterrice (buffer).
  if (player.ground || coyoteT > 0) doJump();
  else jumpBufferT = JUMP_BUFFER_TIME;
}
function releaseJump() {
  jumpHeld = false;
  // Altura variable: soltar pronto recorta la subida (salto corto).
  if (!jumpCutDone && player && !floatMode && player.vy < 0) {
    player.vy *= JUMP_CUT;
    jumpCutDone = true;
  }
}
// Gravedad de Pou: caída algo más rápida y cima suave si se mantiene
// el salto (apex hang). La altura máxima del salto no cambia.
function gravityStep(dt) {
  let g = GRAVITY;
  if (player.vy > 0) g *= FALL_GRAVITY_MULT;
  else if (jumpHeld && Math.abs(player.vy) < 110) g *= APEX_HANG_MULT;
  player.vy = Math.min(player.vy + g * dt, 760);
}
/* ---------- Tamaño de Pou según la forma (límite del globo) ---------- */
// Al inflarse como globo (modos normal y adulto) Pou crece de 40x52
// a 54x68 en normal y a 60x76 en adulto, con la parte de abajo fija
// (no se hunde en el suelo). En Kids no hay límite de tamaño.
function balloonSize() {
  return gameMode === 'adult' ? { w: ADULT_BALLOON_W, h: ADULT_BALLOON_H }
    : { w: BALLOON_W, h: BALLOON_H };
}
function applyPlayerSize() {
  if (!player) return;
  const bottom = player.y + player.h;
  const cx = player.x + player.w / 2;
  const bs = balloonSize();
  const w = (floatMode && gameMode !== 'kids') ? bs.w : NORMAL_W;
  const h = (floatMode && gameMode !== 'kids') ? bs.h : NORMAL_H;
  player.w = w; player.h = h;
  player.x = clamp(cx - w / 2, WALL, W - WALL - w);
  player.y = bottom - h;
}
// ¿Cabe el globo donde está Pou? (sin sólidos encima al inflarse).
function canBalloon() {
  if (gameMode === 'kids') return true; // en Kids no hay límite de tamaño
  const bs = balloonSize();
  const bottom = player.y + player.h;
  const r = {
    x: player.x + player.w / 2 - bs.w / 2,
    y: bottom - bs.h, w: bs.w, h: bs.h,
  };
  return !solidRects().some(s => intersects(r, s));
}
function setFloat(on) {
  if (state !== 'playing' || !running) return;
  if (on && gameMode === 'adult' && airLeft <= 0.05) {
    showToast('¡Sin aire! Toca el suelo para recargar');
    return;
  }
  if (on && !canBalloon()) {
    showToast('¡No cabe el globo aquí! Vuelve a tu forma normal');
    return;
  }
  if (!on && floatMode) deflateT = 1; // disco plano breve al desinflarse
  floatMode = !!on;
  if (floatMode) { jumpBufferT = 0; coyoteT = 0; }
  applyPlayerSize();
  if (floatMode) { player.vy = FLOAT_RISE; }
  else if (player.vy < 0) { player.vy = 0; }
  updateFloatButton();
}
function toggleFloat() { setFloat(!floatMode); }
/* Globo reventado por un pincho: nivel fallido (modos normal y adulto).
   El reintento vuelve a empezar en el último checkpoint tocado. */
function burstBalloon() {
  Music.sfx('burst');
  addTrauma(0.5);
  jumpBufferT = 0; coyoteT = 0;
  pendingSpawn = (world && world.respawn) ? { ...world.respawn, level } : null;
  running = false;
  state = 'failed';
  floatMode = false;
  applyPlayerSize();
  updateFloatButton();
  showOnly('fail-screen');
}
function updateFloatButton() {
  const b = $('float-btn');
  b.classList.toggle('on', floatMode);
  b.setAttribute('aria-pressed', String(floatMode));
}
// Contador de estrellas coleccionables (★ n/3): solo en normal y adulto,
// que son los modos con estrellas en el nivel.
function updateStarHud() {
  const wrap = $('star-wrap');
  if (!wrap) return;
  const show = gameMode !== 'kids' && !!world && (world.stars || []).length > 0;
  wrap.classList.toggle('hidden', !show);
  const count = $('star-count');
  if (count) count.textContent = String(starsCollected);
}
function updateBestLabels() {
  document.querySelectorAll('.best-label').forEach(el => { el.textContent = String(best); });
}
function respawn() {
  // Se reaparece en el último checkpoint tocado (si lo hay) o en el
  // inicio del nivel.
  const sp = (world && world.respawn) || world.spawn;
  player.x = sp.x; player.y = sp.y;
  player.vx = 0; player.vy = 0;
  jumpBufferT = 0; coyoteT = 0;
  addTrauma(0.28);
  setFloat(false);
  score = Math.max(0, score - FALL_PENALTY);
  showToast('¡Pou cayó! Vuelve a intentarlo (−' + FALL_PENALTY + ')');
}
function emitParticle() {
  particles.push({
    x: player.x + player.w / 2 + (Math.random() - 0.5) * 20,
    y: player.y + player.h,
    vx: (Math.random() - 0.5) * 40, vy: 40 + Math.random() * 60,
    life: 0.5 + Math.random() * 0.4, max: 0.9, size: 2 + Math.random() * 3,
  });
  if (particles.length > 60) particles.shift();
}
function update(dt) {
  frame++;
  elapsed += dt;
  timePlayed += dt;
  const decay = gameMode === 'adult' ? SCORE_DECAY_ADULT : SCORE_DECAY;
  // Durante la celebración de Kids el score no baja.
  if (!celebrating) score = Math.max(0, score - decay * dt);
  const shownScore = Math.floor(score);
  if (shownScore !== lastScoreShown) {
    lastScoreShown = shownScore;
    if (!scoreEl) scoreEl = $('score');
    if (scoreEl) scoreEl.textContent = String(shownScore);
  }
  coyoteT = Math.max(0, coyoteT - dt);
  jumpBufferT = Math.max(0, jumpBufferT - dt);
  trauma = Math.max(0, trauma - dt * 1.6);
  // La animación de aterrizaje (Kids) se va suavizando.
  squashT = Math.max(0, squashT - dt * 4);
  deflateT = Math.max(0, deflateT - dt * 3.5);
  if (celebrating) celebrateT += dt;

  // Modo adulto: el viento cambia cada 3-6 s (dirección e intensidad).
  if (gameMode === 'adult') {
    wind.timer -= dt;
    if (wind.timer <= 0) {
      wind.dir = Math.random() < 0.5 ? -1 : 1;
      wind.strength = 0.3 + Math.random() * 0.4; // 0.3-0.7: empuja sin anular el control (máx. ~49 px/s)
      wind.timer = 3 + Math.random() * 3;
    }
    // El aire se gasta flotando y se recarga en el suelo.
    if (floatMode) {
      airLeft -= dt;
      if (airLeft <= 0) {
        airLeft = 0;
        setFloat(false);
        showToast('¡Sin aire! Pou se desinfló');
      }
    } else if (player.ground) {
      airLeft = Math.min(AIR_MAX, airLeft + dt * 2);
    }
    if (frame % 6 === 0) updateAirHud();
  }

  // Plataformas móviles: oscilan y arrastran a Pou si está encima.
  // Verticales (baseY/amp) u horizontales (axis 'x', baseX/ampX).
  for (const m of world.moving) {
    if (m.axis === 'x') {
      const prevX = m.x;
      m.x = m.baseX + Math.sin(elapsed * m.speed) * (m.ampX || 60);
      if (player.groundPlat === m) player.x += m.x - prevX;
    } else {
      const prevY = m.y;
      m.y = m.baseY + Math.sin(elapsed * m.speed) * m.amp;
      if (player.groundPlat === m) player.y += m.y - prevY;
    }
  }
  // Resortes: la compresión se va soltando.
  for (const sp of (world.springs || [])) sp.anim = Math.max(0, (sp.anim || 0) - dt * 3);
  // Enemigos: patrullan de un lado a otro (seno) sobre su zona.
  for (const e of world.enemies) {
    e.phase += dt * e.speed;
    e.x = e.baseX + Math.sin(e.phase) * e.range;
    e.face = Math.cos(e.phase) >= 0 ? 1 : -1; // hacia donde patrulla el jabalí
  }
  // Ruedas de madera: giran despacio; si Pou está encima, gira con
  // ellas (se conserva su posición a lo largo del tablón y se apoya
  // sobre su superficie). Si se sale por un extremo, se cae.
  for (const w of world.wheels) {
    w.angle += w.speed * dt;
    if (player.groundPlat === w) {
      const pcx = player.x + player.w / 2, pcy = player.y + player.h / 2;
      const dx = pcx - w.cx, dy = pcy - w.cy;
      const cos = Math.cos(w.angle), sin = Math.sin(w.angle);
      const lx = dx * cos + dy * sin;
      if (Math.abs(lx) > w.len / 2) {
        player.groundPlat = null; player.ground = false;
      } else {
        const ly = -(7 + player.h / 2);
        const nx = w.cx + lx * cos - ly * sin;
        const ny = w.cy + lx * sin + ly * cos;
        player.x = clamp(nx - player.w / 2, WALL, W - WALL - player.w);
        player.y = ny - player.h / 2;
      }
    }
  }

  // Dirección horizontal: botones/teclado, joystick por arrastre,
  // o inclinación si el modo es giroscopio. Prioridad: botones/teclado,
  // luego joystick, y el giroscopio solo si no se usa nada más.
  let dirX = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
  if (dirX === 0 && controlScheme === 'drag') dirX = applyDeadzone(joyX);
  if (dirX === 0 && gyroActive()) dirX = applyDeadzone(tiltX);
  // --- Modo Kids por apuntado: el dedo manda sobre todo lo demás. ---
  const kidsPointing = gameMode === 'kids' && !!kidsTarget && !celebrating;
  if (celebrating) {
    // Celebración al llegar a casa: sin entrada; la física (salto y
    // gravedad) sigue para el rebote alegre.
    player.vx = 0;
    gravityStep(dt);
  } else if (kidsPointing) {
    const pcx = player.x + player.w / 2, pcy = player.y + player.h / 2;
    const dx = kidsTarget.x - pcx, dy = kidsTarget.y - pcy;
    if (kidsTarget.y < pcy - 16) {
      // Punto alto: flotar automáticamente hacia el punto.
      if (!floatMode) { floatMode = true; applyPlayerSize(); updateFloatButton(); }
      dirX = clamp(dx / 60, -1, 1);
      player.vx = dirX * FLOAT_SPEED;              // directo, sin inercia
      player.vy = clamp(dy / 60, -1, 1) * 200;     // hacia el punto
      if (Math.abs(dy) < 12) player.vy = FLOAT_RISE;
      if (frame % 4 === 0) emitParticle();
    } else {
      // Punto bajo: caminar por el suelo hacia el punto, sin flotar.
      if (floatMode) { floatMode = false; applyPlayerSize(); updateFloatButton(); }
      dirX = Math.abs(dx) > 8 ? clamp(dx / 60, -1, 1) : 0;
      player.vx = dirX * WALK_SPEED;
      gravityStep(dt);
    }
    if (dirX !== 0) player.face = dirX < 0 ? -1 : 1;
  } else if (floatMode) {
    // En el aire (modos normal y adulto) el movimiento tiene inercia
    // y es más lento: vx se acerca al objetivo poco a poco (lerp
    // dt*3.5). En adulto es aún más lento (130 px/s) y el viento
    // empuja a Pou (solo flotando; en el suelo no afecta).
    const airSpeed = gameMode === 'adult' ? FLOAT_SPEED_ADULT : FLOAT_SPEED_AIR;
    const windPush = gameMode === 'adult' ? wind.dir * wind.strength * 70 : 0;
    const targetVx = dirX * airSpeed + windPush;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * 3.5);
    // Flotando con giroscopio: inclinar hacia adelante sube más rápido,
    // hacia atrás baja. Sin giroscopio, subida continua como en el original.
    // En adulto la subida base es más rápida (-120) para que el aire alcance.
    const riseBase = gameMode === 'adult' ? FLOAT_RISE_ADULT : FLOAT_RISE;
    player.vy = gyroActive()
      ? clamp(riseBase + tiltY * 180, -260, 220)
      : riseBase;                           // subida continua
    if (frame % 4 === 0) emitParticle();
    if (dirX !== 0) player.face = dirX < 0 ? -1 : 1;
  } else {
    // Aceleración y fricción: Pou arranca y frena en ~0.08 s en vez de
    // cambiar de velocidad de golpe; en el aire el control es más suave.
    const targetVx = dirX * WALK_SPEED;
    const rate = (dirX !== 0 ? GROUND_ACCEL : GROUND_FRICTION) *
      (player.ground ? 1 : 0.65) * dt;
    player.vx += clamp(targetVx - player.vx, -rate, rate);
    if (Math.abs(player.vx) < 2 && dirX === 0) player.vx = 0;
    gravityStep(dt);
    if (dirX !== 0) player.face = dirX < 0 ? -1 : 1;
    if (player.ground && Math.abs(player.vx) > 150 && frame % 14 === 0) {
      emitDust(player.x + player.w / 2 - player.face * 14, player.y + player.h, 1, 40);
    }
  }
  // Fase del paso (Kids): avanza al caminar, para el squash & stretch.
  if (gameMode === 'kids' && player.ground && Math.abs(player.vx) > 20) {
    walkPhase += Math.abs(player.vx) * dt * 0.055;
  }
  // Ventiladores azules: la columna de aire sopla a Pou hacia arriba
  // mientras esté encima (también en forma normal, sin gastar aire).
  for (const f of world.fans) {
    const pcx = player.x + player.w / 2;
    if (pcx >= f.x - 8 && pcx <= f.x + f.w + 8 &&
        player.y + player.h > f.y - FAN_RANGE && player.y < f.y + f.h) {
      player.vy = Math.min(player.vy, FAN_LIFT);
      if (frame % 5 === 0) {
        particles.push({
          x: f.x + f.w / 2 + (Math.random() - 0.5) * 30,
          y: f.y - 6 - Math.random() * 30,
          vx: (Math.random() - 0.5) * 30, vy: -120 - Math.random() * 60,
          life: 0.4, max: 0.4, size: 2 + Math.random() * 2,
        });
      }
    }
  }

  // Integración horizontal + bloqueo lateral simple en cajas.
  const prevX = player.x;
  player.x += player.vx * dt;
  player.x = clamp(player.x, WALL, W - WALL - player.w);
  for (const b of world.boxes) {
    if (!intersects(player, b)) continue;
    if (b.hanging) {
      // Caja colgando de una cuerda: no se empuja; es sólida por el lado.
      if (player.y + player.h - b.y > 10) player.x = prevX;
      continue;
    }
    if (floatMode && gameMode !== 'kids') {
      // Sin peso: el globo NO empuja la caja; la caja es sólida por el lado.
      if (player.y + player.h - b.y > 14) player.x = prevX;
      continue;
    }
    // Empuja la caja horizontalmente (como obstáculo/plataforma baja).
    if (player.vx !== 0) {
      const push = player.vx * dt;
      const oldBx = b.x;
      b.x = clamp(b.x + push, WALL, W - WALL - b.w);
      // Si la caja no pudo moverse (pared), Pou no la atraviesa.
      if (b.x === oldBx) player.x = prevX;
      else if (player.x + player.w > b.x && player.x < b.x + b.w) {
        player.x = player.vx > 0 ? b.x - player.w : b.x + b.w;
      }
    } else if (player.y + player.h - b.y > 10) {
      player.x = prevX;
    }
  }

  // Rocas: se empujan como las cajas (pero el globo no las mueve:
  // la roca es sólida por el lado para el globo).
  for (const r of world.rocks) {
    const rr = rockRect(r);
    if (!intersects(player, rr)) continue;
    if (floatMode && gameMode !== 'kids') {
      if (player.y + player.h - rr.y > 14) player.x = prevX;
      continue;
    }
    if (player.vx !== 0) {
      const oldRx = r.x;
      r.x = clamp(r.x + player.vx * dt, WALL + r.r, W - WALL - r.r);
      const nr = rockRect(r);
      if (r.x === oldRx) player.x = prevX;
      else if (player.x + player.w > nr.x && player.x < nr.x + nr.w) {
        player.x = player.vx > 0 ? nr.x - player.w : nr.x + nr.w;
      }
    } else if (player.y + player.h - rr.y > 10) {
      player.x = prevX;
    }
  }

  // Rampas: no se atraviesa la colina por el lado alto. Si Pou está
  // dentro de la colina (por debajo de su superficie), el globo se
  // desliza por encima y a pie no la atraviesa (vuelve atrás).
  for (const s of (world.slopes || [])) {
    if (!intersects(player, { x: s.x, y: s.y, w: s.w, h: s.h })) continue;
    const surfY = slopeSurfaceY(s, player.x + player.w / 2);
    if (player.y + player.h - surfY > 24) {
      if (floatMode) player.y = surfY - player.h;
      else player.x = prevX;
    }
  }

  // Integración vertical + aterrizaje por arriba en plataformas y cajas.
  const prevBottom = player.y + player.h;
  const fallSpeed = player.vy;
  player.y += player.vy * dt;
  const wasGround = player.ground;
  player.ground = false;
  player.groundPlat = null;
  if (player.vy >= 0) {
    // Rampas (primero: son la superficie más alta en su zona).
    for (const s of (world.slopes || [])) {
      const surfY = slopeSurfaceY(s, player.x + player.w / 2);
      const cx = player.x + player.w / 2;
      if (cx >= s.x - 4 && cx <= s.x + s.w + 4 &&
          player.y + player.h >= surfY - 2 && prevBottom <= surfY + 24) {
        player.y = surfY - player.h; player.vy = 0; player.ground = true;
        player.groundPlat = null;
        break;
      }
    }
    // Resortes: al caer o pisar encima, Pou sale impulsado hacia arriba.
    if (!player.ground) {
      for (const sp of (world.springs || [])) {
        if (intersects(player, sp) && prevBottom <= sp.y + 20) {
          player.y = sp.y - player.h; player.vy = SPRING_VY;
          player.ground = false; sp.anim = 1;
          break;
        }
      }
    }
    // Ruedas: aterrizar sobre el tablón que gira (su superficie es la
    // línea del tablón en su ángulo actual).
    if (!player.ground) {
      for (const w of world.wheels) {
        const cos = Math.cos(w.angle), sin = Math.sin(w.angle);
        const pcx = player.x + player.w / 2;
        const dx = pcx - w.cx, dy = (player.y + player.h / 2) - w.cy;
        const lx = dx * cos + dy * sin;
        const surfY = w.cy + lx * sin - 7 * cos;
        if (Math.abs(lx) <= w.len / 2 + 6 &&
            player.y + player.h >= surfY - 2 && prevBottom <= surfY + 12) {
          const nly = -(7 + player.h / 2);
          const nx = w.cx + lx * cos - nly * sin;
          const ny = w.cy + lx * sin + nly * cos;
          player.x = clamp(nx - player.w / 2, WALL, W - WALL - player.w);
          player.y = ny - player.h / 2;
          player.vy = 0; player.ground = true; player.groundPlat = w;
          break;
        }
      }
    }
    if (!player.ground) {
      for (const p of allPlats(world)) {
        const r = { x: p[0], y: p[1], w: p[2], h: p[3] };
        if (intersects(player, r) && prevBottom <= r.y + 12) {
          player.y = r.y - player.h; player.vy = 0; player.ground = true;
          player.groundPlat = world.moving.find(m => m.x === p[0] && m.y === p[1]) || null;
          break;
        }
      }
    }
    if (!player.ground) {
      for (const b of world.boxes) {
        if (intersects(player, b) && prevBottom <= b.y + 12) {
          player.y = b.y - player.h; player.vy = 0; player.ground = true; break;
        }
      }
    }
    if (!player.ground) {
      for (const r of world.rocks) {
        const rr = rockRect(r);
        if (intersects(player, rr) && prevBottom <= rr.y + 12) {
          player.y = rr.y - player.h; player.vy = 0; player.ground = true; break;
        }
      }
    }
  }
  if (!floatMode && player.ground && !wasGround) {
    // Aterrizaje: Pou se aplasta un instante (squash; más marcado en
    // Kids) y, si está celebrando, vuelve a saltar de alegría.
    squashT = gameMode === 'kids' ? 1 : Math.max(squashT, 0.55);
    if (fallSpeed > 300) {
      emitDust(player.x + player.w / 2, player.y + player.h,
        fallSpeed > 520 ? 9 : 5, 150);
      Music.sfx('land');
      if (fallSpeed > 560) addTrauma(0.16);
    }
    if (celebrating) {
      player.vy = -380; player.ground = false; player.groundPlat = null;
    }
  }

  // Buffer de salto: la pulsación guardada salta al aterrizar.
  if (jumpBufferT > 0 && player.ground && !floatMode && !celebrating) doJump();

  // Gravedad y apoyo de las cajas (las colgantes no caen).
  for (const b of world.boxes) {
    if (b.hanging) continue;
    b.vy = Math.min((b.vy || 0) + GRAVITY * dt, 700);
    const bPrevBottom = b.y + b.h;
    b.y += b.vy * dt;
    b.ground = false;
    if (b.vy >= 0) {
      for (const p of allPlats(world)) {
        const r = { x: p[0], y: p[1], w: p[2], h: p[3] };
        if (intersects(b, r) && bPrevBottom <= r.y + 10) { b.y = r.y - b.h; b.vy = 0; b.ground = true; break; }
      }
    }
    b.x = clamp(b.x, WALL, W - WALL - b.w);
  }

  // Gravedad y apoyo de las rocas (ruedan y se apoyan en plataformas).
  for (const r of world.rocks) {
    r.vy = Math.min((r.vy || 0) + GRAVITY * dt, 700);
    const rPrevBottom = r.y + r.r;
    r.y += r.vy * dt;
    r.ground = false;
    if (r.vy >= 0) {
      for (const p of allPlats(world)) {
        const pr = { x: p[0], y: p[1], w: p[2], h: p[3] };
        if (intersects(rockRect(r), pr) && rPrevBottom <= pr.y + 10) {
          r.y = pr.y - r.r; r.vy = 0; r.ground = true; break;
        }
      }
    }
    r.x = clamp(r.x, WALL + r.r, W - WALL - r.r);
  }

  for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
  let alive = 0;
  for (let i = 0; i < particles.length; i++) {
    if (particles[i].life > 0) particles[alive++] = particles[i];
  }
  particles.length = alive;

  // Sólidos: muros, techos, compuerta cerrada y, en Normal/Adulto,
  // todas las bases/plataformas y postes. Flotando no se atraviesa
  // ninguna base: Pou se frena, desliza y rodea el borde (regla del
  // video). En Kids las bases no bloquean el apuntado.
  resolveSolids();
  if (player.ground && player.vy >= 0 && !floatMode) coyoteT = COYOTE_TIME;
  // Cajas y rocas también son sólidas por debajo para el globo (y al
  // saltar): no se atraviesan desde abajo en Normal/Adulto.
  if (gameMode !== 'kids' && player.vy < 0) {
    const undersides = world.boxes.concat(world.rocks.map(r => rockRect(r)));
    for (const b of undersides) {
      if (!intersects(player, b)) continue;
      if (player.y < b.y + b.h && player.y + player.h > b.y + b.h - 6) {
        player.y = b.y + b.h; player.vy = 0;
        if (floatMode) squashT = Math.max(squashT, 0.8);
      }
    }
  }

  // Estrellas coleccionables (normal y adulto): +150 al score y
  // contador en el HUD. Se recogen al tocarlas (zona un poco amplia).
  for (const st of (world.stars || [])) {
    if (st.taken) continue;
    const r = { x: st.x - 6, y: st.y - 6, w: 36, h: 36 };
    if (intersects(player, r)) {
      st.taken = true;
      starsCollected++;
      score += STAR_BONUS;
      Music.sfx('star');
      updateStarHud();
      showToast('¡Estrella! +' + STAR_BONUS);
      for (let i = 0; i < 8; i++) {
        particles.push({
          x: st.x + 12, y: st.y + 12,
          vx: (Math.random() - 0.5) * 160, vy: -40 - Math.random() * 120,
          life: 0.5 + Math.random() * 0.3, max: 0.8, size: 2 + Math.random() * 3,
        });
      }
    }
  }

  // Puntos de control (banderas): al tocar una, el reaparecer pasa a
  // ser ahí en vez del inicio del nivel.
  for (const cp of (world.checkpoints || [])) {
    if (cp.active) continue;
    const zone = { x: cp.x - 8, y: cp.y, w: cp.w + 16, h: cp.h };
    if (intersects(player, zone)) {
      cp.active = true;
      for (let i = 0; i < 10 && !REDUCED_MOTION; i++) {
        particles.push({
          x: cp.x + cp.w / 2, y: cp.y + 10,
          vx: (Math.random() - 0.5) * 150, vy: -60 - Math.random() * 110,
          life: 0.5 + Math.random() * 0.3, max: 0.8, size: 2 + Math.random() * 3,
          color: '#8fd07e',
        });
      }
      world.respawn = { x: cp.x + cp.w / 2 - NORMAL_W / 2, y: cp.baseY - NORMAL_H };
      Music.sfx('checkpoint');
      showToast('¡Punto de control!');
    }
  }

  // Botón y compuerta del mismo color (regla del video, Normal y
  // Adulto): la compuerta SOLO permanece abierta mientras el botón
  // está presionado. Lo presiona Pou en forma normal, una caja, una
  // roca o el jabalí al pasar por encima. El globo no pesa: hay que
  // dejar un peso sobre el botón y luego volar a la casa. Si el peso
  // se quita, la compuerta se cierra (con aviso la primera vez).
  if (world.button && world.gate) {
    const b = world.button;
    const zone = { x: b.x - 4, y: b.y - 14, w: b.w + 8, h: 16 };
    const weightZone = { x: b.x, y: b.y - 10, w: b.w, h: 12 };
    const byBox = world.boxes.some(bx => !bx.hanging && intersects(bx, weightZone));
    const byRock = world.rocks.some(rk => intersects(rockRect(rk), weightZone));
    const byBoar = world.enemies.some(e => intersects(e, weightZone));
    const byPou = !floatMode && intersects(player, zone);
    const pressed = byPou || byBox || byRock || byBoar;
    if (pressed && !b.pressed) {
      Music.sfx('button');
      for (let i = 0; i < 8 && !REDUCED_MOTION; i++) {
        particles.push({
          x: world.gate.x + world.gate.w / 2, y: world.gate.y + world.gate.h / 2,
          vx: (Math.random() - 0.5) * 130, vy: -50 - Math.random() * 100,
          life: 0.45 + Math.random() * 0.3, max: 0.75, size: 2 + Math.random() * 3,
          color: '#ffd77c',
        });
      }
      showToast(byPou && !byBox && !byRock && !byBoar
        ? '¡Compuerta abierta! Deja una caja sobre el botón para que no se cierre'
        : '¡Compuerta abierta!');
    }
    if (!pressed && b.pressed && !world.gate.warned) {
      world.gate.warned = true;
      showToast('La compuerta se cerró: deja un peso sobre el botón');
    }
    b.pressed = pressed;
    world.gate.open = pressed;
    world.gate.openT = clamp((world.gate.openT || 0) + (pressed ? dt * 4 : -dt * 4), 0, 1);
  }

  // Pinchos (modos normal y adulto): el globo se revienta; Pou
  // normal solo reaparece en el spawn, sin perder el nivel.
  if (gameMode !== 'kids') {
    for (const s of (world.spikes || [])) {
      if (!intersects(player, s)) continue;
      if (floatMode) { burstBalloon(); return; }
      respawn(); return;
    }
  }

  // Enemigo naranja con pinchos (modos normal y adulto): tocarlo en
  // forma normal hace reaparecer a Pou; si lo toca el globo, revienta.
  if (gameMode !== 'kids') {
    for (const e of world.enemies) {
      if (!intersects(player, e)) continue;
      if (floatMode) { burstBalloon(); return; }
      respawn(); return;
    }
  }

  // Estrellas marrones/blancas con pinchos: peligro estático, igual
  // que un pincho.
  if (gameMode !== 'kids') {
    for (const hs of world.hazardStars) {
      const r = { x: hs.x - hs.r, y: hs.y - hs.r, w: hs.r * 2, h: hs.r * 2 };
      if (!intersects(player, r)) continue;
      if (floatMode) { burstBalloon(); return; }
      respawn(); return;
    }
  }

  // Caída fuera del mundo: reaparece en el spawn, sin perder el nivel.
  if (player.y > H + 120) { respawn(); return; }

  // Puerta: al cruzar su parte baja, nivel completado. En modo normal,
  // si hay compuerta, debe estar abierta; en Kids nunca hay compuerta.
  // En Kids, antes de completar, Pou celebra: salta y gira de alegría
  // durante ~1 s y luego se muestra la pantalla de nivel completado.
  if (intersects(player, doorTriggerRect(world)) && (!world.gate || world.gate.open)) {
    if (gameMode === 'kids' && !celebrating) {
      celebrating = true; celebrateT = 0;
      if (floatMode) setFloat(false); // celebrar en forma normal
      player.vy = -420; player.ground = false; player.groundPlat = null;
      return;
    }
    if (!celebrating) { completeLevel(); return; }
  }
  if (celebrating && celebrateT >= 1.1) {
    celebrating = false;
    completeLevel(); return;
  }
}
// Paso fijo con acumulador: la física avanza siempre en pasos de
// 1/60 s, igual en pantallas de 60, 90 o 120 Hz y sin depender del
// dt variable del frame. Si un frame tarda mucho se hacen como
// máximo MAX_STEPS pasos (cámara lenta breve, sin espiral de muerte).
function advance(frameDt) {
  stepAcc += Math.min(Math.max(frameDt, 0), MAX_STEPS * FIXED_DT);
  let steps = 0;
  while (stepAcc >= FIXED_DT && steps < MAX_STEPS && running) {
    update(FIXED_DT);
    stepAcc -= FIXED_DT;
    steps++;
  }
  if (!running) stepAcc = 0;
  return steps;
}
function loop(t) {
  if (!running) return;
  const frameDt = (t - last) / 1000;
  last = t;
  advance(frameDt);
  draw();
  if (running) requestAnimationFrame(loop);
}

/* ---------- Dibujo (todo por código) ---------- */
/* Fondo a lo ancho de TODO el canvas: sin franjas negras. El cielo usa
   el mismo degradado alineado con el área de juego, y el suelo y los
   árboles se extienden a los lados del mundo (960x720 centrado). */
function drawFullBackground(cw, ch, scale, ox, oy) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createLinearGradient(0, oy, 0, oy + H * scale);
  g.addColorStop(0, '#1f9bf0'); g.addColorStop(0.6, '#5ec4f7'); g.addColorStop(1, '#a8e6ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  const gy = oy + GROUND_Y * scale;
  // Sol con rayos (arriba a la derecha)
  const sx = cw - 90, sy = 70;
  ctx.strokeStyle = 'rgba(255,214,64,0.85)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + elapsed * 0.05;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * 42, sy + Math.sin(a) * 42);
    ctx.lineTo(sx + Math.cos(a) * 56, sy + Math.sin(a) * 56);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.arc(sx - 8, sy - 8, 22, 0, 7); ctx.fill();
  // Nubes con más detalle (nube grande + nubecitas)
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 8; i++) {
    const x = ((i * 173 + 60 - elapsed * 6) % (cw + 220) + cw + 220) % (cw + 220) - 110;
    const y = 50 + (i % 3) * 50;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, 7); ctx.arc(x + 30, y - 10, 34, 0, 7); ctx.arc(x + 64, y, 24, 0, 7);
    ctx.arc(x + 14, y + 8, 18, 0, 7); ctx.arc(x + 48, y + 8, 16, 0, 7);
    ctx.fill();
  }
  // Mariposas animadas (2, vuelan despacio por el cielo)
  const butterflyCols = ['#ff9f1c', '#ff6b9d'];
  for (let i = 0; i < 2; i++) {
    const bx = ((elapsed * 24 + i * 420) % (cw + 120) + cw + 120) % (cw + 120) - 60;
    const by = 110 + i * 70 + Math.sin(elapsed * 2 + i * 2) * 12;
    const flap = 0.45 + 0.55 * Math.abs(Math.sin(elapsed * 10 + i));
    ctx.fillStyle = butterflyCols[i];
    ctx.beginPath(); ctx.ellipse(bx - 6 * flap, by, 7 * flap, 5, -0.4, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(bx + 6 * flap, by, 7 * flap, 5, 0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by - 5); ctx.lineTo(bx, by + 5); ctx.stroke();
  }
  // Colinas verdes al fondo
  ctx.fillStyle = '#7cc96a';
  for (let i = 0; i < 4; i++) {
    const hx = (((i * 340 - elapsed * 4) % (cw + 420)) + cw + 420) % (cw + 420) - 210;
    ctx.beginPath(); ctx.arc(hx, gy, 170 * scale + 60, Math.PI, 0); ctx.fill();
  }
  ctx.fillStyle = '#93d67f';
  for (let i = 0; i < 3; i++) {
    const hx = (((i * 430 + 150 - elapsed * 3) % (cw + 460)) + cw + 460) % (cw + 460) - 230;
    ctx.beginPath(); ctx.arc(hx, gy, 130 * scale + 50, Math.PI, 0); ctx.fill();
  }
  // Árboles redondos al fondo, estilo original: dos capas, una clara
  // atrás y otra más oscura delante, con troncos finos.
  const treeLayer = (color, trunk, yOff, rBase, spacing, phase) => {
    ctx.fillStyle = trunk;
    for (let x = phase; x < cw + spacing; x += spacing) {
      ctx.fillRect(x - 3 * scale, gy - 46 * scale + yOff, 6 * scale, 46 * scale - yOff);
    }
    ctx.fillStyle = color;
    for (let x = phase; x < cw + spacing; x += spacing) {
      const r = (rBase + ((x * 7) % 13)) * scale;
      ctx.beginPath(); ctx.arc(x, gy - 58 * scale + yOff, r, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.55, gy - 40 * scale + yOff, r * 0.62, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x + r * 0.55, gy - 40 * scale + yOff, r * 0.62, 0, 7); ctx.fill();
    }
  };
  // Pinos lejanos (siluetas triangulares, como el bosque del video).
  ctx.fillStyle = '#2f7d4f';
  for (let x = 10; x < cw + 90; x += 86) {
    const ph = (74 + ((x * 13) % 29)) * scale;
    ctx.beginPath();
    ctx.moveTo(x, gy - ph); ctx.lineTo(x + 24 * scale, gy); ctx.lineTo(x - 24 * scale, gy);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, gy - ph - 22 * scale); ctx.lineTo(x + 16 * scale, gy - ph * 0.45);
    ctx.lineTo(x - 16 * scale, gy - ph * 0.45); ctx.closePath(); ctx.fill();
  }
  treeLayer('#8fd07e', '#7a5230', -14, 26, 130, 40);
  treeLayer('#4da34d', '#5e3a17', 0, 30, 170, 120);
  // Suelo y árboles a lo ancho, a la altura del suelo del mundo.
  if (gy < ch) {
    const spacing = 92 * scale;
    const startX = (((ox % spacing) + spacing) % spacing) - spacing;
    for (let x = startX; x < cw + spacing; x += spacing) {
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(x - 4 * scale, gy - 58 * scale, 8 * scale, 58 * scale);
      ctx.fillStyle = '#3da33d';
      ctx.beginPath(); ctx.arc(x, gy - 78 * scale, 34 * scale, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 22 * scale, gy - 58 * scale, 22 * scale, 0, 7);
      ctx.arc(x + 22 * scale, gy - 58 * scale, 22 * scale, 0, 7); ctx.fill();
      // Manzanas en algunos árboles
      if (Math.round(x / spacing) % 3 === 0) {
        ctx.fillStyle = '#e63946';
        ctx.beginPath(); ctx.arc(x - 14 * scale, gy - 66 * scale, 5 * scale, 0, 7); ctx.fill();
        ctx.beginPath(); ctx.arc(x + 12 * scale, gy - 58 * scale, 5 * scale, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = '#5ec92e'; ctx.fillRect(0, gy, cw, Math.max(6, 9 * scale));
    ctx.fillStyle = '#a76a3c'; ctx.fillRect(0, gy + 9 * scale, cw, Math.max(0, ch - gy - 9 * scale));
    // Flores en el suelo
    const flowerCols = ['#ff6b9d', '#ff9f1c', '#ffffff', '#c084fc', '#ff8fa3'];
    const frnd = mulberry32(99);
    for (let i = 0; i < 12; i++) {
      const fx = ((i * 167 + 40 + frnd() * 40) % (cw + 80) + cw + 80) % (cw + 80) - 40;
      const fy = gy + 24 * scale + (i % 3) * 9;
      if (fy > ch - 4) continue;
      ctx.strokeStyle = '#2f7d32'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(fx, fy - 10); ctx.stroke();
      ctx.fillStyle = flowerCols[i % flowerCols.length];
      for (let p = 0; p < 5; p++) {
        const a = (p / 5) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 4, fy - 12 + Math.sin(a) * 4, 3.2, 0, 7); ctx.fill();
      }
      ctx.fillStyle = '#ffd93b';
      ctx.beginPath(); ctx.arc(fx, fy - 12, 3, 0, 7); ctx.fill();
    }
    // Briznas de hierba
    ctx.strokeStyle = '#3da33d'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (let x = 20; x < cw; x += 54) {
      ctx.beginPath(); ctx.moveTo(x, gy + 14 * scale); ctx.lineTo(x + 3, gy + 5 * scale); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + 8, gy + 14 * scale); ctx.lineTo(x + 5, gy + 6 * scale); ctx.stroke();
    }
  }
}
// Muros de borde marrones con textura de piedra/tierra, estilo
// original: enmarcan el nivel por izquierda, derecha y arriba. El
// muro superior lleva una franja de hierba verde en su borde superior.
function drawWalls() {
  const stone = (x, y, w, h) => {
    ctx.fillStyle = '#7a5230'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#8a5f38';
    for (let yy = y + 5; yy < y + h - 4; yy += 16) {
      for (let xx = x + 4 + ((Math.floor(yy / 16) % 2) * 8); xx < x + w - 6; xx += 18) {
        ctx.fillRect(xx, yy, 10, 6);
      }
    }
    ctx.fillStyle = '#5e3a17';
    for (let yy = y + 11; yy < y + h - 4; yy += 22) {
      for (let xx = x + 9; xx < x + w - 6; xx += 24) ctx.fillRect(xx, yy, 5, 4);
    }
  };
  stone(0, 0, WALL, H);
  stone(W - WALL, 0, WALL, H);
  stone(0, 0, W, WALL);
  // Hierba sobre el muro superior.
  ctx.fillStyle = '#5ec92e'; ctx.fillRect(0, 0, W, 7);
  ctx.fillStyle = '#3da33d';
  for (let xx = 6; xx < W - 6; xx += 16) ctx.fillRect(xx, 7, 6, 3);
}
function drawPlatform(x, y, w, h) {
  // Base de tierra estilo video: hierba verde arriba, tierra marrón
  // con motas y piedritas, y sombra en los lados y por debajo para
  // que se lea como bloque SÓLIDO que no se atraviesa flotando.
  const r = Math.min(10, h / 2, w / 2);
  ctx.fillStyle = 'rgba(46,26,8,0.35)';
  ctx.fillRect(x + 3, y + h - 2, w - 6, 7);                          // sombra bajo la base
  ctx.fillStyle = '#6b3f1d'; ctx.fillRect(x, y + 6, w, h);          // tierra
  ctx.fillStyle = '#a76a3c'; ctx.fillRect(x, y + 3, w, h - 3);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(x, y + 3, 5, h - 3); ctx.fillRect(x + w - 5, y + 3, 5, h - 3); // laterales
  ctx.fillStyle = '#5e3a17'; ctx.fillRect(x, y + h - 5, w, 5);       // borde inferior oscuro
  // Piedritas claras repartidas con semilla fija por plataforma.
  const prnd = mulberry32(Math.floor(x * 3 + y * 7 + w));
  ctx.fillStyle = '#c89a6a';
  for (let i = 0; i < Math.floor(w / 46); i++) {
    const px = x + 10 + prnd() * Math.max(8, w - 20);
    const py = y + 18 + prnd() * Math.max(4, h - 26);
    ctx.beginPath(); ctx.ellipse(px, py, 4 + prnd() * 3, 2.5 + prnd() * 2, 0, 0, 7); ctx.fill();
  }
  ctx.fillStyle = '#5ec92e';                                        // hierba
  ctx.beginPath(); ctx.roundRect(x, y, w, 12, [r, r, 0, 0]); ctx.fill();
  // Briznas de hierba en el borde superior
  ctx.fillStyle = '#3da33d';
  for (let xx = x + 6; xx < x + w - 6; xx += 14) {
    ctx.beginPath(); ctx.moveTo(xx, y + 1); ctx.lineTo(xx + 3, y - 6); ctx.lineTo(xx + 6, y + 1); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#3da33d';
  for (let xx = x + 4; xx < x + w - 4; xx += 16) ctx.fillRect(xx, y + 9, 6, 4);
  ctx.fillStyle = '#7b4929';
  for (let xx = x + 8; xx < x + w; xx += 26) ctx.fillRect(xx, y + 16, 12, 5);
  // Motas oscuras en la tierra
  ctx.fillStyle = '#5e3a17';
  for (let xx = x + 12; xx < x + w - 8; xx += 34) ctx.fillRect(xx, y + 24, 5, 4);
}
// Rampa / colina verde redondeada estilo Red Ball 4: la superficie se
// dibuja con una curva suave (la colisión usa la línea recta) y la
// tierra rellena hasta abajo.
function drawSlope(s) {
  const x0 = s.x, x1 = s.x + s.w;
  const y0 = slopeSurfaceY(s, x0), y1 = slopeSurfaceY(s, x1);
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 3;
  const bottom = s.y + s.h;
  // Tierra (cuña bajo la superficie).
  ctx.fillStyle = '#a76a3c';
  ctx.beginPath();
  ctx.moveTo(x0, y0 + 5);
  ctx.quadraticCurveTo(mx, my + 5, x1, y1 + 5);
  ctx.lineTo(x1, bottom);
  ctx.lineTo(x0, bottom);
  ctx.closePath(); ctx.fill();
  // Hierba gruesa siguiendo la superficie (el borde superior de la
  // hierba queda a la altura de la línea de colisión).
  ctx.strokeStyle = '#5ec92e'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0 + 5);
  ctx.quadraticCurveTo(mx, my + 5, x1, y1 + 5);
  ctx.stroke();
  // Briznas de hierba sobre la superficie.
  ctx.strokeStyle = '#3da33d'; ctx.lineWidth = 2;
  for (let t = 0.15; t < 1; t += 0.25) {
    const bx = x0 + (x1 - x0) * t;
    const by = slopeSurfaceY(s, bx) + 2;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 2, by - 6); ctx.stroke();
  }
  // Motas oscuras en la tierra.
  ctx.fillStyle = '#5e3a17';
  for (let xx = x0 + 10; xx < x1 - 8; xx += 26) {
    ctx.fillRect(xx, Math.min(bottom - 8, slopeSurfaceY(s, xx) + 22), 5, 4);
  }
}
// Puente de madera: tablones verticales con juntas y travesaños.
function drawWoodBridge(x, y, w, h) {
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#a9743f';
  for (let px = x; px < x + w; px += 16) ctx.fillRect(px + 2, y + 2, 12, h - 4);
  ctx.fillStyle = '#6b4423';
  for (let px = x + 16; px < x + w; px += 16) ctx.fillRect(px - 1, y, 2, h);
  ctx.fillStyle = '#5e3a17'; ctx.fillRect(x, y, w, 3); ctx.fillRect(x, y + h - 3, w, 3);
  ctx.fillStyle = '#3d3d3d';
  for (let px = x + 8; px < x + w; px += 16) { ctx.fillRect(px, y + 4, 2, 2); ctx.fillRect(px, y + h - 6, 2, 2); }
}
// Resorte (trampolín): base gris, muelle rojo en zigzag y plataforma
// amarilla arriba, que se comprime al rebotar (sp.anim 1 → 0).
function drawSpring(sp) {
  const squash = (sp.anim || 0) * 0.45;
  const padY = sp.y + 8 * squash;
  ctx.fillStyle = '#5d6b76';
  ctx.fillRect(sp.x - 2, sp.y + sp.h - 4, sp.w + 4, 4);
  ctx.strokeStyle = '#e33d1e'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath();
  const top = padY + 7, bot = sp.y + sp.h - 4;
  for (let i = 0; i <= 6; i++) {
    const yy = bot - (i / 6) * (bot - top);
    const xx = sp.x + sp.w / 2 + (i % 2 === 0 ? -10 : 10);
    if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
  }
  ctx.stroke();
  ctx.fillStyle = '#ffd93b'; ctx.strokeStyle = '#8a6d1f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(sp.x, padY, sp.w, 7, 3); ctx.fill(); ctx.stroke();
}
// Estrella coleccionable de 5 puntas, amarilla con brillo, flotando.
function drawStarShape(cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}
function drawStar(st) {
  const bob = Math.sin(elapsed * 2 + st.x * 0.05) * 4;
  const cx = st.x + 12, cy = st.y + 12 + bob;
  const halo = REDUCED_MOTION ? 0.18 : 0.14 + Math.sin(elapsed * 3 + st.x) * 0.06;
  ctx.fillStyle = 'rgba(255,217,59,' + halo.toFixed(3) + ')';
  ctx.beginPath(); ctx.arc(cx, cy, 21, 0, 7); ctx.fill();
  ctx.fillStyle = '#ffd93b'; ctx.strokeStyle = '#e8a100'; ctx.lineWidth = 2;
  drawStarShape(cx, cy, 13); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff';
  drawStarShape(cx - 3, cy - 4, 4); ctx.fill();
}
// Punto de control (bandera): mástil con bandera roja; verde cuando ya
// es el punto de reaparición.
function drawCheckpoint(cp) {
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(cp.x + cp.w / 2 - 2, cp.y, 4, cp.h);
  ctx.fillStyle = cp.active ? '#3d9e4d' : '#e33d1e';
  ctx.beginPath();
  ctx.moveTo(cp.x + cp.w / 2 + 2, cp.y);
  ctx.lineTo(cp.x + cp.w / 2 + 22, cp.y + 7);
  ctx.lineTo(cp.x + cp.w / 2 + 2, cp.y + 14);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = cp.active ? '#1f6b2c' : '#7a1500'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#5d6b76';
  ctx.beginPath(); ctx.ellipse(cp.x + cp.w / 2, cp.y + cp.h, 10, 4, 0, 0, 7); ctx.fill();
}
function drawBox(b) {
  // Caja de madera estilo original: tablón diagonal y esquinas
  // metálicas con remaches. Si cuelga, lleva una cuerda desde arriba.
  if (b.hanging) {
    ctx.strokeStyle = '#8a6d3f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.x + b.w / 2, 0); ctx.lineTo(b.x + b.w / 2, b.y); ctx.stroke();
  }
  ctx.fillStyle = '#d9a860'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = '#c89a5a'; ctx.fillRect(b.x + 3, b.y + 3, b.w - 6, b.h - 6);
  // Tablón diagonal.
  ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(b.x + 4, b.y + 4); ctx.lineTo(b.x + b.w - 4, b.y + b.h - 4); ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
  ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2);
  // Esquinas metálicas con remaches.
  ctx.fillStyle = '#9aa5ad';
  const c = 9;
  ctx.fillRect(b.x, b.y, c, c); ctx.fillRect(b.x + b.w - c, b.y, c, c);
  ctx.fillRect(b.x, b.y + b.h - c, c, c); ctx.fillRect(b.x + b.w - c, b.y + b.h - c, c, c);
  ctx.fillStyle = '#5d6b76';
  ctx.beginPath(); ctx.arc(b.x + 4.5, b.y + 4.5, 1.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + b.w - 4.5, b.y + 4.5, 1.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + 4.5, b.y + b.h - 4.5, 1.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(b.x + b.w - 4.5, b.y + b.h - 4.5, 1.8, 0, 7); ctx.fill();
}
// Plataformas móviles estilo original: barras amarillas, azules o
// naranjas con extremos redondeados y tornillos (las verticales son
// elevadores finos del mismo color).
const MOVER_COLORS = {
  yellow: { main: '#ffd93b', dark: '#c99327', light: '#ffe27a' },
  blue: { main: '#2aa9f2', dark: '#1a6fb0', light: '#7ed0f7' },
  orange: { main: '#ff7f2a', dark: '#c25a10', light: '#ffa860' },
};
function drawMoving(m) {
  const c = MOVER_COLORS[m.color] || MOVER_COLORS.yellow;
  ctx.fillStyle = c.dark; ctx.fillRect(m.x - 1, m.y - 1, m.w + 2, m.h + 2);
  ctx.fillStyle = c.main;
  ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, 6); ctx.fill();
  ctx.fillStyle = c.light; ctx.fillRect(m.x + 6, m.y + 2, m.w - 12, 4);
  ctx.fillStyle = c.dark;
  ctx.beginPath(); ctx.arc(m.x + 10, m.y + m.h / 2, 2.5, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(m.x + m.w - 10, m.y + m.h / 2, 2.5, 0, 7); ctx.fill();
  if (m.axis !== 'x') {
    // Elevador vertical: varilla fina hacia arriba, como un pistón.
    ctx.strokeStyle = c.dark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(m.x + m.w / 2, m.y); ctx.lineTo(m.x + m.w / 2, Math.max(0, m.y - 18)); ctx.stroke();
  }
}
// Tablón vertical de madera con tornillos (decorativo, estilo original).
function drawPlank(p) {
  ctx.fillStyle = '#8a5a2b'; ctx.fillRect(p[0], p[1], p[2], p[3]);
  ctx.fillStyle = '#a9743f'; ctx.fillRect(p[0] + 3, p[1] + 3, p[2] - 6, p[3] - 6);
  ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 2;
  ctx.strokeRect(p[0] + 1, p[1] + 1, p[2] - 2, p[3] - 2);
  ctx.fillStyle = '#5d6b76';
  ctx.beginPath(); ctx.arc(p[0] + p[2] / 2, p[1] + 12, 4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(p[0] + p[2] / 2, p[1] + p[3] - 12, 4, 0, 7); ctx.fill();
  ctx.fillStyle = '#9aa5ad';
  ctx.beginPath(); ctx.arc(p[0] + p[2] / 2, p[1] + 12, 1.8, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(p[0] + p[2] / 2, p[1] + p[3] - 12, 1.8, 0, 7); ctx.fill();
}
// Roca gris redonda, con brillo y grietas.
function drawRock(r) {
  const g = ctx.createRadialGradient(r.x - 8, r.y - 10, 3, r.x, r.y, r.r);
  g.addColorStop(0, '#c9ced4'); g.addColorStop(0.7, '#9aa5ad'); g.addColorStop(1, '#7a838c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5d6b76'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = '#6b7280'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(r.x - 12, r.y - 4); ctx.lineTo(r.x - 2, r.y + 4); ctx.lineTo(r.x + 6, r.y - 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r.x + 4, r.y + 10); ctx.lineTo(r.x + 12, r.y + 16); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(r.x - 9, r.y - 11, 7, 4, -0.5, 0, 7); ctx.fill();
}
// Jabalí/cerdito naranja con manchas (como el del video): patrulla,
// empuja el ambiente y presiona el botón si pasa por encima. Tocar
// a Pou lo hace reaparecer; al globo lo revienta.
function drawEnemy(e) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  const face = e.face || 1;
  const trot = Math.sin(elapsed * 10 + (e.phase || 0) * 4) * 3;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(face, 1);
  // Patitas trotando.
  ctx.fillStyle = '#b25a0d';
  for (const [lx, ph] of [[-13, 0], [-5, 1], [7, 1], [15, 0]]) {
    ctx.fillRect(lx - 2.5, e.h / 2 - 9 + (ph ? trot : -trot) * 0.4, 5, 9);
  }
  // Cola enroscada.
  ctx.strokeStyle = '#b25a0d'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-e.w / 2 - 2, -4, 5, 0.4, 5.2); ctx.stroke();
  // Cuerpo ovalado naranja.
  const g = ctx.createLinearGradient(0, -e.h / 2, 0, e.h / 2);
  g.addColorStop(0, '#ffa040'); g.addColorStop(1, '#f07d12');
  ctx.fillStyle = g; ctx.strokeStyle = '#b25a0d'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, e.w / 2, e.h / 2 - 4, 0, 0, 7); ctx.fill(); ctx.stroke();
  // Manchas.
  ctx.fillStyle = '#c25a10';
  ctx.beginPath(); ctx.ellipse(-9, -5, 7, 5, 0.4, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(4, 5, 6, 4, -0.3, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-16, 6, 4.5, 3.5, 0, 0, 7); ctx.fill();
  // Oreja y cresta de cerdas.
  ctx.fillStyle = '#f07d12'; ctx.strokeStyle = '#b25a0d';
  ctx.beginPath(); ctx.moveTo(8, -e.h / 2 + 4); ctx.lineTo(14, -e.h / 2 - 5); ctx.lineTo(18, -e.h / 2 + 5); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#8a4d00'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const bx = -12 + i * 6;
    ctx.beginPath(); ctx.moveTo(bx, -e.h / 2 + 3); ctx.lineTo(bx - 2, -e.h / 2 - 4); ctx.stroke();
  }
  // Hocico con fosas y colmillo.
  ctx.fillStyle = '#ffb37a'; ctx.strokeStyle = '#b25a0d'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.ellipse(e.w / 2 - 3, 3, 8, 7, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a4d00';
  ctx.beginPath(); ctx.arc(e.w / 2 - 1, 1, 1.7, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(e.w / 2 - 1, 6, 1.7, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff8ec';
  ctx.beginPath(); ctx.moveTo(e.w / 2 - 8, 8); ctx.lineTo(e.w / 2 - 5, 1); ctx.lineTo(e.w / 2 - 2, 8); ctx.closePath(); ctx.fill();
  // Ojo enfadado.
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(11, -7, 5, 0, 7); ctx.fill();
  ctx.fillStyle = '#111';
  ctx.beginPath(); ctx.arc(13, -6, 2.5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7a1500'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(4, -13); ctx.lineTo(16, -10); ctx.stroke();
  ctx.restore();
}
// Ventilador azul: cuadro azul con aspas que giran y rejilla.
function drawFan(f) {
  ctx.fillStyle = '#2aa9f2'; ctx.strokeStyle = '#1a6fb0'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(f.x, f.y, f.w, f.h, 8); ctx.fill(); ctx.stroke();
  const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
  ctx.fillStyle = '#bfe6ff';
  ctx.beginPath(); ctx.arc(cx, cy, f.w / 2 - 6, 0, 7); ctx.fill();
  ctx.fillStyle = '#1a6fb0';
  for (let i = 0; i < 4; i++) {
    const a = elapsed * 6 + (i * Math.PI) / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.beginPath(); ctx.ellipse(0, -10, 5, 11, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
  ctx.strokeStyle = '#1a6fb0'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, f.w / 2 - 6, 0, 7); ctx.stroke();
}
// Rueda de madera giratoria: círculo con radios y un tablón que gira
// (el tablón es la superficie sobre la que se apoya Pou).
function drawWheel(w) {
  const cos = Math.cos(w.angle), sin = Math.sin(w.angle);
  ctx.fillStyle = '#a9743f';
  ctx.beginPath(); ctx.arc(w.cx, w.cy, w.r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = w.angle + (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(w.cx, w.cy);
    ctx.lineTo(w.cx + Math.cos(a) * (w.r - 4), w.cy + Math.sin(a) * (w.r - 4));
    ctx.stroke();
  }
  ctx.strokeStyle = '#c89a5a'; ctx.lineWidth = 14; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w.cx - cos * (w.len / 2), w.cy - sin * (w.len / 2));
  ctx.lineTo(w.cx + cos * (w.len / 2), w.cy + sin * (w.len / 2));
  ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w.cx - cos * (w.len / 2), w.cy - sin * (w.len / 2));
  ctx.lineTo(w.cx + cos * (w.len / 2), w.cy + sin * (w.len / 2));
  ctx.stroke();
  ctx.fillStyle = '#5d6b76';
  ctx.beginPath(); ctx.arc(w.cx, w.cy, 7, 0, 7); ctx.fill();
  ctx.fillStyle = '#9aa5ad';
  ctx.beginPath(); ctx.arc(w.cx, w.cy, 3, 0, 7); ctx.fill();
}
// Estrella con pinchos (peligro estático): marrón o bola blanca con pinchos.
function drawHazardStar(hs) {
  const cx = hs.x, cy = hs.y;
  if (hs.color === 'white') {
    ctx.fillStyle = '#9aa5ad';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a - 0.15) * (hs.r - 3), cy + Math.sin(a - 0.15) * (hs.r - 3));
      ctx.lineTo(cx + Math.cos(a) * (hs.r + 8), cy + Math.sin(a) * (hs.r + 8));
      ctx.lineTo(cx + Math.cos(a + 0.15) * (hs.r - 3), cy + Math.sin(a + 0.15) * (hs.r - 3));
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#f2f2f2';
    ctx.beginPath(); ctx.arc(cx, cy, hs.r - 2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5d6b76'; ctx.lineWidth = 2; ctx.stroke();
    return;
  }
  ctx.fillStyle = '#8a5a2b'; ctx.strokeStyle = '#5e3a17'; ctx.lineWidth = 2;
  drawStarShape(cx, cy, hs.r + 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#a9743f';
  drawStarShape(cx, cy, hs.r - 4); ctx.fill();
}
function drawHouse(hx, platY) {
  // Casita estilo video: paredes crema, tejado rojo, ventanita
  // redonda y puerta en arco. La puerta (doorRect) completa el nivel.
  const d = doorRect(world);
  // Paredes crema con tablones verticales suaves.
  ctx.fillStyle = '#fdf3d8'; ctx.fillRect(hx - 45, platY - 52, 90, 52);
  ctx.strokeStyle = '#c8a06a'; ctx.lineWidth = 2; ctx.strokeRect(hx - 45, platY - 52, 90, 52);
  ctx.strokeStyle = '#ecd9ae'; ctx.lineWidth = 1.5;
  for (let x = hx - 30; x <= hx + 30; x += 15) {
    ctx.beginPath(); ctx.moveTo(x, platY - 52); ctx.lineTo(x, platY); ctx.stroke();
  }
  // Ventanita redonda con luz cálida, a un lado de la puerta.
  ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(hx + 28, platY - 34, 9, 0, 7); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#c8a06a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(hx + 19, platY - 34); ctx.lineTo(hx + 37, platY - 34); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx + 28, platY - 43); ctx.lineTo(hx + 28, platY - 25); ctx.stroke();
  // Tejado triangular rojo.
  ctx.fillStyle = '#d63c2a';
  ctx.beginPath(); ctx.moveTo(hx - 56, platY - 50); ctx.lineTo(hx, platY - 92); ctx.lineTo(hx + 56, platY - 50); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8a1f10'; ctx.lineWidth = 3; ctx.stroke();
  // Tejas del tejado.
  ctx.strokeStyle = '#a82c1c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(hx - 34, platY - 66); ctx.lineTo(hx + 34, platY - 66); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx - 18, platY - 79); ctx.lineTo(hx + 18, platY - 79); ctx.stroke();
  // Flores junto a la puerta.
  for (const fx of [hx - 38, hx + 40]) {
    ctx.strokeStyle = '#2f7d32'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx, platY); ctx.lineTo(fx, platY - 9); ctx.stroke();
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath(); ctx.arc(fx, platY - 12, 4, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd93b';
    ctx.beginPath(); ctx.arc(fx, platY - 12, 1.8, 0, 7); ctx.fill();
  }
  // Puerta en arco (marrón oscuro) con pomo dorado.
  ctx.fillStyle = '#6b4423';
  ctx.beginPath();
  ctx.moveTo(d.x, d.y + d.h);
  ctx.lineTo(d.x, d.y + 15);
  ctx.arc(d.x + d.w / 2, d.y + 15, d.w / 2, Math.PI, 0);
  ctx.lineTo(d.x + d.w, d.y + d.h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd77c'; ctx.beginPath(); ctx.arc(d.x + d.w - 6, d.y + 28, 2.5, 0, 7); ctx.fill();
  // Luz cálida pulsante si la puerta está libre (sin compuerta o con
  // la compuerta abierta): guía la vista al objetivo.
  if (!world.gate || world.gate.open) {
    const pulse = REDUCED_MOTION ? 0.16 : 0.13 + Math.sin(elapsed * 3) * 0.05;
    ctx.fillStyle = 'rgba(255,214,90,' + pulse.toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + 24, 30, 0, 7); ctx.fill();
  }
}
function drawSpikes() {
  for (const s of (world.spikes || [])) {
    // Franja verde en la base y triángulos color crema/amarillo,
    // como en el original.
    ctx.fillStyle = '#5ec92e'; ctx.fillRect(s.x - 2, s.y + s.h - 4, s.w + 4, 4);
    ctx.fillStyle = '#f2d492'; ctx.strokeStyle = '#b98d2e'; ctx.lineWidth = 1.5;
    const n = Math.max(2, Math.round(s.w / 14));
    for (let i = 0; i < n; i++) {
      const x0 = s.x + (i * s.w) / n, x1 = s.x + ((i + 1) * s.w) / n;
      ctx.beginPath();
      ctx.moveTo(x0, s.y + s.h - 2); ctx.lineTo((x0 + x1) / 2, s.y); ctx.lineTo(x1, s.y + s.h - 2);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}
function drawButton() {
  const b = world.button;
  if (!b) return;
  const c = b.color || { main: '#ff7f2a', dark: '#8a4d00', light: '#ffd77c' };
  const y = b.pressed ? b.y + 3 : b.y;
  ctx.fillStyle = b.pressed ? c.dark : c.main;
  ctx.strokeStyle = c.dark; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(b.x, y, b.w, b.pressed ? 5 : 8, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = c.light;
  ctx.beginPath(); ctx.arc(b.x + b.w / 2, y + (b.pressed ? 2.5 : 4), 2, 0, 7); ctx.fill();
}
function drawGate() {
  const gt = world.gate;
  if (!gt || (gt.openT || 0) >= 1) return;
  const c = gt.color || { main: '#e33d1e', dark: '#7a1500', light: '#ffd77c' };
  // Barras del mismo color que el botón; suben al abrirse.
  const lift = (gt.openT || 0) * gt.h;
  ctx.save();
  ctx.beginPath(); ctx.rect(gt.x - 2, gt.y - 2, gt.w + 4, gt.h + 2); ctx.clip();
  ctx.translate(0, -lift);
  ctx.fillStyle = c.main; ctx.fillRect(gt.x, gt.y, gt.w, gt.h);
  ctx.fillStyle = c.light;
  for (let y = gt.y + 6; y < gt.y + gt.h; y += 16) ctx.fillRect(gt.x + 4, y, gt.w - 8, 6);
  ctx.strokeStyle = c.dark; ctx.lineWidth = 2;
  ctx.strokeRect(gt.x + 1, gt.y + 1, gt.w - 2, gt.h - 2);
  ctx.restore();
}
// Sombra suave bajo Pou sobre la superficie que tiene debajo: ayuda
// a calcular dónde va a aterrizar (skill level-design: guía visual).
function drawPlayerShadow() {
  if (!player) return;
  const cx = player.x + player.w / 2;
  const bottom = player.y + player.h;
  let surfY = GROUND_Y;
  const consider = (x, y, w) => {
    if (cx >= x && cx <= x + w && y >= bottom - 6 && y < surfY) surfY = y;
  };
  for (const p of world.plats) consider(p[0], p[1], p[2]);
  for (const m of world.moving) consider(m.x, m.y, m.w);
  for (const b of world.boxes) consider(b.x, b.y, b.w);
  const distY = Math.max(0, surfY - bottom);
  const alpha = clamp(0.34 - distY / 900, 0.06, 0.34);
  const rx = clamp(player.w * 0.62 - distY * 0.03, 10, player.w * 0.62);
  ctx.fillStyle = 'rgba(30,60,20,' + alpha.toFixed(3) + ')';
  ctx.beginPath(); ctx.ellipse(cx, surfY + 5, rx, 6, 0, 0, 7); ctx.fill();
}
function drawPou() {
  // Diseño de la foto de referencia (sin fondo): cuerpo beige en forma
  // de pera/triángulo redondeado, ojos enormes mirando arriba a la
  // derecha, boca grande abierta y brazos/pies pequeños.
  // Animación estilo Red Ball 4 (solo modo Kids): squash & stretch al
  // caminar, inclinación al moverse, parpadeo y giro de celebración.
  const kids = gameMode === 'kids';
  const cx = player.x + player.w / 2, cy = player.y + player.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  // Inclinación leve hacia el lado al moverse, como si rodara el cuerpo.
  if (!floatMode && player.ground && Math.abs(player.vx) > 20) {
    ctx.rotate(clamp(player.vx / WALK_SPEED, -1, 1) * (kids ? 0.08 : 0.045));
  }
  // Giro de celebración al llegar a casa (casi una vuelta completa).
  if (celebrating) ctx.rotate(celebrateT * Math.PI * 2 * 0.9);
  ctx.scale(player.face, 1);
  if (floatMode) {
    // Misma cara, cuerpo redondo de globo, ojos apretados "> <".
    // En Kids, el globo también respira con squash & stretch suave.
    if (kids) {
      const s = Math.sin(frame * 0.14) * 0.06;
      ctx.scale(1 - s, 1 + s);
    }
    // Apretado contra una base: se deforma un poco, sin daño.
    if (squashT > 0) ctx.scale(1 + 0.12 * squashT, 1 - 0.12 * squashT);
    const g = ctx.createRadialGradient(-8, -10, 3, 0, 0, 30);
    g.addColorStop(0, '#f2c79b'); g.addColorStop(0.7, '#e8b183'); g.addColorStop(1, '#d99b66');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 27 + Math.sin(frame * 0.12) * 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b97f4e'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); // ojos "> <"
    ctx.moveTo(-14, -10); ctx.lineTo(-8, -6); ctx.lineTo(-14, -2);
    ctx.moveTo(14, -10); ctx.lineTo(8, -6); ctx.lineTo(14, -2);
    ctx.stroke();
    // Boca pequeña abierta, mismo color que en la referencia.
    ctx.fillStyle = '#7e2f1c';
    ctx.beginPath(); ctx.ellipse(0, 8, 4.5, 6, 0, 0, 7); ctx.fill();
  } else {
    // Squash & stretch: en Kids es marcado (un paso = aplastar y
    // estirar; al saltar se estira; al aterrizar se aplasta). En los
    // demás modos se queda el squash leve de antes.
    let sx = 1, sy = 1;
    if (kids) {
      if (player.ground && Math.abs(player.vx) > 20) {
        const s = Math.sin(walkPhase) * 0.10;
        sx = 1 + s; sy = 1 - s;
      }
      if (!player.ground && player.vy < 0) { sx = 0.92; sy = 1.1; } // estirarse al subir
      if (squashT > 0) { sx = 1 + 0.16 * squashT; sy = 1 - 0.16 * squashT; } // aplastarse al aterrizar
    } else {
      const squash = player.ground ? Math.sin(frame * 0.16) * 0.03 : 0;
      sx = 1 + squash; sy = 1 - squash;
      if (!player.ground && player.vy < -90) { sx -= 0.06; sy += 0.08; } // estirarse al subir
      else if (!player.ground && player.vy > 380) { sx += 0.04; sy -= 0.04; } // caer rápido
      if (squashT > 0) { sx += 0.14 * squashT; sy -= 0.14 * squashT; }
    }
    // Disco plano breve justo al desinflarse, como en el video.
    if (deflateT > 0) { sx *= 1 + 0.38 * deflateT; sy *= 1 - 0.45 * deflateT; }
    ctx.scale(sx, sy);
    // Pies (detrás del cuerpo).
    ctx.fillStyle = '#dfa878';
    ctx.strokeStyle = '#b97f4e'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(-13, 27, 8, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(13, 27, 8, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
    // Brazos cortos a los lados.
    ctx.fillStyle = '#e6ac7c';
    ctx.beginPath(); ctx.ellipse(-26, 8, 6, 12, 0.35, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(26, 8, 6, 12, -0.35, 0, 7); ctx.fill(); ctx.stroke();
    // Cuerpo: pera redondeada, estrecho arriba y ancho abajo.
    const g = ctx.createLinearGradient(0, -32, 0, 32);
    g.addColorStop(0, '#f2c79b'); g.addColorStop(0.55, '#eab887'); g.addColorStop(1, '#dd9f66');
    ctx.fillStyle = g; ctx.strokeStyle = '#c98d55'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.bezierCurveTo(14, -32, 24, -18, 27, -2);
    ctx.bezierCurveTo(29, 14, 24, 28, 12, 31);
    ctx.quadraticCurveTo(0, 33, -12, 31);
    ctx.bezierCurveTo(-24, 28, -29, 14, -27, -2);
    ctx.bezierCurveTo(-24, -18, -14, -32, 0, -32);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Brillo suave arriba a la izquierda.
    ctx.globalAlpha = 0.20; ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(-12, -14, 6, 12, -0.25, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    // Ojos enormes: blanco con contorno negro, pupilas mirando arriba a la derecha.
    // En Kids, Pou parpadea un instante cada pocos segundos.
    const blink = (elapsed % 3.6) < 0.12;
    const eye = (ex) => {
      if (blink) {
        ctx.strokeStyle = '#191919'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ex - 7, -20); ctx.lineTo(ex + 7, -20); ctx.stroke();
        return;
      }
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#191919'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(ex, -20, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(ex + 3, -22, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex + 1, -25, 2.2, 0, Math.PI * 2); ctx.fill();
    };
    eye(-11); eye(11);
    // Boca grande abierta (óvalo marrón rojizo), como en la referencia.
    ctx.fillStyle = '#7e2f1c'; ctx.strokeStyle = '#5e1f10'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 3, 11, 8.5, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
function draw() {
  if (!ctx || !world) return;
  const cw = canvas.width, ch = canvas.height;
  const scale = Math.min(cw / W, ch / H);
  const ox = Math.floor((cw - W * scale) / 2), oy = Math.floor((ch - H * scale) / 2);
  // Fondo completo (sin franjas negras) y luego el mundo centrado.
  // El fondo ya pinta el cielo del área de juego, así que no se repinta.
  drawFullBackground(cw, ch, scale, ox, oy);
  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  // Sacudida de pantalla por trauma (skill game-feel): suave, decae
  // sola y se puede apagar en Ajustes; nunca mueve la colisión.
  if (trauma > 0) {
    const sh = trauma * trauma * 13;
    ctx.translate(Math.sin(elapsed * 47) * sh, Math.cos(elapsed * 39) * sh * 0.7);
  }
  drawWalls();
  for (const p of world.plats) {
    // El escalón más largo de algunos niveles es un puente de madera.
    if ((world.wood || []).includes(p)) drawWoodBridge(p[0], p[1], p[2], p[3]);
    else drawPlatform(p[0], p[1], p[2], p[3]);
  }
  for (const s of (world.slopes || [])) drawSlope(s);
  for (const m of world.moving) drawMoving(m);
  for (const c of (world.ceilings || [])) drawPlatform(c[0], c[1], c[2], c[3]);
  for (const b of world.boxes) drawBox(b);
  for (const p of (world.planks || [])) drawPlank(p);
  for (const r of world.rocks) drawRock(r);
  for (const e of world.enemies) drawEnemy(e);
  for (const f of world.fans) drawFan(f);
  for (const w of world.wheels) drawWheel(w);
  for (const hs of world.hazardStars) drawHazardStar(hs);
  for (const sp of (world.springs || [])) drawSpring(sp);
  for (const st of (world.stars || [])) if (!st.taken) drawStar(st);
  for (const cp of (world.checkpoints || [])) drawCheckpoint(cp);
  drawSpikes();
  drawButton();
  drawHouse(world.house.x, world.house.platY);
  drawGate();
  drawPlayerShadow();
  drawPou();
  for (const q of particles) {
    if (q.life <= 0) continue;
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
    ctx.fillStyle = q.color || (q.dust ? '#d9c9a8' : '#e2fbff');
    ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (floatMode) {
    ctx.fillStyle = 'rgba(20,90,115,0.8)';
    ctx.beginPath(); ctx.roundRect(16, 15, 158, 32, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText('MODO GLOBO', 27, 36);
  }
}

/* ---------- Música (WebAudio, loop alegre tipo chiptune) ---------- */
// Melodía principal de 32 pasos (do mayor, alegre), con línea de bajo
// y percusión ligera (bombo en los tiempos y charles en los
// contratiempos). Todo con osciladores y un poco de ruido, sin
// archivos de audio. Los efectos de sonido (salto, estrella,
// checkpoint, botón, globo reventado) suenan aunque la música esté
// apagada: son efectos del juego, no la melodía.
const Music = (() => {
  let ac = null, timer = null, step = 0, noiseBuf = null, master = null;
  const STEP_MS = 210;
  // Melodía: 4 compases de 8 pasos (notas en Hz; 0 = silencio).
  const MELODY = [
    523, 659, 784, 659, 880, 784, 659, 523,
    587, 698, 880, 698, 784, 659, 587, 523,
    659, 784, 1047, 784, 880, 784, 698, 659,
    587, 659, 698, 587, 523, 0, 392, 523,
  ];
  // Bajo: una nota cada 2 pasos (16 notas).
  const BASS = [
    131, 131, 98, 98, 110, 110, 87, 87,
    131, 131, 98, 98, 87, 87, 98, 131,
  ];
  function ensureCtx() {
    try {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        // Bus maestro con compresor (skill audio-design): todo pasa
        // por aquí y la suma de música + efectos no satura.
        master = ac.createGain();
        master.gain.value = 0.9;
        const comp = ac.createDynamicsCompressor();
        comp.threshold.value = -18; comp.ratio.value = 6;
        comp.attack.value = 0.003; comp.release.value = 0.24;
        master.connect(comp); comp.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume();
      if (!noiseBuf) {
        noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.05), ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
    } catch (e) { /* sin audio disponible */ }
    return ac;
  }
  function tone(freq, when, dur, type, vol, slideTo) {
    if (!ac || !freq) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'triangle';
    o.frequency.setValueAtTime(freq, when);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol || 0.08, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(master || ac.destination);
    o.start(when); o.stop(when + dur + 0.05);
  }
  function noise(when, dur, vol, filterFreq) {
    if (!ac || !noiseBuf) return;
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = filterFreq || 6000;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol || 0.05, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f); f.connect(g); g.connect(master || ac.destination);
    src.start(when); src.stop(when + dur + 0.02);
  }
  function start() {
    if (!musicOn || timer) return;
    if (!ensureCtx()) return;
    const tick = () => {
      if (!musicOn) return;
      const now = ac.currentTime;
      const m = MELODY[step % MELODY.length];
      if (m) tone(m, now, 0.24, 'square', 0.045);
      // Capa adaptativa: flotando suena una quinta suave encima;
      // en Adulto con poco aire la melodía se acelera (tensión).
      if (m && floatMode && step % 2 === 0) tone(m * 1.5, now, 0.3, 'sine', 0.028);
      if (step % 2 === 0) {
        const b = BASS[(step / 2) % BASS.length];
        if (b) tone(b, now, 0.4, 'triangle', 0.09);
      }
      if (step % 4 === 0) tone(150, now, 0.12, 'sine', 0.16, 50); // bombo
      if (step % 4 === 2) noise(now, 0.03, 0.03, 7000);           // charles
      step++;
      const urgent = gameMode === 'adult' && floatMode && airLeft < 1;
      timer = setTimeout(tick, urgent ? 168 : STEP_MS);
    };
    tick();
  }
  function stop() { if (timer) { clearTimeout(timer); timer = null; } }
  function sfx(name) {
    try {
      if (!ensureCtx()) return;
      const now = ac.currentTime;
      const vary = 1 + (Math.random() - 0.5) * 0.07; // ±3.5%: sin efecto ametralladora
      if (name === 'jump') tone(300 * vary, now, 0.14, 'square', 0.06, 700 * vary);
      else if (name === 'land') noise(now, 0.09, 0.05, 900);
      else if (name === 'star') {
        tone(880 * vary, now, 0.12, 'triangle', 0.09);
        tone(1319 * vary, now + 0.08, 0.18, 'triangle', 0.09);
      } else if (name === 'checkpoint') {
        [523, 659, 784].forEach((f, i) => tone(f, now + i * 0.07, 0.14, 'triangle', 0.09));
      } else if (name === 'button') {
        tone(180, now, 0.08, 'square', 0.1, 120);
        tone(90, now, 0.12, 'sine', 0.14, 60);
      } else if (name === 'burst') {
        noise(now, 0.25, 0.12, 1500);
        tone(400, now, 0.3, 'sawtooth', 0.07, 80);
      }
    } catch (e) { /* sin audio disponible */ }
  }
  function jingle() {
    if (!musicOn) return;
    try {
      if (!ensureCtx()) return;
      const now = ac.currentTime;
      [523, 659, 784, 1047, 880, 1047, 1319, 1047].forEach((f, i) =>
        tone(f, now + i * 0.12, 0.28, 'triangle', 0.09));
    } catch (e) {}
  }
  return {
    start, stop, jingle, sfx, resume() { if (musicOn) ensureCtx(); },
    toggle() {
      musicOn = !musicOn;
      const b = $('pause-music-btn');
      if (b) {
        b.classList.toggle('off', !musicOn);
        b.setAttribute('aria-pressed', String(musicOn));
        b.textContent = musicOn ? '♪ MÚSICA: ACTIVADA' : '♪ MÚSICA: DESACTIVADA';
      }
      if (musicOn) start(); else stop();
      return musicOn;
    },
  };
})();

/* ---------- Controles táctiles (multi-toque) ---------- */
function bindHold(id, onDown, onUp) {
  const b = $(id);
  const down = e => {
    if (editing) return; // en modo edición el botón se arrastra, no actúa
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (err) {}
    b.classList.add('pressed');
    onDown();
    Music.start();
  };
  const up = () => { b.classList.remove('pressed'); onUp(); };
  b.addEventListener('pointerdown', down);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => b.addEventListener(ev, up));
  b.addEventListener('contextmenu', e => e.preventDefault());
}
bindHold('left-btn', () => { leftHeld = true; }, () => { leftHeld = false; });
bindHold('right-btn', () => { rightHeld = true; }, () => { rightHeld = false; });
bindHold('jump-btn', () => { jump(); }, () => { releaseJump(); });
$('float-btn').addEventListener('pointerdown', e => {
  if (editing) return; // en modo edición el botón se arrastra, no actúa
  e.preventDefault();
  toggleFloat();
  Music.start();
});

/* ---------- Botones de pantallas ---------- */
/* Flujo: Selector de juego → (Regreso: Título → Modo → Historia →
   Niveles) o (La venganza de Pou, juego separado). */
$('choose-regreso-btn').addEventListener('click', () => { lockLandscape(); showTitle(); });
$('choose-venganza-btn').addEventListener('click', chooseVenganza);
$('title-selector-btn').addEventListener('click', showSelector);
$('pause-selector-btn').addEventListener('click', showSelector);
$('pause-restart-btn').addEventListener('click', restartLevel);
$('restart-btn').addEventListener('click', () => {
  if (state === 'playing' || state === 'paused') restartLevel();
});
$('play-btn').addEventListener('click', () => {
  Music.start(); requestGyroPermission(); lockLandscape(); showMode();
});
$('story-play-btn').addEventListener('click', () => { requestGyroPermission(); lockLandscape(); showLevels(); });
$('mode-normal-btn').addEventListener('click', () => { setGameMode('normal'); showStory(); });
$('mode-kids-btn').addEventListener('click', () => { setGameMode('kids'); showStory(); });
$('mode-adult-btn').addEventListener('click', () => { setGameMode('adult'); showStory(); });
$('mode-back-btn').addEventListener('click', showTitle);
$('levels-back-btn').addEventListener('click', showMode);
$('fail-retry-btn').addEventListener('click', () => startLevel(level));
$('fail-levels-btn').addEventListener('click', showLevels);
$('complete-levels-btn').addEventListener('click', showLevels);
$('complete-retry-btn').addEventListener('click', () => startLevel(completedLevel));
$('complete-next-btn').addEventListener('click', () => startLevel(Math.min(LEVEL_COUNT - 1, completedLevel + 1)));
$('pause-btn').addEventListener('click', () => {
  if (state === 'playing') pauseGame();
  else if (state === 'paused') resumeGame();
});
$('resume-btn').addEventListener('click', resumeGame);
$('pause-mode-btn').addEventListener('click', showMode);
$('pause-levels-btn').addEventListener('click', showLevels);
$('pause-title-btn').addEventListener('click', showTitle);
$('pause-music-btn').addEventListener('click', () => Music.toggle());
function updateShakeButton() {
  const b = $('setting-shake-btn');
  if (!b) return;
  b.textContent = shakeOn ? '📳 SACUDIDA DE PANTALLA: SÍ' : '📳 SACUDIDA DE PANTALLA: NO';
  b.setAttribute('aria-pressed', String(shakeOn));
}
$('setting-shake-btn').addEventListener('click', () => {
  shakeOn = !shakeOn;
  if (!shakeOn) trauma = 0;
  try { localStorage.setItem('pou-shake', shakeOn ? '1' : '0'); } catch (e) {}
  updateShakeButton();
});

/* ---------- Ajustes y emergente del giroscopio ---------- */
$('pause-settings-btn').addEventListener('click', openSettings);
$('settings-close-btn').addEventListener('click', closeSettings);
$('setting-gyro-btn').addEventListener('click', () => setControlMode('gyro'));
$('setting-buttons-btn').addEventListener('click', () => setControlMode('buttons'));
$('gyro-use-btn').addEventListener('click', () => chooseGyroMode('gyro'));
$('gyro-buttons-btn').addEventListener('click', () => chooseGyroMode('buttons'));
$('scheme-arrows-btn').addEventListener('click', () => setControlScheme('arrows'));
$('scheme-drag-btn').addEventListener('click', () => setControlScheme('drag'));
$('edit-controls-btn').addEventListener('click', enterEditMode);
$('edit-done-btn').addEventListener('click', exitEditMode);
$('reset-layout-btn').addEventListener('click', resetBtnLayout);

/* ---------- Teclado (flechas + Z; X es alias) ---------- */
window.addEventListener('keydown', e => {
  if (state === 'selector' || state === 'venganza') return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (e.key === 'ArrowLeft' || k === 'a') leftHeld = true;
  if (e.key === 'ArrowRight' || k === 'd') rightHeld = true;
  if (e.key === 'ArrowUp' || k === 'w' || e.key === ' ') jump();
  if (k === 'z' || k === 'x') toggleFloat(); // Z es la original; X es alias
  if (e.key === 'Escape' || e.key === 'p') {
    if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame();
  }
  if (state === 'title' && e.key === 'Enter') showMode();
});
window.addEventListener('keyup', e => {
  if (state === 'selector' || state === 'venganza') return;
  const k = e.key.toLowerCase();
  // Espacio/flechas no deben reactivar el botón que quedó enfocado.
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
  if (e.key === 'ArrowLeft' || k === 'a') leftHeld = false;
  if (e.key === 'ArrowRight' || k === 'd') rightHeld = false;
  if (e.key === 'ArrowUp' || k === 'w' || e.key === ' ') releaseJump();
});

/* ---------- Arranque ---------- */
function resize() {
  // Primero el modo de orientación (el giro CSS cambia las medidas de
  // layout) y luego el tamaño del canvas con esas medidas, no con
  // getBoundingClientRect() (que con el giro devuelve ancho/alto
  // intercambiados).
  updateLandscapeMode();
  lockLandscape();
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
  canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
  draw();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => { updateLandscapeMode(); lockLandscape(); setTimeout(resize, 200); });
// Reintentar el bloqueo nativo en cada oportunidad: al cargar, en el
// primer gesto, al volver a primer plano y al mostrar la página.
// lockLandscape() es idempotente y con tope de 1 intento cada 1.5 s.
document.addEventListener('DOMContentLoaded', lockLandscape);
window.addEventListener('pointerdown', () => { if (!landscapeLocked) lockLandscape(); });
window.addEventListener('keydown', () => { if (!landscapeLocked) lockLandscape(); });
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { updateLandscapeMode(); lockLandscape(); Music.resume(); }
});
window.addEventListener('pageshow', () => { updateLandscapeMode(); lockLandscape(); });

loadProgress();
loadBtnLayout();
updateBestLabels();
applyControlMode();
applyControlScheme();
updateShakeButton();
applyGameMode();
applyBtnLayout();
buildBtnSizeList();
setupJoystick();
setupKidsPointing();
for (const d of BTN_DEFS) setupEditDrag(d.id);
setupLevel(0);
showSelector();
lockLandscape(); // intentar el bloqueo nativo desde la carga
resize();
updateLandscapeMode();
loadRemoteProgress().then(() => { updateBestLabels(); }).catch(() => {});

/* Hooks para pruebas (no afectan al juego). */
window.POU_TEST = {
  buildLevel, doorRect, doorTriggerRect, starsFor, SCORE_START,
  get state() { return state; },
  get level() { return level; },
  get score() { return score; },
  get totalScore() { return totalScore; },
  get unlocked() { return unlocked; },
  get floatMode() { return floatMode; },
  get player() { return player; },
  get world() { return world; },
  startLevel, setupLevel, update, jump, releaseJump, toggleFloat, completeLevel,
  advance, applyDeadzone, loadProgress, saveProgress, addTrauma,
  get trauma() { return trauma; },
  get coyoteT() { return coyoteT; },
  get jumpBufferT() { return jumpBufferT; },
  get progressFromNewer() { return progressFromNewer; },
  setHeld(l, r) { leftHeld = l; rightHeld = r; },
  setRunning(v) { running = v; state = v ? 'playing' : state; },
  // Giroscopio (para pruebas)
  get controlMode() { return controlMode; },
  get gyroAvailable() { return gyroAvailable; },
  get tiltX() { return tiltX; },
  get tiltY() { return tiltY; },
  get gyroPopupOpen() { return gyroPopupOpen; },
  setControlMode, maybeShowGyroPopup,
  simulateOrientation(gamma, beta) { onDeviceOrientation({ gamma, beta }); },
  // Orientación, esquema, joystick y botones (para pruebas)
  lockLandscape, updateRotateHint, updateLandscapeMode, isRotated,
  screenToLocal, screenDeltaToLocal,
  get rotated() { return isRotated(); },
  get lockAttempts() { return lockAttempts; },
  get landscapeLocked() { return landscapeLocked; },
  get landscapeLockTried() { return landscapeLockTried; },
  get controlScheme() { return controlScheme; },
  setControlScheme, applyControlScheme,
  get joyX() { return joyX; },
  setJoyX(v) { joyX = clamp(v, -1, 1); },
  get btnLayout() { return btnLayout; },
  get editing() { return editing; },
  setBtnScale, moveBtn(id, xPct, yPct) {
    if (!btnLayout[id]) return;
    btnLayout[id].xPct = clamp(xPct, 4, 96);
    btnLayout[id].yPct = clamp(yPct, 12, 96);
    saveBtnLayout(); applyBtnLayout();
  },
  resetBtnLayout, enterEditMode, exitEditMode,
  updateHintVisibility,
  // Modos Normal/Kids/Adulto y apuntado (para pruebas)
  get gameMode() { return gameMode; },
  setGameMode, showMode, showLevels, showStory, showTitle, showSelector, chooseVenganza, restartLevel,
  get levelStarsByLevel() { return levelStarsByLevel.slice(); },
  get airLeft() { return airLeft; },
  setAir(v) { airLeft = clamp(v, 0, AIR_MAX); updateAirHud(); },
  get wind() { return { ...wind }; },
  setWind(dir, strength) { wind.dir = dir >= 0 ? 1 : -1; wind.strength = clamp(strength, 0, 1); wind.timer = 99; updateAirHud(); },
  get airMax() { return AIR_MAX; },
  updateAirHud, balloonSize,
  get kidsTarget() { return kidsTarget; },
  worldFromClient,
  pointAt(x, y) { kidsTarget = { x, y }; },
  releasePoint() {
    kidsTarget = null; kidsPointerId = null;
    if (floatMode) { floatMode = false; applyPlayerSize(); updateFloatButton(); }
    if (player) player.vx = 0;
  },
  get gateOpen() { return world.gate ? world.gate.open : true; },
  get failed() { return state === 'failed'; },
  burstBalloon, applyPlayerSize, canBalloon,
  // Elementos estilo Red Ball 4 y animación Kids (para pruebas)
  slopeSurfaceY,
  // Video original: muros, objetos nuevos y música (para pruebas)
  solidRects, rockRect, draw, drawCompletePou, Music,
  get wallSize() { return WALL; },
  get starsCollected() { return starsCollected; },
  get squashT() { return squashT; },
  get walkPhase() { return walkPhase; },
  get celebrating() { return celebrating; },
  get pendingSpawn() { return pendingSpawn; },
  get respawnPoint() { return world && world.respawn ? { ...world.respawn } : null; },
  updateStarHud,
};
})();
