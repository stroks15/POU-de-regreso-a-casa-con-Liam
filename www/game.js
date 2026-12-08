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
   Logo: www/logo.webp (imagen de Liam + Pou) en título y modo. */
(() => {
'use strict';

/* ---------- Utilidades ---------- */
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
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

/* ---------- Estado ---------- */
const canvas = $('game');
const ctx = canvas.getContext('2d', { alpha: false });
const cfg = window.POU_SUPABASE_CONFIG || {};
const sb = (window.supabase && window.supabase.createClient && cfg.url && cfg.anonKey)
  ? window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

let state = 'title';             // title | story | modeSelect | levelSelect | playing | levelComplete | paused | failed
let level = 0;                   // índice 0..23
let score = SCORE_START;
let totalScore = 0;
let best = +(localStorage.getItem('pou-best') || 0);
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
let celebrateT = 0;              // segundos de celebración transcurridos
// Reaparición tras reventar el globo: desde el último checkpoint.
let pendingSpawn = null;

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
function loadProgress() {
  try {
    const p = JSON.parse(localStorage.getItem('pou-progress') || 'null');
    if (!p) return;
    // Formato nuevo: {unlocked, totalScore, best}
    if (Number.isInteger(p.unlocked)) unlocked = clamp(p.unlocked, 1, LEVEL_COUNT);
    else if (Number.isInteger(p.current_level)) unlocked = clamp(p.current_level, 1, LEVEL_COUNT);
    if (Number.isInteger(p.totalScore)) totalScore = Math.max(0, p.totalScore);
    if (Number.isInteger(p.best)) best = Math.max(best, p.best);
    else if (Number.isInteger(p.high_score)) best = Math.max(best, p.high_score);
    if (Number.isInteger(p.total_time_played)) timePlayed = Math.max(0, p.total_time_played);
  } catch (e) { /* progreso corrupto: se ignora */ }
}
function saveProgress() {
  const data = {
    unlocked, totalScore, best,
    level_index: level, current_level: unlocked,
    high_score: best, total_time_played: Math.floor(timePlayed),
  };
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
   La puerta se deriva de la casa: rect de 44x66 sobre la plataforma. */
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
      house: { x: 710, platY: 470 },
      hint: 'Arrow key to move and jump · Press Z to transform, floating on sky · Back home to complete!',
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
      house: { x: 770, platY: 420 },
      hint: '',
    };
  }
  // Niveles 3-24: diseños propios, dificultad creciente.
  const rnd = mulberry32(n * 7919 + 13);
  const plats = [ground];
  const boxes = [];
  const moving = [];
  const houseY = 300 + Math.floor(rnd() * 4) * 40;      // 300..420
  const houseX = 700 + Math.floor(rnd() * 3) * 60;      // 700..820
  const houseW = 260;
  plats.push([houseX - houseW / 2, houseY, houseW, 44]);
  // Escalera de plataformas desde la izquierda hasta la casa.
  const steps = 2 + Math.min(4, Math.floor((n - 1) / 3));
  const stepRects = [];              // escalones, para rampas, estrellas y checkpoints
  let px = 90, py = GROUND_Y - 110;
  for (let i = 0; i < steps; i++) {
    const w = 110 + Math.floor(rnd() * 50);
    py -= 60 + Math.floor(rnd() * 55);                    // subida por escalón
    px += 120 + Math.floor(rnd() * 90);                   // hueco creciente
    if (px + w > houseX - houseW / 2 - 30) break;
    if (py < 240) py = 240;
    const step = [px, py, w, 20];
    plats.push(step);
    stepRects.push(step);
    // Caja sobre algunas plataformas o en el suelo, como obstáculo/plataforma baja.
    if (n >= 4 && rnd() < 0.55) boxes.push({ x: px + 10 + Math.floor(rnd() * 40), y: py - 40, w: 40, h: 40 });
  }
  // Caja en el suelo: en Kids se queda donde estaba (mundo sin tocar);
  // en normal/adulto se mueve a la derecha para dejar libre la colina.
  if (n >= 4 && rnd() < 0.7) {
    boxes.push(kids
      ? { x: 330 + Math.floor(rnd() * 80), y: GROUND_Y - 44, w: 44, h: 44 }
      : { x: 590 + Math.floor(rnd() * 40), y: GROUND_Y - 44, w: 44, h: 44 });
  }
  // Plataformas móviles (suben y bajan) a partir del nivel 6.
  if (n >= 6) {
    const count = 1 + Math.min(2, Math.floor((n - 6) / 5));
    for (let i = 0; i < count; i++) {
      const my = 300 + Math.floor(rnd() * 180);
      moving.push({
        x: 180 + Math.floor(rnd() * 480), y: my, w: 120, h: 18,
        baseY: my, amp: 35 + Math.floor(rnd() * 35), speed: 0.9 + rnd() * 0.9,
      });
    }
  }
  // Plataformas móviles horizontales (normal y adulto, desde el nivel 5):
  // van de lado a lado y arrastran a Pou si está encima.
  if (!kids && n >= 5) {
    const hCount = n >= 12 ? 2 : 1;
    for (let i = 0; i < hCount; i++) {
      const baseX = 220 + Math.floor(rnd() * 220) + i * 180;
      const my = i === 0 ? 460 + Math.floor(rnd() * 60) : 280 + Math.floor(rnd() * 40);
      moving.push({
        x: baseX, y: my, w: 120, h: 18, axis: 'x',
        baseX, ampX: 60 + Math.floor(rnd() * 40), speed: 0.7 + rnd() * 0.6,
      });
    }
  }
  // Túnel bajo (normal desde el nivel 3, adulto desde el 2): losa a
  // y=540 sobre el suelo (hueco libre 640-584=56px). Pou normal
  // (52px) pasa andando; el globo (68px en normal, 76px en adulto)
  // no cabe y debe volar por encima de la losa.
  const ceilings = (!kids && n >= (adult ? 2 : 3)) ? [[150, 540, 150, 44]] : [];
  // Pinchos en el suelo (normal desde el nivel 4; adulto desde el 3
  // y con un pincho extra): se pueden saltar por encima o pasar en
  // forma normal (que solo reaparece). El pincho extra de adulto va
  // antes de la colina, para no quedar enterrado en ella.
  const spikes = (!kids && n >= (adult ? 3 : 4))
    ? [{ x: 520 + Math.floor(rnd() * 60), y: GROUND_Y - 16, w: 44, h: 16 }]
        .concat(adult ? [{ x: 200 + Math.floor(rnd() * 30), y: GROUND_Y - 16, w: 44, h: 16 }] : [])
    : [];
  // Botón pesado + compuerta en la puerta (normal y adulto, desde
  // el 6): el botón está en el suelo del camino; la compuerta tapa
  // pesa: no lo activa. La compuerta queda abierta una vez activada.
  const door = { x: houseX - 22, y: houseY - 66, w: 44, h: 66 };
  const button = (!kids && n >= 6)
    ? { x: 470 + Math.floor(rnd() * 60), y: GROUND_Y - 8, w: 56, h: 8, pressed: false }
    : null;
  const gate = (!kids && n >= 6)
    ? { x: door.x - 6, y: door.y, w: 56, h: 66, open: false }
    : null;
  // ---- Elementos estilo Red Ball 4 (solo normal y adulto) ----
  // En Kids el mundo se queda limpio: sin rampas, resortes, estrellas
  // ni checkpoints (solo cambia la animación).
  const slopes = [];
  const springs = [];
  const stars = [];
  const checkpoints = [];
  const wood = [];
  if (!kids) {
    // Colina en el suelo: dos rampas que forman un bache redondeado
    // (sube hacia la derecha y baja hacia la izquierda). Está después
    // del túnel (para que la cabeza de Pou no choque con la losa al
    // subir) y antes del checkpoint y del botón.
    slopes.push(
      { x: 310, y: GROUND_Y - 40, w: 55, h: 40, dir: 1 },
      { x: 365, y: GROUND_Y - 40, w: 55, h: 40, dir: -1 },
    );
    // Rampa entre escalones: une el final de un escalón con el
    // siguiente, para subir caminando sin saltar el hueco.
    const rampBetween = (a, b) => {
      if (!a || !b) return;
      const x = a[0] + a[2], w = b[0] - x, y = b[1], h = a[1] - b[1];
      if (w >= 50 && h > 10) slopes.push({ x, y, w, h, dir: 1 });
    };
    rampBetween(stepRects[0], stepRects[1]);
    if (n >= 8) rampBetween(stepRects[1], stepRects[2]);
    // Puente de madera: el escalón más largo se dibuja como tablones.
    if (stepRects.length) {
      let longest = stepRects[0];
      for (const s of stepRects) if (s[2] > longest[2]) longest = s;
      wood.push(longest);
    }
    // Resorte en el suelo (desde el nivel 4), a la izquierda del túnel
    // para que el salto no choque con la losa; desde el nivel 9, otro
    // sobre el escalón más alto que no tenga caja encima.
    springs.push({ x: 95, y: GROUND_Y - 16, w: 44, h: 16, anim: 0 });
    if (n >= 9) {
      const free = stepRects.filter(s =>
        !boxes.some(b => b.y === s[1] - 40 && b.x + b.w > s[0] && b.x < s[0] + s[2]));
      const top = free.length ? free[free.length - 1] : null;
      if (top) springs.push({ x: top[0] + top[2] / 2 - 22, y: top[1] - 16, w: 44, h: 16, anim: 0 });
    }
    // 3 estrellas: sobre el primer escalón, sobre el resorte (o sobre
    // la colina en el nivel 3, que aún no tiene resorte) y sobre la
    // plataforma de la casa, junto a su borde izquierdo.
    const s0 = stepRects[0];
    if (s0) stars.push({ x: s0[0] + s0[2] / 2 - 12, y: s0[1] - 70, taken: false });
    if (n >= 4) stars.push({ x: 105, y: GROUND_Y - 316, taken: false });
    else stars.push({ x: 353, y: GROUND_Y - 100, taken: false });
    stars.push({ x: houseX - houseW / 2 + 38, y: houseY - 70, taken: false });
    // Puntos de control (banderas): uno en el suelo antes del botón y,
    // desde el nivel 8, otro sobre el primer escalón.
    checkpoints.push({ x: 430, y: GROUND_Y - 48, w: 24, h: 48, baseY: GROUND_Y, active: false });
    if (n >= 8 && s0) {
      checkpoints.push({ x: s0[0] + s0[2] / 2 - 12, y: s0[1] - 48, w: 24, h: 48, baseY: s0[1], active: false });
    }
  }
  return {
    spawn: { x: 70, y: 580 },
    plats, boxes, moving, ceilings, spikes, button, gate,
    slopes, springs, stars, checkpoints, wood,
    respawn: null,
    house: { x: houseX, platY: houseY },
    hint: '',
  };
}
function doorRect(lv) {
  return { x: lv.house.x - 22, y: lv.house.platY - 66, w: 44, h: 66 };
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
// Rects sólidos extra: techos bajos y compuerta cerrada (son suelo
// para aterrizar y paredes por los lados/por debajo).
function solidRects() {
  if (!world) return [];
  const list = (world.ceilings || []).map(c => ({ x: c[0], y: c[1], w: c[2], h: c[3] }));
  if (world.gate && !world.gate.open) {
    list.push({ x: world.gate.x, y: world.gate.y, w: world.gate.w, h: world.gate.h });
  }
  return list;
}
function allPlats(lv) {
  const extra = (lv.ceilings || []).concat(
    (lv.gate && !lv.gate.open) ? [[lv.gate.x, lv.gate.y, lv.gate.w, lv.gate.h]] : []);
  return lv.plats.concat(lv.moving.map(m => [m.x, m.y, m.w, m.h])).concat(extra);
}

/* ---------- Setup / flujo ---------- */
function setupLevel(idx) {
  level = idx;
  world = buildLevel(idx + 1, gameMode);
  world.boxes = world.boxes.map(b => ({ ...b, vx: 0, vy: 0, ground: false }));
  world.moving = world.moving.map(m => ({ ...m }));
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

function showOnly(id) {
  ['title-screen', 'story-screen', 'mode-screen', 'levels-screen', 'complete-screen', 'fail-screen', 'pause-screen']
    .forEach(s => $(s).classList.toggle('hidden', s !== id));
  if (!id) ['title-screen', 'story-screen', 'mode-screen', 'levels-screen', 'complete-screen', 'fail-screen', 'pause-screen']
    .forEach(s => $(s).classList.add('hidden'));
  // Los ajustes y el emergente del giroscopio son independientes: se cierran al cambiar de pantalla.
  $('gyro-popup').classList.add('hidden');
  $('settings-screen').classList.add('hidden');
  gyroPopupOpen = false;
  settingsOpen = false;
  updateHintVisibility();
}
function showTitle() { state = 'title'; running = false; showOnly('title-screen'); draw(); }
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
    b.textContent = isUnlocked ? String(i + 1) : '🔒';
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
  last = performance.now();
  requestAnimationFrame(loop);
}
function starsFor(s) { return s >= 2000 ? 3 : s >= 1000 ? 2 : 1; }
function completeLevel() {
  running = false;
  state = 'levelComplete';
  completedLevel = level;
  levelStars = starsFor(Math.floor(score));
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
    if (i < levelStars) s.className = 'on';
    starsEl.appendChild(s);
  }
  $('complete-next-btn').style.visibility = level >= LEVEL_COUNT - 1 ? 'hidden' : 'visible';
  showOnly('complete-screen');
  Music.jingle();
}

/* ---------- Física ---------- */
function jump() {
  if (state !== 'playing' || !running || floatMode) return;
  if (player.ground) { player.vy = JUMP_VY; player.ground = false; player.groundPlat = null; }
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
  player.x = clamp(cx - w / 2, 0, W - w);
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
  floatMode = !!on;
  applyPlayerSize();
  if (floatMode) { player.vy = FLOAT_RISE; }
  else if (player.vy < 0) { player.vy = 0; }
  updateFloatButton();
}
function toggleFloat() { setFloat(!floatMode); }
/* Globo reventado por un pincho: nivel fallido (modos normal y adulto).
   El reintento vuelve a empezar en el último checkpoint tocado. */
function burstBalloon() {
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
  $('score').textContent = String(Math.floor(score));
  // La animación de aterrizaje (Kids) se va suavizando.
  squashT = Math.max(0, squashT - dt * 4);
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

  // Dirección horizontal: botones/teclado, joystick por arrastre,
  // o inclinación si el modo es giroscopio. Prioridad: botones/teclado,
  // luego joystick, y el giroscopio solo si no se usa nada más.
  let dirX = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
  if (dirX === 0 && controlScheme === 'drag' && Math.abs(joyX) > 0.12) dirX = joyX;
  if (dirX === 0 && gyroActive()) {
    dirX = Math.abs(tiltX) > 0.12 ? tiltX : 0;
  }
  // --- Modo Kids por apuntado: el dedo manda sobre todo lo demás. ---
  const kidsPointing = gameMode === 'kids' && !!kidsTarget && !celebrating;
  if (celebrating) {
    // Celebración al llegar a casa: sin entrada; la física (salto y
    // gravedad) sigue para el rebote alegre.
    player.vx = 0;
    player.vy = Math.min(player.vy + GRAVITY * dt, 760);
  } else if (kidsPointing) {
    const pcx = player.x + player.w / 2, pcy = player.y + player.h / 2;
    const dx = kidsTarget.x - pcx, dy = kidsTarget.y - pcy;
    if (kidsTarget.y < player.y - 40) {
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
      player.vy = Math.min(player.vy + GRAVITY * dt, 760);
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
    player.vx = dirX * WALK_SPEED;
    player.vy = Math.min(player.vy + GRAVITY * dt, 760);
    if (dirX !== 0) player.face = dirX < 0 ? -1 : 1;
  }
  // Fase del paso (Kids): avanza al caminar, para el squash & stretch.
  if (gameMode === 'kids' && player.ground && Math.abs(player.vx) > 20) {
    walkPhase += Math.abs(player.vx) * dt * 0.055;
  }

  // Integración horizontal + bloqueo lateral simple en cajas.
  const prevX = player.x;
  player.x += player.vx * dt;
  player.x = clamp(player.x, 0, W - player.w);
  for (const b of world.boxes) {
    if (!intersects(player, b)) continue;
    if (floatMode && gameMode !== 'kids') {
      // Sin peso: el globo NO empuja la caja; la caja es sólida por el lado.
      if (player.y + player.h - b.y > 14) player.x = prevX;
      continue;
    }
    // Empuja la caja horizontalmente (como obstáculo/plataforma baja).
    if (player.vx !== 0) {
      const push = player.vx * dt;
      const oldBx = b.x;
      b.x = clamp(b.x + push, 0, W - b.w);
      // Si la caja no pudo moverse (pared), Pou no la atraviesa.
      if (b.x === oldBx) player.x = prevX;
      else if (player.x + player.w > b.x && player.x < b.x + b.w) {
        player.x = player.vx > 0 ? b.x - player.w : b.x + b.w;
      }
    } else if (player.y + player.h - b.y > 10) {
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
  }
  if (!floatMode && player.ground && !wasGround) {
    // Aterrizaje: en Kids Pou se aplasta un instante (squash) y, si está
    // celebrando, vuelve a saltar de alegría.
    if (gameMode === 'kids') squashT = 1;
    if (celebrating) {
      player.vy = -380; player.ground = false; player.groundPlat = null;
    }
  }

  // Gravedad y apoyo de las cajas.
  for (const b of world.boxes) {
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
    b.x = clamp(b.x, 0, W - b.w);
  }

  for (const q of particles) { q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
  particles = particles.filter(q => q.life > 0);

  // Sólidos extra (techos bajos y compuerta cerrada): si Pou los toca
  // por el lado o por debajo, se le empuja hacia fuera por el eje menor.
  for (const s of solidRects()) {
    if (!intersects(player, s)) continue;
    const pl = player.x + player.w - s.x, pr = s.x + s.w - player.x;
    const pu = player.y + player.h - s.y, pd = s.y + s.h - player.y;
    const m = Math.min(pl, pr, pu, pd);
    if (m === pl) player.x = s.x - player.w;
    else if (m === pr) player.x = s.x + s.w;
    else if (m === pu) { player.y = s.y - player.h; player.vy = 0; player.ground = true; }
    else { player.y = s.y + s.h; if (player.vy < 0) player.vy = 0; }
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
      world.respawn = { x: cp.x + cp.w / 2 - NORMAL_W / 2, y: cp.baseY - NORMAL_H };
      showToast('¡Punto de control!');
    }
  }

  // Botón pesado (modos normal y adulto): lo presiona Pou NORMAL o una
  // caja encima. El globo no pesa y no lo activa. Al presionarse, la
  // compuerta queda abierta para siempre en ese intento del nivel.
  if (world.button && world.gate && !world.gate.open) {
    const b = world.button;
    const zone = { x: b.x - 4, y: b.y - 14, w: b.w + 8, h: 16 };
    const byBox = world.boxes.some(bx => intersects(bx, { x: b.x, y: b.y - 10, w: b.w, h: 12 }));
    const byPou = !floatMode && intersects(player, zone);
    if (byPou || byBox) {
      world.button.pressed = true;
      world.gate.open = true;
      showToast('¡Compuerta abierta!');
    }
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
function loop(t) {
  if (!running) return;
  const dt = Math.min(0.033, Math.max(0.001, (t - last) / 1000));
  last = t;
  update(dt);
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
function drawPlatform(x, y, w, h) {
  // Colina estilo Red Ball 4: borde superior verde redondeado y tierra
  // marrón con motas.
  const r = Math.min(10, h / 2, w / 2);
  ctx.fillStyle = '#6b3f1d'; ctx.fillRect(x, y + 6, w, h);          // tierra
  ctx.fillStyle = '#a76a3c'; ctx.fillRect(x, y + 3, w, h - 3);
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
  ctx.fillStyle = '#c89a5a'; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 3; ctx.strokeRect(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3);
  ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + b.w, b.y + b.h);
  ctx.moveTo(b.x + b.w, b.y); ctx.lineTo(b.x, b.y + b.h); ctx.stroke();
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(b.x + 4, b.y + 4, 6, 6); ctx.fillRect(b.x + b.w - 10, b.y + 4, 6, 6);
  ctx.fillRect(b.x + 4, b.y + b.h - 10, 6, 6); ctx.fillRect(b.x + b.w - 10, b.y + b.h - 10, 6, 6);
}
function drawHouse(hx, platY) {
  // Casa beige con tejado marrón, sobre su plataforma.
  // Chimenea con humo animado
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(hx + 28, platY - 132, 16, 32);
  ctx.fillStyle = '#6b3f1d';
  ctx.fillRect(hx + 25, platY - 136, 22, 6);
  for (let i = 0; i < 3; i++) {
    const rise = (elapsed * 14 + i * 24) % 72;
    ctx.globalAlpha = Math.max(0, 0.45 - i * 0.13 - rise * 0.003);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(hx + 36 + Math.sin(elapsed + i * 2) * 4, platY - 142 - rise, 6 + i * 2, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#f1d29a'; ctx.fillRect(hx - 52, platY - 62, 104, 62);
  ctx.strokeStyle = '#c8a06a'; ctx.lineWidth = 2; ctx.strokeRect(hx - 52, platY - 62, 104, 62);
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.moveTo(hx - 64, platY - 60); ctx.lineTo(hx, platY - 108); ctx.lineTo(hx + 64, platY - 60); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5e3a17'; ctx.lineWidth = 3; ctx.stroke();
  // Tejas del tejado
  ctx.strokeStyle = '#6b3f1d'; ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(hx + i * 20 - 8, platY - 78 - Math.abs(i) * -8); ctx.lineTo(hx + i * 20 + 8, platY - 78 - Math.abs(i) * -8); ctx.stroke();
  }
  // Ventanas con cruz
  ctx.fillStyle = '#fff0c4';
  ctx.fillRect(hx - 42, platY - 48, 18, 18); ctx.fillRect(hx + 24, platY - 48, 18, 18);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
  ctx.strokeRect(hx - 42, platY - 48, 18, 18); ctx.strokeRect(hx + 24, platY - 48, 18, 18);
  ctx.beginPath();
  ctx.moveTo(hx - 33, platY - 48); ctx.lineTo(hx - 33, platY - 30);
  ctx.moveTo(hx - 42, platY - 39); ctx.lineTo(hx - 24, platY - 39);
  ctx.moveTo(hx + 33, platY - 48); ctx.lineTo(hx + 33, platY - 30);
  ctx.moveTo(hx + 24, platY - 39); ctx.lineTo(hx + 42, platY - 39);
  ctx.stroke();
  // Flores junto a la puerta
  const flowerAt = (fx, col) => {
    ctx.strokeStyle = '#2f7d32'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(fx, platY); ctx.lineTo(fx, platY - 10); ctx.stroke();
    ctx.fillStyle = col;
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(fx + Math.cos(a) * 4, platY - 12 + Math.sin(a) * 4, 3, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#ffd93b';
    ctx.beginPath(); ctx.arc(fx, platY - 12, 2.6, 0, 7); ctx.fill();
  };
  flowerAt(hx - 46, '#ff6b9d'); flowerAt(hx + 46, '#ff9f1c');
  // Puerta en arco (marrón)
  const d = doorRect(world);
  ctx.fillStyle = '#6b4423';
  ctx.beginPath();
  ctx.moveTo(d.x, d.y + d.h);
  ctx.lineTo(d.x, d.y + 18);
  ctx.arc(d.x + d.w / 2, d.y + 18, d.w / 2, Math.PI, 0);
  ctx.lineTo(d.x + d.w, d.y + d.h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd77c'; ctx.beginPath(); ctx.arc(d.x + d.w - 8, d.y + 42, 3, 0, 7); ctx.fill();
}
function drawSpikes() {
  for (const s of (world.spikes || [])) {
    ctx.fillStyle = '#aab8c4'; ctx.strokeStyle = '#5d6b76'; ctx.lineWidth = 2;
    const n = Math.max(2, Math.round(s.w / 14));
    for (let i = 0; i < n; i++) {
      const x0 = s.x + (i * s.w) / n, x1 = s.x + ((i + 1) * s.w) / n;
      ctx.beginPath();
      ctx.moveTo(x0, s.y + s.h); ctx.lineTo((x0 + x1) / 2, s.y); ctx.lineTo(x1, s.y + s.h);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }
}
function drawButton() {
  const b = world.button;
  if (!b) return;
  const y = b.pressed ? b.y + 3 : b.y;
  ctx.fillStyle = b.pressed ? '#c99327' : '#ffd93b';
  ctx.strokeStyle = '#8a6d1f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(b.x, y, b.w, b.pressed ? 5 : 8, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#8a6d1f';
  ctx.beginPath(); ctx.arc(b.x + b.w / 2, y + (b.pressed ? 2.5 : 4), 2, 0, 7); ctx.fill();
}
function drawGate() {
  const gt = world.gate;
  if (!gt || gt.open) return;
  ctx.fillStyle = '#b83e36'; ctx.fillRect(gt.x, gt.y, gt.w, gt.h);
  ctx.fillStyle = '#ffd77c';
  for (let y = gt.y + 6; y < gt.y + gt.h; y += 16) ctx.fillRect(gt.x + 4, y, gt.w - 8, 6);
  ctx.strokeStyle = '#7a1500'; ctx.lineWidth = 2;
  ctx.strokeRect(gt.x + 1, gt.y + 1, gt.w - 2, gt.h - 2);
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
  if (kids && !floatMode && player.ground && Math.abs(player.vx) > 20) {
    ctx.rotate(clamp(player.vx / WALK_SPEED, -1, 1) * 0.08);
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
    }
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
    const blink = kids && (elapsed % 3.6) < 0.12;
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
  for (const p of world.plats) {
    // El escalón más largo de algunos niveles es un puente de madera.
    if ((world.wood || []).includes(p)) drawWoodBridge(p[0], p[1], p[2], p[3]);
    else drawPlatform(p[0], p[1], p[2], p[3]);
  }
  for (const s of (world.slopes || [])) drawSlope(s);
  for (const m of world.moving) drawPlatform(m.x, m.y, m.w, m.h);
  for (const c of (world.ceilings || [])) drawPlatform(c[0], c[1], c[2], c[3]);
  for (const b of world.boxes) drawBox(b);
  for (const sp of (world.springs || [])) drawSpring(sp);
  for (const st of (world.stars || [])) if (!st.taken) drawStar(st);
  for (const cp of (world.checkpoints || [])) drawCheckpoint(cp);
  drawSpikes();
  drawButton();
  drawHouse(world.house.x, world.house.platY);
  drawGate();
  drawPou();
  for (const q of particles) {
    if (q.life <= 0) continue;
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
    ctx.fillStyle = '#e2fbff';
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

/* ---------- Música (WebAudio simple, melodía alegre en bucle) ---------- */
const Music = (() => {
  let ac = null, timer = null, step = 0;
  const NOTES = [523, 659, 784, 659, 587, 698, 880, 784, 659, 784, 1047, 784, 880, 784, 659, 587];
  function note(freq, when, dur) {
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.08, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(when); o.stop(when + dur + 0.05);
  }
  function start() {
    if (!musicOn || timer) return;
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      const tick = () => {
        if (!musicOn) return;
        note(NOTES[step % NOTES.length], ac.currentTime, 0.42);
        step++;
        timer = setTimeout(tick, 300);
      };
      tick();
    } catch (e) { /* sin audio disponible */ }
  }
  function stop() { if (timer) { clearTimeout(timer); timer = null; } }
  function jingle() {
    if (!musicOn) return;
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
      [523, 659, 784, 1047].forEach((f, i) => note(f, ac.currentTime + i * 0.12, 0.3));
    } catch (e) {}
  }
  return {
    start, stop, jingle,
    toggle() {
      musicOn = !musicOn;
      const b = $('pause-music-btn');
      if (b) {
        b.classList.toggle('off', !musicOn);
        b.setAttribute('aria-pressed', String(musicOn));
        b.textContent = musicOn ? '♪ MÚSICA: ON' : '♪ MÚSICA: OFF';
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
bindHold('jump-btn', () => { jump(); }, () => {});
$('float-btn').addEventListener('pointerdown', e => {
  if (editing) return; // en modo edición el botón se arrastra, no actúa
  e.preventDefault();
  toggleFloat();
  Music.start();
});

/* ---------- Botones de pantallas ---------- */
/* Flujo: Título → Modo → Historia → Niveles. */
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
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) e.preventDefault();
  if (e.repeat) return;
  if (e.key === 'ArrowLeft' || e.key === 'a') leftHeld = true;
  if (e.key === 'ArrowRight' || e.key === 'd') rightHeld = true;
  if (e.key === 'ArrowUp' || e.key === 'w' || e.key === ' ') jump();
  const k = e.key.toLowerCase();
  if (k === 'z' || k === 'x') toggleFloat(); // Z es la original; X es alias
  if (e.key === 'Escape' || e.key === 'p') {
    if (state === 'playing') pauseGame(); else if (state === 'paused') resumeGame();
  }
  if (state === 'title' && e.key === 'Enter') showMode();
});
window.addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') leftHeld = false;
  if (e.key === 'ArrowRight' || e.key === 'd') rightHeld = false;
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
  if (!document.hidden) { updateLandscapeMode(); lockLandscape(); }
});
window.addEventListener('pageshow', () => { updateLandscapeMode(); lockLandscape(); });

loadProgress();
loadBtnLayout();
updateBestLabels();
applyControlMode();
applyControlScheme();
applyGameMode();
applyBtnLayout();
buildBtnSizeList();
setupJoystick();
setupKidsPointing();
for (const d of BTN_DEFS) setupEditDrag(d.id);
setupLevel(0);
showTitle();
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
  startLevel, setupLevel, update, jump, toggleFloat, completeLevel,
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
  setGameMode, showMode, showLevels, showStory, showTitle,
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
  get starsCollected() { return starsCollected; },
  get squashT() { return squashT; },
  get walkPhase() { return walkPhase; },
  get celebrating() { return celebrating; },
  get pendingSpawn() { return pendingSpawn; },
  get respawnPoint() { return world && world.respawn ? { ...world.respawn } : null; },
  updateStarHud,
};
})();
