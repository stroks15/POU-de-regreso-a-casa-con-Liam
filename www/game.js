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
   Anti-vuelo (v2.3.1, solo adulto): pilares desde arriba, corrientes
   descendentes que empujan el globo abajo y gastan aire extra,
   volador cuidando la ruta alta y aire que SOLO se recarga en el
   suelo (no en plataformas altas): no se pasa el nivel solo volando,
   hay que bajar, caminar/saltar y flotar con precisión por tramos.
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
let unlocked = 1;                // compatibilidad: máximo de los tres modos
/* Desbloqueo POR MODO (v2.2.0, pedido de Edgar): pasar un nivel en
   Kids solo desbloquea en Kids; Normal y Adulto llevan su propio
   progreso. Migración: el guardado viejo era compartido, así que
   lo ya desbloqueado se concede a los tres modos (nadie pierde
   niveles) y desde ahí cada modo avanza por separado. */
let unlockedByMode = { kids: 1, normal: 1, adult: 1 };
let starsByMode = {
  kids: new Array(LEVEL_COUNT).fill(0),
  normal: new Array(LEVEL_COUNT).fill(0),
  adult: new Array(LEVEL_COUNT).fill(0),
};
function syncUnlockedCompat() {
  unlocked = Math.max(unlockedByMode.kids, unlockedByMode.normal, unlockedByMode.adult);
  levelStarsByLevel = starsByMode[gameMode] || starsByMode.normal;
}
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
  // (el cuerpo sigue abajo; aquí solo se anota el cambio de modo)
  gameMode = (mode === 'kids') ? 'kids' : (mode === 'adult') ? 'adult' : 'normal';
  syncUnlockedCompat();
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
const SAVE_VERSION = 3; // v3: desbloqueo y estrellas por modo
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
  const legacyUnlocked = Number.isInteger(p.unlocked) ? clamp(p.unlocked, 1, LEVEL_COUNT)
    : Number.isInteger(p.current_level) ? clamp(p.current_level, 1, LEVEL_COUNT) : 1;
  if (p.unlockedByMode && typeof p.unlockedByMode === 'object') {
    for (const m of ['kids', 'normal', 'adult']) {
      unlockedByMode[m] = Number.isInteger(p.unlockedByMode[m])
        ? clamp(p.unlockedByMode[m], 1, LEVEL_COUNT) : legacyUnlocked;
    }
  } else {
    // Guardado compartido anterior: se concede a los tres modos.
    unlockedByMode = { kids: legacyUnlocked, normal: legacyUnlocked, adult: legacyUnlocked };
  }
  if (Number.isInteger(p.totalScore)) totalScore = Math.max(0, p.totalScore);
  if (Number.isInteger(p.best)) best = Math.max(best, p.best);
  else if (Number.isInteger(p.high_score)) best = Math.max(best, p.high_score);
  if (Number.isInteger(p.total_time_played)) timePlayed = Math.max(0, p.total_time_played);
  const cleanStars = arr => Array.from({ length: LEVEL_COUNT }, (_, i) =>
    clamp(Array.isArray(arr) && Number.isInteger(arr[i]) ? arr[i] : 0, 0, 3));
  if (p.starsByMode && typeof p.starsByMode === 'object') {
    for (const m of ['kids', 'normal', 'adult']) starsByMode[m] = cleanStars(p.starsByMode[m]);
  } else if (Array.isArray(p.levelStars)) {
    const legacy = cleanStars(p.levelStars);
    starsByMode = { kids: legacy.slice(), normal: legacy.slice(), adult: legacy.slice() };
  }
  syncUnlockedCompat();
}
function saveProgress() {
  if (progressFromNewer) return; // no pisar un guardado más nuevo
  syncUnlockedCompat();
  const data = {
    version: SAVE_VERSION,
    unlocked, unlockedByMode: { ...unlockedByMode },
    starsByMode: {
      kids: starsByMode.kids.slice(), normal: starsByMode.normal.slice(), adult: starsByMode.adult.slice(),
    },
    totalScore, best, levelStars: levelStarsByLevel.slice(),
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
    const remote = clamp(data.current_level || 1, 1, LEVEL_COUNT);
    for (const m of ['kids', 'normal', 'adult']) unlockedByMode[m] = Math.max(unlockedByMode[m], remote);
    syncUnlockedCompat();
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
    ? 'Giroscopio detectado ✓. Solo sirve para flotar: inclina hacia adelante para inflarte, a los lados para dirigir la flotación y hacia atrás para bajar. Caminar es con botones.'
    : 'Giroscopio no detectado en este teléfono: se usan los botones.';
}
function setControlMode(mode) {
  controlMode = (mode === 'gyro') ? 'gyro' : 'buttons';
  hasStoredChoice = true;
  try { localStorage.setItem('pou-control-mode', controlMode); } catch (e) {}
  applyControlMode();
  if (gyroActive() && state === 'playing') {
    showToast('Giroscopio activo: solo para flotar. Inclina hacia adelante para inflarte');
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
  // v2.2.0: Kids conserva sus niveles de siempre; Normal y Adulto
  // tienen niveles TOTALMENTE distintos (diseños propios por modo,
  // no recoloreos), generados por arquetipos con dificultad creciente.
  if (!kids) return modeLevel(n, adult);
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
      hint: 'Muévete con las flechas y salta · Pulsa INFLARSE (Z) para inflarte y subir · ¡Llega a la casa!',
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
/* ---------- Niveles propios por modo (v2.2.0) ----------
   Kids conserva HAND_LEVELS. Normal y Adulto se construyen con
   arquetipos DISTINTOS entre sí y de Kids (24 niveles cada uno,
   4 mundos de 6): Normal sube la dificultad con fosos, elevadores,
   ruedas y enemigos estilo Red Ball 4 / Mario; Adulto exige lógica
   (caja/roca sobre el botón en orden, rutas) y flotar con precisión
   entre pinchos y techos, con viento y aire limitado. La dificultad
   crece por mundo: enemigos más rápidos, más pinchos y jefes al
   cerrar los mundos 2 y 4 en Normal y cada mundo en Adulto. */
function modeLevel(n, adult) {
  const world = Math.floor((n - 1) / 6);       // 0..3
  const idx = (n - 1) % 6;                     // arquetipo del mundo
  const dif = world + idx / 6;                 // 0..~3,83
  const spd = 0.8 + dif * 0.22;                // velocidad enemigos
  const G = GROUND_Y;
  const base = {
    spawn: { x: 70, y: 580 }, plats: [], boxes: [], moving: [], ceilings: [],
    spikes: [], button: null, gate: null, slopes: [], springs: [], stars: [],
    checkpoints: [], wood: [], rocks: [], enemies: [], fans: [], wheels: [],
    hazardStars: [], planks: [], respawn: null, downdrafts: [],
    house: { x: 790, platY: 420 }, hint: '',
  };
  const enemy = (kind, x, y, range, extra) => Object.assign({
    kind, x, y, baseY: y, w: kind === 'jefe' ? 76 : 44, h: kind === 'jefe' ? 66 : 40,
    baseX: x, range, speed: spd * (kind === 'jefe' ? 0.8 : 1), phase: 0,
    sight: 260 + world * 40, chaseSpeed: 82 + dif * 16,
  }, extra || {});
  const stars3 = (a, b, c) => [a, b, c].map(p => ({ x: p[0], y: p[1], taken: false }));
  const gateFor = (house, button) => {
    const door = doorRect({ house });
    const colors = [
      { main: '#ffb400', dark: '#8a5a00', light: '#ffd77c' },
      { main: '#e33d1e', dark: '#7a1500', light: '#ff9a7a' },
      { main: '#2aa9f2', dark: '#1a4d7a', light: '#7ed0f7' },
      { main: '#8a4df2', dark: '#4a1a8a', light: '#c49aff' },
    ];
    const color = colors[n % colors.length];
    return {
      button: { x: button.x, y: button.y, w: 56, h: 8, pressed: false, color },
      gate: { x: door.x - 6, y: door.y, w: door.w + 12, h: door.h, open: false, openT: 0, color },
    };
  };
  const cp = (x, baseY) => ({ x, y: baseY - 48, w: 24, h: 48, baseY, active: false });
  /* Anti-vuelo (v2.3.1, solo Adulto): la ruta alta queda cerrada por
     pilares de piedra desde arriba, corrientes descendentes (empujan
     el globo abajo y gastan aire extra) y un volador patrullando
     arriba. Sumado al aire de 4 s que solo se recarga en el suelo,
     ningún nivel Adulto se pasa solo volando: hay que bajar a
     caminar/saltar, resolver lo de abajo y flotar por tramos. */
  const antiVuelo = (sc, variante) => {
    const V = [
      { pilares: [[285, 0, 84, 205], [605, 0, 84, 255]],
        corrientes: [{ x: 385, y: 0, w: 200, h: 310 }, { x: 705, y: 0, w: 140, h: 230 }],
        volador: [480, 185] },
      { pilares: [[240, 0, 84, 255], [640, 0, 84, 205]],
        corrientes: [{ x: 340, y: 0, w: 280, h: 280 }],
        volador: [500, 175] },
      { pilares: [[330, 0, 84, 230], [660, 0, 84, 285]],
        corrientes: [{ x: 430, y: 0, w: 210, h: 320 }, { x: 120, y: 0, w: 150, h: 220 }],
        volador: [540, 195] },
    ][variante % 3];
    sc.ceilings = (sc.ceilings || []).concat(V.pilares);
    sc.downdrafts = V.corrientes.map(c => ({ ...c }));
    sc.enemies = (sc.enemies || []).concat([
      enemy('volador', V.volador[0], V.volador[1], 115, { ampY: 36, antiVuelo: true }),
    ]);
    return sc;
  };

  if (!adult) {
    /* ===== NORMAL: diseños propios, dificultad mayor que Kids ===== */
    if (idx === 0) { // Colinas y resortes con jabalí
      base.plats = [[0, G, 960, 80], [180, 540, 150, 20], [400, 460, 150, 20], [660, 420, 260, 44]];
      base.slopes = [{ x: 300, y: G - 40, w: 55, h: 40, dir: 1 }, { x: 355, y: G - 40, w: 55, h: 40, dir: -1 }];
      base.springs = [{ x: 520, y: G - 16, w: 44, h: 16, anim: 0 }];
      base.boxes = [{ x: 120, y: G - 44, w: 44, h: 44 }];
      base.spikes = [{ x: 600, y: G - 16, w: 44 + world * 22, h: 16 }];
      base.enemies = [enemy('jabali', 430, G - 40, 110)];
      if (world >= 2) base.enemies.push(enemy('saltador', 700, G - 40, 70, { ampY: 95 }));
      base.stars = stars3([240, 470], [530, 320], [700, 350]);
      base.hint = 'NORMAL · Colinas: usa el resorte y cuidado con el jabalí que patrulla';
    } else if (idx === 1) { // Fosos con pinchos y plataforma móvil
      base.plats = [[0, G, 300, 80], [620, G, 340, 80], [300, 700, 320, 20],
        [660, 420, 260, 44], [150, 520, 130, 20]];
      base.moving = [{ x: 400, y: 500, w: 120, h: 18, axis: 'x', baseX: 400, ampX: 85, speed: 0.8 + world * 0.15, color: 'blue' }];
      base.spikes = [{ x: 330, y: 684, w: 260, h: 16 }];
      base.boxes = [{ x: 700, y: G - 44, w: 44, h: 44 }];
      base.checkpoints = [cp(250, G)];
      base.enemies = [enemy(world >= 1 ? 'saltador' : 'jabali', 760, G - 40, 80, { ampY: 100 })];
      base.stars = stars3([200, 450], [455, 420], [700, 350]);
      base.hint = 'NORMAL · Cruza el foso de pinchos en la plataforma móvil o flotando';
    } else if (idx === 2) { // Elevadores y ventiladores con volador
      base.plats = [[0, G, 960, 80], [660, 380, 260, 44], [180, 500, 140, 20], [430, 430, 140, 20]];
      base.house = { x: 790, platY: 380 };
      base.moving = [
        { x: 330, y: 430, w: 110, h: 18, baseY: 430, amp: 70, speed: 0.9 + world * 0.15, color: 'yellow' },
        { x: 580, y: 330, w: 110, h: 18, baseY: 330, amp: 45, speed: 1.0, color: 'orange' },
      ];
      base.fans = [{ x: 120, y: G - 56, w: 56, h: 56 }];
      base.spikes = [{ x: 470, y: G - 16, w: 66 + world * 22, h: 16 }];
      base.enemies = [enemy(world >= 1 ? 'volador' : 'jabali', 500, 300, 120, { ampY: 48 })];
      if (world >= 3) base.enemies.push(enemy('jabali', 300, G - 40, 100));
      base.stars = stars3([140, 330], [500, 360], [700, 310]);
      base.hint = 'NORMAL · Elevadores y ventilador: el volador cuida el aire, calcula tu flotación';
    } else if (idx === 3) { // Rueda giratoria y pinchos móviles
      base.plats = [[0, G, 960, 80], [400, 320, 170, 44], [170, 520, 140, 20], [660, 520, 140, 20]];
      base.house = { x: 485, platY: 320 };
      base.wheels = [{ cx: 485, cy: 510, r: 78, len: 156, angle: 0, speed: 0.5 + world * 0.12 }];
      base.boxes = [{ x: 120, y: G - 44, w: 44, h: 44 }, { x: 800, y: G - 44, w: 44, h: 44 }];
      base.enemies = [enemy('pinchos', 300, G - 40, 130), enemy('jabali', 680, G - 40, 90)];
      base.checkpoints = [cp(230, G)];
      base.stars = stars3([230, 450], [485, 250], [720, 450]);
      base.hint = 'NORMAL · La rueda te sube a la casa; los pinchos móviles no perdonan el suelo';
    } else if (idx === 4) { // Botón y compuerta con perseguidor
      base.plats = [[0, G, 960, 80], [660, 420, 260, 44], [220, 520, 140, 20], [440, 460, 140, 20]];
      base.boxes = [{ x: 300, y: G - 44, w: 44, h: 44 }];
      const g = gateFor(base.house, { x: 560, y: G - 8 });
      base.button = g.button; base.gate = g.gate;
      base.spikes = [{ x: 640, y: G - 16, w: 44, h: 16 }];
      base.enemies = [enemy(world >= 2 ? 'perseguidor' : 'jabali', 460, G - 40, 120)];
      base.checkpoints = [cp(180, G)];
      base.stars = stars3([280, 450], [500, 390], [700, 350]);
      base.hint = 'NORMAL · Empuja la caja sobre el botón para abrir la compuerta de la casa';
    } else { // Cierre de mundo: combo y jefe en mundos 2 y 4
      base.plats = [[0, G, 320, 80], [600, G, 360, 80], [320, 700, 280, 20],
        [660, 400, 260, 44], [420, 520, 130, 20], [180, 460, 120, 20]];
      base.house = { x: 790, platY: 400 };
      base.moving = [{ x: 300, y: 380, w: 110, h: 18, axis: 'x', baseX: 300, ampX: 70, speed: 0.9, color: 'blue' }];
      base.spikes = [{ x: 340, y: 684, w: 240, h: 16 }, { x: 640, y: G - 16, w: 44, h: 16 }];
      base.boxes = [{ x: 840, y: G - 44, w: 44, h: 44 }];
      base.checkpoints = [cp(250, G), cp(470, 520)];
      const jefe = world === 1 || world === 3;
      base.enemies = jefe
        ? [enemy('jefe', 730, G - 66, 85), enemy('volador', 460, 330, 90, { ampY: 42 })]
        : [enemy('perseguidor', 720, G - 40, 100), enemy('saltador', 460, 480, 55, { ampY: 80 })];
      base.stars = stars3([230, 390], [475, 450], [700, 330]);
      base.hint = jefe
        ? 'NORMAL · ¡JEFE DE MUNDO! El Pou gigante custodia la casa: pasa cuando se aleje'
        : 'NORMAL · Cierre de mundo: foso, perseguidor y saltador en un solo nivel';
    }
    base.trunk = null; base.screens = null; base.screenIndex = 0; base.screenCount = 1;
    return base;
  }

  /* ===== ADULTO: lógica, flotar preciso y la mayor dificultad ===== */
  if (idx === 0) { // Lógica: caja en orden con túnel y perseguidor
    base.plats = [[0, G, 960, 80], [660, 420, 260, 44], [240, 500, 140, 20], [460, 440, 140, 20]];
    base.ceilings = [[150, 540, 150, 44]];
    base.boxes = [{ x: 380, y: G - 44, w: 44, h: 44 }, { x: 820, y: G - 44, w: 44, h: 44 }];
    const g = gateFor(base.house, { x: 580, y: G - 8 });
    base.button = g.button; base.gate = g.gate;
    base.spikes = [{ x: 660, y: G - 16, w: 66, h: 16 }];
    base.enemies = [enemy('perseguidor', 480, G - 40, 130)];
    if (world >= 2) base.enemies.push(enemy('pinchos', 260, G - 40, 90));
    base.checkpoints = [cp(200, G)];
    base.stars = stars3([300, 430], [520, 370], [700, 350]);
    base.hint = 'ADULTO · Lógica: desinflado por el túnel, caja al botón y ojo con el perseguidor';
  } else if (idx === 1) { // Flotar con precisión entre pinchos y techo
    base.plats = [[0, G, 240, 80], [720, G, 240, 80], [240, 700, 480, 20], [660, 420, 260, 44]];
    base.ceilings = [[240, 430, 480, 40]];
    base.spikes = [{ x: 250, y: 684, w: 460, h: 16 }];
    base.enemies = [enemy('volador', 480, 560, 150, { ampY: 34 })];
    if (world >= 1) base.enemies.push(enemy('pinchos', 800, G - 40, 70));
    base.checkpoints = [cp(190, G), cp(760, G)];
    base.stars = stars3([360, 540], [480, 520], [700, 350]);
    base.hint = 'ADULTO · Flota con precisión por el corredor: pinchos abajo, techo arriba y aire justo';
  } else if (idx === 2) { // Roca, ventilador y orden de acciones
    base.plats = [[0, G, 960, 80], [660, 420, 260, 44], [200, 480, 170, 20], [460, 400, 140, 20]];
    base.rocks = [{ x: 280, y: 452, r: 28 }];
    const g = gateFor(base.house, { x: 560, y: G - 8 });
    base.button = g.button; base.gate = g.gate;
    base.fans = [{ x: 120, y: G - 56, w: 56, h: 56 }];
    base.spikes = [{ x: 640, y: G - 16, w: 88, h: 16 }];
    base.enemies = [enemy('saltador', 470, G - 40, 90, { ampY: 110 }),
      enemy('pinchos', 300, G - 40, 100)];
    base.checkpoints = [cp(430, G)];
    base.stars = stars3([140, 320], [520, 330], [700, 350]);
    base.hint = 'ADULTO · Baja la roca y déjala sobre el botón; el ventilador ayuda, el saltador no';
  } else if (idx === 3) { // Viento, fosos y voladores, casa al centro
    base.plats = [[0, G, 280, 80], [680, G, 280, 80], [280, 700, 400, 20],
      [400, 300, 170, 44], [180, 500, 120, 20], [660, 500, 120, 20]];
    base.house = { x: 485, platY: 300 };
    base.moving = [
      { x: 300, y: 420, w: 110, h: 18, axis: 'x', baseX: 300, ampX: 75, speed: 0.95, color: 'orange' },
      { x: 560, y: 420, w: 110, h: 18, axis: 'x', baseX: 560, ampX: 75, speed: 0.95, color: 'blue' },
    ];
    base.spikes = [{ x: 300, y: 684, w: 360, h: 16 }];
    base.enemies = [enemy('volador', 380, 360, 110, { ampY: 50 }),
      enemy('volador', 590, 360, 110, { ampY: 50 })];
    if (world >= 2) base.enemies.push(enemy('perseguidor', 800, G - 40, 80));
    base.checkpoints = [cp(220, G)];
    base.stars = stars3([230, 430], [485, 230], [710, 430]);
    base.hint = 'ADULTO · Viento en contra y dos voladores: infla solo lo justo para no quedarte sin aire';
  } else if (idx === 4) { // Doble ruta: lógica abajo, precisión arriba
    base.plats = [[0, G, 960, 80], [660, 420, 260, 44], [200, 520, 140, 20], [420, 460, 140, 20]];
    base.ceilings = [[380, 300, 260, 36]];
    base.boxes = [{ x: 300, y: G - 44, w: 44, h: 44 }];
    const g = gateFor(base.house, { x: 560, y: G - 8 });
    base.button = g.button; base.gate = g.gate;
    base.spikes = [{ x: 420, y: 444, w: 120, h: 16 }, { x: 660, y: G - 16, w: 66, h: 16 }];
    base.enemies = [enemy('perseguidor', 480, G - 40, 120),
      enemy('pinchos', 260, G - 40, 80)];
    if (world >= 3) base.enemies.push(enemy('volador', 510, 380, 90, { ampY: 30 }));
    base.checkpoints = [cp(180, G), cp(470, 460)];
    base.stars = stars3([260, 450], [510, 370], [700, 350]);
    base.hint = 'ADULTO · Dos rutas: lógica con la caja abajo o flotar preciso arriba; la compuerta manda';
  } else { // Jefe de cada mundo adulto
    base.plats = [[0, G, 320, 80], [600, G, 360, 80], [320, 700, 280, 20],
      [660, 400, 260, 44], [420, 520, 130, 20], [170, 440, 120, 20]];
    base.house = { x: 790, platY: 400 };
    base.moving = [{ x: 290, y: 360, w: 110, h: 18, axis: 'x', baseX: 290, ampX: 70, speed: 1.0, color: 'orange' }];
    base.ceilings = [[150, 540, 140, 44]];
    base.spikes = [{ x: 340, y: 684, w: 240, h: 16 }, { x: 620, y: G - 16, w: 66, h: 16 }];
    base.boxes = [{ x: 850, y: G - 44, w: 44, h: 44 }];
    base.checkpoints = [cp(250, G), cp(475, 520)];
    base.enemies = [enemy('jefe', 740, G - 66, 95),
      enemy('volador', 460, 320, 100, { ampY: 44 })];
    if (world >= 2) base.enemies.push(enemy('saltador', 475, 480, 50, { ampY: 85 }));
    base.stars = stars3([220, 370], [480, 450], [700, 330]);
    base.hint = 'ADULTO · ¡JEFE DE MUNDO! Pou gigante te persigue en su tramo: distráelo y sube a la casa';
  }
  antiVuelo(base, idx);
  base.hint += ' · No se pasa solo volando: baja al suelo a recargar aire';
  /* ===== ADULTO multi-pantalla (v2.3.0, pedido de Edgar) =====
     En 8 niveles la casa NO está en la primera pantalla: hay que
     superar los obstáculos, entrar por el tronco hueco a la
     siguiente pantalla (obstáculos nuevos) y solo en la última
     está la casa. Niveles 5/11/17/23: 2 pantallas; jefes de mundo
     6/12/18/24: 3 pantallas. La pantalla final es el diseño de
     arriba tal cual; las previas son diseños propios. Al morir se
     reinicia la pantalla actual, no todo el nivel. */
  if ([5, 6, 11, 12, 17, 18, 23, 24].includes(n)) {
    const total = idx === 5 ? 3 : 2;
    const previa = (k) => {
      const sc = {
        spawn: { x: 70, y: 580 }, plats: [], boxes: [], moving: [], ceilings: [],
        spikes: [], button: null, gate: null, slopes: [], springs: [], stars: [],
        checkpoints: [], wood: [], rocks: [], enemies: [], fans: [], wheels: [],
        hazardStars: [], planks: [], respawn: null, house: null, downdrafts: [],
        trunk: { x: 806, y: G - 96, w: 118, h: 96 }, hint: '',
      };
      const tipo = (n + k) % 3;
      if (tipo === 0) { // Foso de pinchos + plataforma móvil + saltador
        sc.plats = [[0, G, 300, 80], [620, G, 340, 80], [300, 700, 320, 20],
          [150, 520, 130, 20], [660, 500, 140, 20]];
        sc.moving = [{ x: 400, y: 500, w: 120, h: 18, axis: 'x', baseX: 400, ampX: 85, speed: 0.9 + world * 0.12, color: 'orange' }];
        sc.spikes = [{ x: 330, y: 684, w: 260, h: 16 }];
        sc.enemies = [enemy('saltador', 720, G - 40, 55, { ampY: 100 })];
        sc.checkpoints = [cp(250, G)];
        sc.hint = 'Cruza el foso y entra por el tronco hueco a la siguiente pantalla';
      } else if (tipo === 1) { // Corredor de flotar preciso + volador
        sc.plats = [[0, G, 240, 80], [720, G, 240, 80], [240, 700, 480, 20]];
        sc.ceilings = [[240, 430, 480, 40]];
        sc.spikes = [{ x: 250, y: 684, w: 460, h: 16 }];
        sc.enemies = [enemy('volador', 480, 560, 140, { ampY: 34 })];
        if (world >= 2) sc.enemies.push(enemy('pinchos', 800, 500, 0));
        sc.checkpoints = [cp(190, G)];
        sc.hint = 'Flota con precisión por el corredor y entra por el tronco hueco';
      } else { // Ventilador, rueda y pinchos móviles
        sc.plats = [[0, G, 960, 80], [180, 500, 140, 20], [640, 500, 140, 20]];
        sc.fans = [{ x: 120, y: G - 56, w: 56, h: 56 }];
        sc.wheels = [{ cx: 480, cy: 510, r: 78, len: 156, angle: 0, speed: 0.55 + world * 0.1 }];
        sc.spikes = [{ x: 560, y: G - 16, w: 66, h: 16 }];
        sc.enemies = [enemy('pinchos', 330, G - 40, 90), enemy('jabali', 700, G - 40, 45)];
        sc.springs = [{ x: 250, y: G - 16, w: 44, h: 16, anim: 0 }];
        sc.checkpoints = [cp(430, G)];
        sc.hint = 'Rueda, ventilador y pinchos móviles: el tronco hueco lleva a la siguiente pantalla';
      }
      return antiVuelo(sc, n + k);
    };
    const screens = [];
    for (let k = 0; k < total - 1; k++) screens.push(previa(k));
    base.trunk = null;
    screens.push(base);
    const first = screens[0];
    return Object.assign({}, first, {
      screens, screenIndex: 0, screenCount: total,
      hint: 'Pantalla 1 de ' + total + ' · ' + first.hint,
    });
  }
  base.trunk = null; base.screens = null; base.screenIndex = 0; base.screenCount = 1;
  return base;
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
const SCREEN_KEYS = ['spawn', 'plats', 'boxes', 'moving', 'ceilings', 'spikes',
  'button', 'gate', 'slopes', 'springs', 'stars', 'checkpoints', 'wood', 'rocks',
  'enemies', 'fans', 'wheels', 'hazardStars', 'planks', 'house', 'trunk', 'hint',
  'downdrafts'];
function normalizeScreen(sc) {
  sc.boxes = (sc.boxes || []).map(b => ({ ...b, vx: 0, vy: 0, ground: false }));
  sc.moving = (sc.moving || []).map(m => ({ ...m }));
  sc.rocks = (sc.rocks || []).map(r => ({ ...r, vx: 0, vy: 0, ground: false }));
  sc.enemies = (sc.enemies || []).map(e => ({ ...e, phase: Math.random() * 6.28 }));
  sc.wheels = (sc.wheels || []).map(w => ({ ...w }));
  sc.respawn = null;
  delete sc._allPlats;
  return sc;
}
// Cambia el mundo a otra pantalla del mismo nivel (tronco hueco).
// El reaparecer queda en el inicio de ESA pantalla: al morir se
// reinicia la pantalla actual, no todo el nivel (justo en Adulto).
function applyScreen(i) {
  const sc = world.screens[i];
  for (const k of SCREEN_KEYS) world[k] = sc[k];
  world.screenIndex = i;
  delete world._allPlats;
  world.respawn = { x: sc.spawn.x, y: sc.spawn.y };
  world.hint = 'Pantalla ' + (i + 1) + ' de ' + world.screenCount + ' · ' + sc.hint;
  const hint = $('hint-bar');
  if (hint) hint.textContent = world.hint;
  $('pause-status').textContent = 'Nivel ' + (level + 1) + ' · pantalla ' +
    (i + 1) + ' de ' + world.screenCount + ' · llega a la casa';
  updateHintVisibility();
}
function setupLevel(idx) {
  level = idx;
  world = buildLevel(idx + 1, gameMode);
  if (world.screens) {
    world.screens = world.screens.map(normalizeScreen);
    // Reintento tras reventar: se vuelve a la pantalla donde ibas.
    const scr = (pendingSpawn && pendingSpawn.level === idx && pendingSpawn.screen)
      ? Math.min(pendingSpawn.screen, world.screenCount - 1) : 0;
    for (const k of SCREEN_KEYS) world[k] = world.screens[scr][k];
    world.screenIndex = scr;
    world.respawn = { x: world.spawn.x, y: world.spawn.y };
    world.hint = 'Pantalla ' + (scr + 1) + ' de ' + world.screenCount + ' · ' + world.hint;
  } else {
    normalizeScreen(world);
  }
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
  if (window.Regreso3D) window.Regreso3D.dispose();
  leftHeld = rightHeld = false;
  Music.stop();
  showOnly('selector-screen');
  draw();
}
function chooseVenganza() {
  state = 'venganza'; running = false;
  if (window.Regreso3D) window.Regreso3D.dispose();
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
  syncUnlockedCompat();
  const unlockedMode = unlockedByMode[gameMode] || 1;
  const titleEl = document.querySelector('#levels-screen .levels-title');
  if (titleEl) titleEl.textContent = 'NIVELES · ' + MODE_LABELS[gameMode];
  $('total-score').textContent = String(totalScore);
  updateBestLabels();
  const grid = $('level-grid');
  grid.innerHTML = '';
  for (let i = 0; i < LEVEL_COUNT; i++) {
    const b = document.createElement('button');
    const isUnlocked = i < unlockedMode;
    const st = levelStarsByLevel[i] || 0;
    b.innerHTML = isUnlocked
      ? '<span class="level-num">' + (i + 1) + '</span><span class="level-stars">' +
        '★'.repeat(st) + '<i>' + '★'.repeat(3 - st) + '</i></span>'
      : '🔒';
    b.className = isUnlocked ? (i + 1 < unlockedMode ? 'done' : '') : 'locked';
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
  starsByMode[gameMode][level] = Math.max(starsByMode[gameMode][level] || 0, levelStars);
  totalScore += Math.floor(score);
  best = Math.max(best, totalScore);
  // Solo se desbloquea el siguiente nivel EN EL MODO ESCOGIDO.
  unlockedByMode[gameMode] = Math.max(unlockedByMode[gameMode] || 1,
    Math.min(LEVEL_COUNT, level + 2));
  syncUnlockedCompat();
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
  c2.fillStyle = 'rgba(20,60,110,0.25)';
  c2.beginPath(); c2.ellipse(3, 34, 24, 5, 0, 0, 7); c2.fill();
  const g = c2.createRadialGradient(-11, -16, 4, 0, 2, 46);
  g.addColorStop(0, '#ffe3c2'); g.addColorStop(0.45, '#f2c79b');
  g.addColorStop(0.78, '#e2a66e'); g.addColorStop(1, '#c07f45');
  c2.fillStyle = g; c2.strokeStyle = '#a96f3d'; c2.lineWidth = 2;
  c2.beginPath();
  c2.moveTo(0, -32);
  c2.bezierCurveTo(14, -32, 24, -18, 27, -2);
  c2.bezierCurveTo(29, 14, 24, 28, 12, 31);
  c2.quadraticCurveTo(0, 33, -12, 31);
  c2.bezierCurveTo(-24, 28, -29, 14, -27, -2);
  c2.bezierCurveTo(-24, -18, -14, -32, 0, -32);
  c2.closePath(); c2.fill(); c2.stroke();
  // Brillo suave arriba a la izquierda.
  c2.fillStyle = 'rgba(255,238,214,0.5)';
  c2.beginPath(); c2.ellipse(0, 17, 15, 13, 0, 0, 7); c2.fill();
  c2.fillStyle = 'rgba(255,255,255,0.5)';
  c2.beginPath(); c2.ellipse(-13, -17, 5.5, 10, -0.3, 0, Math.PI * 2); c2.fill();
  c2.fillStyle = 'rgba(255,150,150,0.42)';
  c2.beginPath(); c2.ellipse(-19, -4, 5.5, 3.6, 0, 0, 7); c2.fill();
  c2.beginPath(); c2.ellipse(19, -4, 5.5, 3.6, 0, 0, 7); c2.fill();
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
  pendingSpawn = (world && world.respawn) ? { ...world.respawn, level, screen: world.screenIndex || 0 } : null;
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
    // El aire se gasta flotando y SOLO se recarga en el suelo
    // (anti-vuelo v2.3.1: aterrizar en plataformas altas no recarga,
    // así no se cruza el nivel volando de plataforma en plataforma).
    if (floatMode) {
      airLeft -= dt;
      if (airLeft <= 0) {
        airLeft = 0;
        setFloat(false);
        showToast('¡Sin aire! Pou se desinfló');
      }
    } else if (player.ground && player.y + player.h >= GROUND_Y - 2) {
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
  // Enemigos estilo Red Ball 4 / Mario (Normal y Adulto): cada
  // tipo se mueve distinto. Tocarlos = reventar/respawn como siempre.
  for (const e of world.enemies) {
    e.phase += dt * e.speed;
    const baseY = e.baseY !== undefined ? e.baseY : e.y;
    if (e.kind === 'saltador') {
      e.x = e.baseX + Math.sin(e.phase * 0.7) * e.range;
      e.y = baseY - Math.abs(Math.sin(e.phase * 1.6)) * (e.ampY || 90);
      e.face = Math.cos(e.phase * 0.7) >= 0 ? 1 : -1;
    } else if (e.kind === 'volador') {
      e.x = e.baseX + Math.sin(e.phase) * e.range;
      e.y = baseY + Math.sin(e.phase * 2.3) * (e.ampY || 46);
      e.face = Math.cos(e.phase) >= 0 ? 1 : -1;
    } else if (e.kind === 'pinchos') {
      // Pinchos móviles: van y vienen rápido por el suelo/techo.
      e.x = e.baseX + Math.sin(e.phase * 1.8) * e.range;
      e.y = baseY;
      e.face = Math.cos(e.phase * 1.8) >= 0 ? 1 : -1;
    } else if (e.kind === 'perseguidor' || e.kind === 'jefe') {
      // Persigue a Pou dentro de su tramo; fuera, vuelve a patrullar.
      const pcx = player.x + player.w / 2, ecx = e.x + e.w / 2;
      const cerca = Math.abs(pcx - ecx) < (e.sight || 300) && Math.abs(player.y - e.y) < 190;
      const vel = (e.chaseSpeed || 95) * (e.kind === 'jefe' ? 1.15 : 1);
      if (cerca) {
        e.x += clamp(pcx - ecx, -1, 1) * vel * dt;
        e.face = pcx >= ecx ? 1 : -1;
      } else {
        e.x += clamp((e.baseX + Math.sin(e.phase) * e.range) - e.x, -1, 1) * vel * 0.55 * dt;
        e.face = Math.cos(e.phase) >= 0 ? 1 : -1;
      }
      e.x = clamp(e.x, e.baseX - e.range - 40, e.baseX + e.range + 40);
      e.y = baseY - (e.kind === 'jefe' ? Math.abs(Math.sin(e.phase * 1.3)) * 26 : 0);
    } else { // jabalí patrullero de siempre
      e.x = e.baseX + Math.sin(e.phase) * e.range;
      e.y = baseY;
      e.face = Math.cos(e.phase) >= 0 ? 1 : -1;
    }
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

  // Dirección horizontal: botones/teclado o joystick por arrastre.
  // GIROSCOPIO SOLO PARA FLOTAR (aclaración de Edgar v2.2.0): el
  // sensor de inclinación/orientación NO camina a Pou; solo sirve
  // para inflarse/flotar y, ya flotando, dirigir la flotación.
  let dirX = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
  if (dirX === 0 && controlScheme === 'drag') dirX = applyDeadzone(joyX);
  if (dirX === 0 && gyroActive() && floatMode) dirX = applyDeadzone(tiltX);
  // Inclinar hacia adelante con giroscopio = inflarse y flotar;
  // inclinar fuerte hacia atrás = desinflarse. Sin sensor o sin
  // permiso quedan los botones INFLARSE ◀ ▶ como siempre.
  if (gyroActive() && gameMode !== 'kids' && !celebrating) {
    if (!floatMode && tiltY < -0.38) setFloat(true);
    else if (floatMode && tiltY > 0.72) setFloat(false);
  }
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

  // Corrientes descendentes (anti-vuelo, solo Adulto): empujan el
  // globo hacia abajo y gastan aire extra; a pie no afectan.
  if (gameMode === 'adult' && floatMode) {
    for (const d of (world.downdrafts || [])) {
      if (intersects(player, d)) {
        player.vy = Math.max(player.vy, 150); // la subida del globo no vence la corriente
        airLeft = Math.max(0, airLeft - dt * 0.8);
        if (frame % 4 === 0) {
          particles.push({
            x: d.x + Math.random() * d.w, y: player.y - 10,
            vx: 0, vy: 190 + Math.random() * 80,
            life: 0.35, max: 0.35, size: 2 + Math.random() * 2, color: '#bfe9ff',
          });
        }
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

  // Tronco hueco (Adulto multi-pantalla): al entrar, Pou pasa a la
  // siguiente pantalla con obstáculos nuevos; la casa solo está en
  // la última. Se desinfla, recupera el aire y reaparece a la
  // izquierda de la nueva pantalla.
  if (world.trunk && world.screens && intersects(player, world.trunk)) {
    const next = world.screenIndex + 1;
    if (floatMode) setFloat(false);
    applyScreen(next);
    player.x = world.spawn.x; player.y = world.spawn.y;
    player.vx = 0; player.vy = 0; player.ground = false; player.groundPlat = null;
    airLeft = AIR_MAX; updateAirHud();
    Music.sfx('checkpoint');
    showToast(next === world.screenCount - 1
      ? '¡Por el tronco! Última pantalla: ahí está la casa de Pou'
      : '¡Por el tronco! Pantalla ' + (next + 1) + ' de ' + world.screenCount);
    for (let i = 0; i < 14 && !REDUCED_MOTION; i++) {
      particles.push({
        x: player.x + player.w / 2, y: player.y + player.h / 2,
        vx: (Math.random() - 0.5) * 180, vy: -40 - Math.random() * 120,
        life: 0.5 + Math.random() * 0.3, max: 0.8, size: 2 + Math.random() * 3,
        color: '#a8d97a',
      });
    }
    return;
  }

  // Puerta: al cruzar su parte baja, nivel completado. En modo normal,
  // si hay compuerta, debe estar abierta; en Kids nunca hay compuerta.
  // En Kids, antes de completar, Pou celebra: salta y gira de alegría
  // durante ~1 s y luego se muestra la pantalla de nivel completado.
  if (world.house && intersects(player, doorTriggerRect(world)) && (!world.gate || world.gate.open)) {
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
/* ---------- Utilidades pseudo-3D (v1.3.0) ----------
   Todo el volumen se dibuja en Canvas 2D: cara superior iluminada,
   frente con degradado, lateral oscuro, bisel y sombra proyectada.
   No cambia ninguna colisión: la silueta jugable sigue siendo el
   rectángulo original y la extrusión visual es de pocos píxeles.
   Degradados fijos cacheados para no asignar por frame. */
const DEPTH = 9; // extrusión visual hacia arriba-derecha
const gradCache = new Map();
function linGrad(key, x0, y0, x1, y1, stops) {
  let g = gradCache.get(key);
  if (!g) {
    g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (const [o, c] of stops) g.addColorStop(o, c);
    if (gradCache.size > 60) gradCache.clear();
    gradCache.set(key, g);
  }
  return g;
}
function poly(pts, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath(); ctx.fill();
}
function softShadow(x, y, rx, ry, alpha) {
  if (!Number.isFinite(x + y + rx + ry) || rx <= 0 || ry <= 0) return;
  ctx.fillStyle = 'rgba(24,38,16,' + (alpha || 0.28) + ')';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(24,38,16,' + ((alpha || 0.28) * 0.55) + ')';
  ctx.beginPath(); ctx.ellipse(x, y, rx * 0.68, ry * 0.68, 0, 0, 7); ctx.fill();
}
// Caja pseudo-3D: frente (x,y,w,h), cara superior y lateral derecho
// extruidos DEPTH px hacia arriba-derecha, con bisel de luz.
function box3d(x, y, w, h, front, top, side, d) {
  d = d === undefined ? DEPTH : d;
  poly([x, y, x + d, y - d, x + w + d, y - d, x + w, y], top);           // cara superior
  poly([x + w, y, x + w + d, y - d, x + w + d, y + h - d, x + w, y + h], side); // lateral
  ctx.fillStyle = front; ctx.fillRect(x, y, w, h);                       // frente
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x, y, w, 2);    // bisel de luz
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(x, y, 2, h);
  ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(x, y + h - 3, w, 3);  // sombra inferior
}

/* Fondo a lo ancho de TODO el canvas: sin franjas negras. El cielo usa
   el mismo degradado alineado con el área de juego, y el suelo y los
   árboles se extienden a los lados del mundo (960x720 centrado). */

function drawFullBackground(cw, ch, scale, ox, oy) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // Cielo con profundidad: cenit intenso -> horizonte luminoso.
  const g = ctx.createLinearGradient(0, oy - 40, 0, oy + H * scale);
  g.addColorStop(0, '#0f7fd6'); g.addColorStop(0.45, '#2aa9f2');
  g.addColorStop(0.78, '#7ed0f7'); g.addColorStop(1, '#c9f0ff');
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  const gy = oy + GROUND_Y * scale;
  // Sol 3D con halo, núcleo radial y rayos suaves.
  const sx = cw - 90, sy = 70;
  const halo = ctx.createRadialGradient(sx, sy, 10, sx, sy, 120);
  halo.addColorStop(0, 'rgba(255,236,150,0.85)');
  halo.addColorStop(0.35, 'rgba(255,214,64,0.35)');
  halo.addColorStop(1, 'rgba(255,214,64,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(sx, sy, 120, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,214,64,0.75)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + elapsed * 0.05;
    ctx.beginPath();
    ctx.moveTo(sx + Math.cos(a) * 44, sy + Math.sin(a) * 44);
    ctx.lineTo(sx + Math.cos(a) * 60, sy + Math.sin(a) * 60);
    ctx.stroke();
  }
  const sunG = ctx.createRadialGradient(sx - 12, sy - 14, 4, sx, sy, 38);
  sunG.addColorStop(0, '#fff6c9'); sunG.addColorStop(0.55, '#ffd93b'); sunG.addColorStop(1, '#f5a623');
  ctx.fillStyle = sunG;
  ctx.beginPath(); ctx.arc(sx, sy, 35, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(sx - 13, sy - 16, 11, 7, -0.6, 0, 7); ctx.fill();
  // Nubes con volumen: sombra inferior azulada + cuerpo + brillo.
  for (let i = 0; i < 8; i++) {
    const x = ((i * 173 + 60 - elapsed * 6) % (cw + 220) + cw + 220) % (cw + 220) - 110;
    const y = 50 + (i % 3) * 50;
    const puff = (dx, dy, r) => { ctx.beginPath(); ctx.arc(x + dx, y + dy, r, 0, 7); ctx.fill(); };
    ctx.fillStyle = 'rgba(120,180,230,0.55)';
    puff(2, 10, 25); puff(32, 2, 32); puff(66, 10, 23);
    ctx.fillStyle = 'rgba(255,255,255,0.96)';
    puff(0, 4, 26); puff(30, -6, 34); puff(64, 4, 24); puff(14, 12, 18); puff(48, 12, 16);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    puff(22, -18, 15);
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
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(bx - 6 * flap, by - 2, 3 * flap, 2, -0.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#5a3a00'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(bx, by - 5); ctx.lineTo(bx, by + 5); ctx.stroke();
  }
  // Rayos de sol diagonales muy suaves.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const rx = sx - 130 - i * 150 + Math.sin(elapsed * 0.3 + i) * 12;
    const rg = ctx.createLinearGradient(rx, 0, rx - 190, ch * 0.72);
    rg.addColorStop(0, 'rgba(255,240,180,0.13)'); rg.addColorStop(1, 'rgba(255,240,180,0)');
    poly([rx, -10, rx + 54, -10, rx - 130, ch * 0.72, rx - 196, ch * 0.72], rg);
  }
  ctx.restore();
  // Polen dorado flotando (ambiente, sin asignaciones: posiciones
  // deterministas a partir del tiempo).
  if (!REDUCED_MOTION) {
    for (let i = 0; i < 26; i++) {
      const px = ((i * 149 + elapsed * (12 + (i % 5) * 4)) % (cw + 40) + cw + 40) % (cw + 40) - 20;
      const py = 70 + ((i * 83) % Math.max(80, ch - 190)) + Math.sin(elapsed * 1.3 + i * 1.7) * 13;
      ctx.fillStyle = 'rgba(255,244,190,' + (0.32 + 0.3 * Math.sin(elapsed * 2 + i * 2.3)).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(px, py, 1.6 + (i % 3) * 0.8, 0, 7); ctx.fill();
    }
    // Hojas verdes cayendo con balanceo.
    for (let i = 0; i < 7; i++) {
      const t = (elapsed * 0.055 + i / 7) % 1;
      const lx = ((i * 211 + 60 + Math.sin(elapsed * 1.6 + i * 2) * 34) % (cw + 60) + cw + 60) % (cw + 60) - 30;
      const ly = -16 + t * (gy + 30);
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(Math.sin(elapsed * 2.2 + i * 1.9) * 0.9);
      ctx.fillStyle = i % 2 ? '#63c74d' : '#8be04e';
      ctx.beginPath(); ctx.ellipse(0, 0, 6.5, 3.4, 0.5, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(47,125,50,0.8)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(-5, 2.4); ctx.lineTo(5, -2.4); ctx.stroke();
      ctx.restore();
    }
  }
  // Colinas con degradado y luz de borde (parallax sutil por capas).
  const hill = (count, spacing, speed, radius, top, bottom, phase) => {
    for (let i = 0; i < count; i++) {
      const hx = (((i * spacing + phase - elapsed * speed) % (cw + spacing + 160)) + cw + spacing + 160) % (cw + spacing + 160) - (spacing / 2 + 80);
      const r = radius * scale + 55;
      const hg = ctx.createLinearGradient(0, gy - r, 0, gy);
      hg.addColorStop(0, top); hg.addColorStop(1, bottom);
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.arc(hx, gy, r, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,220,0.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(hx, gy, r - 2, Math.PI * 1.08, Math.PI * 1.55); ctx.stroke();
    }
  };
  hill(4, 340, 4, 170, '#8fd67a', '#5da84e', 0);
  hill(3, 430, 3, 130, '#a5e28c', '#6fbc57', 150);
  // Pinos lejanos con dos caras (luz izquierda, sombra derecha).
  for (let x = 10; x < cw + 90; x += 86) {
    const ph = (74 + ((x * 13) % 29)) * scale;
    ctx.fillStyle = '#5e3a17'; ctx.fillRect(x - 3 * scale, gy - 12 * scale, 6 * scale, 12 * scale);
    poly([x, gy - ph, x - 24 * scale, gy, x, gy], '#3a9459');
    poly([x, gy - ph, x + 24 * scale, gy, x, gy], '#22663d');
    poly([x, gy - ph - 22 * scale, x - 16 * scale, gy - ph * 0.45, x, gy - ph * 0.45], '#45a868');
    poly([x, gy - ph - 22 * scale, x + 16 * scale, gy - ph * 0.45, x, gy - ph * 0.45], '#2a7a4a');
  }
  // Árboles redondos volumétricos: sombra, copa oscura, copa media
  // y brillo arriba a la izquierda.
  const treeLayer = (dark, mid, light, trunk, yOff, rBase, spacing, phase) => {
    for (let x = phase; x < cw + spacing; x += spacing) {
      const r = (rBase + ((x * 7) % 13)) * scale;
      const cy = gy - 58 * scale + yOff;
      ctx.fillStyle = 'rgba(30,70,25,0.25)';
      ctx.beginPath(); ctx.ellipse(x + r * 0.25, gy + yOff + 4, r * 0.95, r * 0.22, 0, 0, 7); ctx.fill();
      ctx.fillStyle = trunk;
      ctx.fillRect(x - 3 * scale, gy - 46 * scale + yOff, 6 * scale, 46 * scale - yOff);
      ctx.fillStyle = 'rgba(255,220,170,0.35)';
      ctx.fillRect(x - 3 * scale, gy - 46 * scale + yOff, 2 * scale, 46 * scale - yOff);
      ctx.fillStyle = dark;
      ctx.beginPath(); ctx.arc(x + r * 0.14, cy + r * 0.16, r, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.42, cy + r * 0.42, r * 0.62, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x + r * 0.68, cy + r * 0.42, r * 0.62, 0, 7); ctx.fill();
      ctx.fillStyle = mid;
      ctx.beginPath(); ctx.arc(x, cy, r * 0.96, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - r * 0.55, cy + r * 0.3, r * 0.6, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x + r * 0.55, cy + r * 0.3, r * 0.6, 0, 7); ctx.fill();
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.arc(x - r * 0.3, cy - r * 0.34, r * 0.52, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,230,0.28)';
      ctx.beginPath(); ctx.ellipse(x - r * 0.38, cy - r * 0.48, r * 0.3, r * 0.16, -0.5, 0, 7); ctx.fill();
    }
  };
  treeLayer('#6db35e', '#8fd07e', '#b5e69e', '#7a5230', -14, 26, 130, 40);
  treeLayer('#357a35', '#4da34d', '#79c96b', '#5e3a17', 0, 30, 170, 120);
  // Suelo y árboles a lo ancho, a la altura del suelo del mundo.
  if (gy < ch) {
    const spacing = 92 * scale;
    const startX = (((ox % spacing) + spacing) % spacing) - spacing;
    for (let x = startX; x < cw + spacing; x += spacing) {
      ctx.fillStyle = 'rgba(30,70,25,0.3)';
      ctx.beginPath(); ctx.ellipse(x + 10 * scale, gy + 5, 36 * scale, 8 * scale, 0, 0, 7); ctx.fill();
      const tg = ctx.createLinearGradient(x - 5 * scale, 0, x + 5 * scale, 0);
      tg.addColorStop(0, '#a9743f'); tg.addColorStop(0.5, '#8a5a2b'); tg.addColorStop(1, '#5e3a17');
      ctx.fillStyle = tg; ctx.fillRect(x - 4 * scale, gy - 58 * scale, 8 * scale, 58 * scale);
      ctx.fillStyle = '#2f7d32';
      ctx.beginPath(); ctx.arc(x + 5 * scale, gy - 72 * scale, 34 * scale, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 17 * scale, gy - 52 * scale, 22 * scale, 0, 7);
      ctx.arc(x + 27 * scale, gy - 52 * scale, 22 * scale, 0, 7); ctx.fill();
      ctx.fillStyle = '#3da33d';
      ctx.beginPath(); ctx.arc(x, gy - 78 * scale, 34 * scale, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 22 * scale, gy - 58 * scale, 22 * scale, 0, 7);
      ctx.arc(x + 22 * scale, gy - 58 * scale, 22 * scale, 0, 7); ctx.fill();
      ctx.fillStyle = '#63c74d';
      ctx.beginPath(); ctx.arc(x - 11 * scale, gy - 90 * scale, 19 * scale, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,230,0.3)';
      ctx.beginPath(); ctx.ellipse(x - 15 * scale, gy - 96 * scale, 10 * scale, 5 * scale, -0.5, 0, 7); ctx.fill();
      if (Math.round(x / spacing) % 3 === 0) {
        for (const [ax, ay] of [[-14, -66], [12, -58]]) {
          const ag = ctx.createRadialGradient(x + (ax - 2) * scale, gy + (ay - 2) * scale, 1, x + ax * scale, gy + ay * scale, 6 * scale);
          ag.addColorStop(0, '#ff8a94'); ag.addColorStop(1, '#c81e2e');
          ctx.fillStyle = ag;
          ctx.beginPath(); ctx.arc(x + ax * scale, gy + ay * scale, 5 * scale, 0, 7); ctx.fill();
        }
      }
    }
    // Franja de hierba iluminada + tierra con estratos y piedras.
    const grassG = ctx.createLinearGradient(0, gy, 0, gy + 12 * scale);
    grassG.addColorStop(0, '#8be04e'); grassG.addColorStop(1, '#3f9e2c');
    ctx.fillStyle = grassG; ctx.fillRect(0, gy, cw, Math.max(6, 10 * scale));
    ctx.fillStyle = 'rgba(255,255,220,0.5)'; ctx.fillRect(0, gy, cw, 2);
    const dirtG = ctx.createLinearGradient(0, gy + 10 * scale, 0, ch);
    dirtG.addColorStop(0, '#b57a45'); dirtG.addColorStop(0.4, '#96602f'); dirtG.addColorStop(1, '#6b3f1d');
    ctx.fillStyle = dirtG; ctx.fillRect(0, gy + 10 * scale, cw, Math.max(0, ch - gy - 10 * scale));
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let yy = gy + 26 * scale; yy < ch; yy += 20 * scale) ctx.fillRect(0, yy, cw, 3);
    const srnd = mulberry32(7);
    for (let i = 0; i < 26; i++) {
      const px = srnd() * cw, py = gy + 16 * scale + srnd() * Math.max(8, ch - gy - 24 * scale);
      if (py > ch - 3) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(px + 2, py + 2, 5, 3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c89a6a';
      ctx.beginPath(); ctx.ellipse(px, py, 5, 3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,210,0.6)';
      ctx.beginPath(); ctx.ellipse(px - 1.5, py - 1, 2.4, 1.3, -0.4, 0, 7); ctx.fill();
    }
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
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.arc(fx - 1, fy - 13, 1.2, 0, 7); ctx.fill();
    }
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
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#96683c'); g.addColorStop(0.5, '#7a5230'); g.addColorStop(1, '#5a3a1e');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    // Bloques de piedra con cara superior clara y sombra inferior.
    for (let yy = y + 4; yy < y + h - 4; yy += 16) {
      for (let xx = x + 3 + ((Math.floor(yy / 16) % 2) * 8); xx < x + w - 8; xx += 18) {
        ctx.fillStyle = '#a9743f'; ctx.fillRect(xx, yy, 12, 8);
        ctx.fillStyle = 'rgba(255,230,190,0.45)'; ctx.fillRect(xx, yy, 12, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(xx, yy + 6, 12, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(xx + 10, yy, 2, 8);
      }
    }
  };
  stone(0, 0, WALL, H);
  stone(W - WALL, 0, WALL, H);
  stone(0, 0, W, WALL);
  // Biseles interiores: luz arriba/izquierda, sombra abajo/derecha.
  ctx.fillStyle = 'rgba(255,235,200,0.4)';
  ctx.fillRect(WALL - 2, WALL, 2, H - WALL); ctx.fillRect(WALL, WALL - 2, W - 2 * WALL, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(W - WALL, WALL, 2, H - WALL);
  // Hierba 3D sobre el muro superior.
  const gg = ctx.createLinearGradient(0, 0, 0, 10);
  gg.addColorStop(0, '#8be04e'); gg.addColorStop(1, '#3f9e2c');
  ctx.fillStyle = gg; ctx.fillRect(0, 0, W, 8);
  ctx.fillStyle = '#2f7d32';
  for (let xx = 6; xx < W - 6; xx += 16) ctx.fillRect(xx, 8, 6, 3);
  ctx.fillStyle = 'rgba(255,255,220,0.55)'; ctx.fillRect(0, 0, W, 2);
}

function drawPlatform(x, y, w, h) {
  // Bloque pseudo-3D: cara superior de hierba iluminada extruida
  // hacia arriba-derecha, frente de tierra con estratos y lateral
  // oscuro. Se sigue leyendo como base SÓLIDA que no se atraviesa.
  const d = Math.min(DEPTH, Math.max(4, h - 6));
  softShadow(x + w / 2 + 6, y + h + 7, w * 0.52, 7, 0.3);
  // Lateral derecho (tierra en sombra).
  poly([x + w, y + 10, x + w + d, y + 10 - d, x + w + d, y + h - d, x + w, y + h], '#5e3a17');
  // Frente de tierra con degradado y estratos.
  const fg = ctx.createLinearGradient(0, y, 0, y + h);
  fg.addColorStop(0, '#b57a45'); fg.addColorStop(0.35, '#9c6533'); fg.addColorStop(1, '#6b3f1d');
  ctx.fillStyle = fg; ctx.fillRect(x, y + 8, w, h - 8);
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let yy = y + 26; yy < y + h - 6; yy += 17) ctx.fillRect(x + 2, yy, w - 4, 3);
  ctx.fillStyle = 'rgba(255,220,170,0.13)';
  for (let yy = y + 20; yy < y + h - 8; yy += 17) ctx.fillRect(x + 2, yy, w - 4, 2);
  // Piedritas con brillo y sombra, semilla fija por plataforma.
  const prnd = mulberry32(Math.floor(x * 3 + y * 7 + w));
  for (let i = 0; i < Math.floor(w / 42); i++) {
    const px = x + 10 + prnd() * Math.max(8, w - 20);
    const py = y + 20 + prnd() * Math.max(4, h - 28);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(px + 1.5, py + 2, 4.5, 2.8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c89a6a';
    ctx.beginPath(); ctx.ellipse(px, py, 4.5, 2.8, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,240,210,0.65)';
    ctx.beginPath(); ctx.ellipse(px - 1.5, py - 1, 2.2, 1.2, -0.4, 0, 7); ctx.fill();
  }
  // Raíces colgando bajo la hierba.
  ctx.strokeStyle = 'rgba(90,58,30,0.55)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let xx = x + 14; xx < x + w - 8; xx += 38) {
    ctx.beginPath(); ctx.moveTo(xx, y + 11); ctx.quadraticCurveTo(xx + 3, y + 18, xx + 1, y + 24); ctx.stroke();
  }
  // Cara superior de hierba (paralelogramo iluminado) + frente verde.
  poly([x, y + 2, x + d, y + 2 - d, x + w + d, y + 2 - d, x + w, y + 2], '#7ed957');
  poly([x + w, y + 2, x + w + d, y + 2 - d, x + w + d, y + 12 - d, x + w, y + 12], '#2f7d32');
  const hg = ctx.createLinearGradient(0, y, 0, y + 13);
  hg.addColorStop(0, '#8be04e'); hg.addColorStop(1, '#3f9e2c');
  ctx.fillStyle = hg; ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = 'rgba(255,255,220,0.6)'; ctx.fillRect(x, y, w, 2);
  // Briznas y festón de hierba en el borde.
  ctx.fillStyle = '#3da33d';
  for (let xx = x + 5; xx < x + w - 5; xx += 13) {
    ctx.beginPath(); ctx.moveTo(xx, y + 1); ctx.lineTo(xx + 3, y - 6); ctx.lineTo(xx + 6, y + 1); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#2f7d32';
  for (let xx = x + 4; xx < x + w - 4; xx += 15) {
    ctx.beginPath(); ctx.moveTo(xx, y + 11); ctx.lineTo(xx + 4, y + 16); ctx.lineTo(xx + 8, y + 11); ctx.closePath(); ctx.fill();
  }
  // Biseles laterales del frente.
  ctx.fillStyle = 'rgba(255,230,190,0.28)'; ctx.fillRect(x, y + 8, 3, h - 8);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + w - 3, y + 8, 3, h - 8);
  ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fillRect(x, y + h - 4, w, 4);
}
// Rampa / colina verde redondeada estilo Red Ball 4: la superficie se
// dibuja con una curva suave (la colisión usa la línea recta) y la
// tierra rellena hasta abajo.

function drawSlope(s) {
  const x0 = s.x, x1 = s.x + s.w;
  const y0 = slopeSurfaceY(s, x0), y1 = slopeSurfaceY(s, x1);
  const mx = (x0 + x1) / 2, my = Math.min(y0, y1) - 3;
  const bottom = s.y + s.h;
  softShadow((x0 + x1) / 2 + 6, bottom + 6, s.w * 0.52, 7, 0.28);
  // Lateral extruido (sombra) y frente de tierra con degradado.
  poly([x1, y1 + 5, x1 + DEPTH, y1 + 5 - DEPTH, x1 + DEPTH, bottom - DEPTH, x1, bottom], '#5e3a17');
  const fg = ctx.createLinearGradient(0, Math.min(y0, y1), 0, bottom);
  fg.addColorStop(0, '#b57a45'); fg.addColorStop(1, '#6b3f1d');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + 5);
  ctx.quadraticCurveTo(mx, my + 5, x1, y1 + 5);
  ctx.lineTo(x1, bottom); ctx.lineTo(x0, bottom);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  for (let yy = Math.min(y0, y1) + 30; yy < bottom - 6; yy += 17) ctx.fillRect(x0 + 2, yy, s.w - 4, 3);
  // Cara superior de hierba extruida + borde grueso iluminado.
  poly([x0, y0 + 2, x0 + DEPTH, y0 + 2 - DEPTH, x1 + DEPTH, y1 + 2 - DEPTH, x1, y1 + 2], '#7ed957');
  ctx.strokeStyle = '#4db33a'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0 + 5); ctx.quadraticCurveTo(mx, my + 5, x1, y1 + 5); ctx.stroke();
  ctx.strokeStyle = '#8be04e'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(x0, y0 + 2); ctx.quadraticCurveTo(mx, my + 2, x1, y1 + 2); ctx.stroke();
  ctx.strokeStyle = '#2f7d32'; ctx.lineWidth = 2;
  for (let t = 0.12; t < 1; t += 0.18) {
    const bx = x0 + (x1 - x0) * t;
    const by = slopeSurfaceY(s, bx) + 1;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 2, by - 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(bx + 5, by); ctx.lineTo(bx + 8, by - 5); ctx.stroke();
  }
  ctx.fillStyle = '#5e3a17';
  for (let xx = x0 + 10; xx < x1 - 8; xx += 26) {
    ctx.fillRect(xx, Math.min(bottom - 8, slopeSurfaceY(s, xx) + 24), 5, 4);
  }
}
// Puente de madera: tablones verticales con juntas y travesaños.

function drawWoodBridge(x, y, w, h) {
  softShadow(x + w / 2 + 6, y + h + 7, w * 0.52, 7, 0.3);
  // Cara superior y lateral de madera.
  poly([x, y, x + DEPTH, y - DEPTH, x + w + DEPTH, y - DEPTH, x + w, y], '#c89a5a');
  poly([x + w, y, x + w + DEPTH, y - DEPTH, x + w + DEPTH, y + h - DEPTH, x + w, y + h], '#5e3a17');
  const fg = ctx.createLinearGradient(0, y, 0, y + h);
  fg.addColorStop(0, '#a9743f'); fg.addColorStop(1, '#7a4a22');
  ctx.fillStyle = fg; ctx.fillRect(x, y, w, h);
  // Tablones con bisel, veta y clavos brillantes.
  for (let px = x; px < x + w; px += 16) {
    const pw = Math.min(16, x + w - px);
    ctx.fillStyle = '#b57f47'; ctx.fillRect(px + 2, y + 2, pw - 4, h - 4);
    ctx.fillStyle = 'rgba(255,230,190,0.4)'; ctx.fillRect(px + 2, y + 2, pw - 4, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(px + pw - 3, y + 2, 2, h - 4);
    ctx.strokeStyle = 'rgba(107,68,35,0.5)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(px + 5, y + 4); ctx.lineTo(px + 5, y + h - 4); ctx.stroke();
    for (const ny of [y + 5, y + h - 7]) {
      ctx.fillStyle = '#5d6b76'; ctx.beginPath(); ctx.arc(px + pw / 2, ny, 2.4, 0, 7); ctx.fill();
      ctx.fillStyle = '#d7e1e8'; ctx.beginPath(); ctx.arc(px + pw / 2 - 0.8, ny - 0.8, 1, 0, 7); ctx.fill();
    }
  }
  ctx.fillStyle = 'rgba(255,240,210,0.55)'; ctx.fillRect(x, y, w, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x, y + h - 3, w, 3);
}
// Resorte (trampolín): base gris, muelle rojo en zigzag y plataforma
// amarilla arriba, que se comprime al rebotar (sp.anim 1 → 0).

function drawSpring(sp) {
  const squash = (sp.anim || 0) * 0.45;
  const padY = sp.y + 8 * squash;
  softShadow(sp.x + sp.w / 2 + 3, sp.y + sp.h + 4, sp.w * 0.62, 5, 0.3);
  // Base metálica 3D.
  box3d(sp.x - 3, sp.y + sp.h - 6, sp.w + 6, 6, '#7d8b96', '#c3ced4', '#4a565f', 4);
  // Muelle con sombra y luz.
  for (const [off, col, lw] of [[1.5, 'rgba(0,0,0,0.3)', 4], [0, '#e33d1e', 3.4], [-1, 'rgba(255,190,170,0.8)', 1.4]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    const top = padY + 8, bot = sp.y + sp.h - 6;
    for (let i = 0; i <= 6; i++) {
      const yy = bot - (i / 6) * (bot - top);
      const xx = sp.x + sp.w / 2 + (i % 2 === 0 ? -10 : 10) + off;
      if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
  }
  // Plataforma amarilla con volumen.
  box3d(sp.x, padY, sp.w, 8, '#f5b81e', '#ffe27a', '#b97f00', 4);
  ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.fillRect(sp.x + 4, padY + 1, sp.w - 14, 2);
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
  const bob = REDUCED_MOTION ? 0 : Math.sin(elapsed * 2 + st.x * 0.05) * 4;
  const cx = st.x + 12, cy = st.y + 12 + bob;
  const halo = REDUCED_MOTION ? 0.2 : 0.16 + Math.sin(elapsed * 3 + st.x) * 0.07;
  const hg = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
  hg.addColorStop(0, 'rgba(255,232,140,' + (halo + 0.25).toFixed(3) + ')');
  hg.addColorStop(1, 'rgba(255,217,59,0)');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, 7); ctx.fill();
  // Extrusión oscura (grosor 3D) + cara con degradado dorado.
  ctx.fillStyle = '#b97f00';
  drawStarShape(cx + 2.5, cy + 3, 13); ctx.fill();
  const g = ctx.createRadialGradient(cx - 4, cy - 5, 2, cx, cy, 15);
  g.addColorStop(0, '#fff3b0'); g.addColorStop(0.55, '#ffd93b'); g.addColorStop(1, '#f0a500');
  ctx.fillStyle = g; ctx.strokeStyle = '#c98200'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
  drawStarShape(cx, cy, 13); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  drawStarShape(cx - 3.5, cy - 4.5, 4.2); ctx.fill();
  if (!REDUCED_MOTION) {
    const tw = 0.5 + 0.5 * Math.sin(elapsed * 4 + st.x);
    ctx.strokeStyle = 'rgba(255,255,255,' + (0.35 + tw * 0.5).toFixed(3) + ')';
    ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    const tx = cx + 11, ty = cy - 11, tr = 3 + tw * 3;
    ctx.beginPath();
    ctx.moveTo(tx - tr, ty); ctx.lineTo(tx + tr, ty);
    ctx.moveTo(tx, ty - tr); ctx.lineTo(tx, ty + tr);
    ctx.stroke();
  }
}
// Punto de control (bandera): mástil con bandera roja; verde cuando ya
// es el punto de reaparición.

function drawCheckpoint(cp) {
  softShadow(cp.x + cp.w / 2 + 4, cp.y + cp.h + 3, 13, 4.5, 0.3);
  // Mástil cilíndrico con luz.
  const pg = ctx.createLinearGradient(cp.x + cp.w / 2 - 3, 0, cp.x + cp.w / 2 + 3, 0);
  pg.addColorStop(0, '#c89a5a'); pg.addColorStop(0.5, '#8a5a2b'); pg.addColorStop(1, '#5e3a17');
  ctx.fillStyle = pg; ctx.fillRect(cp.x + cp.w / 2 - 2.5, cp.y, 5, cp.h);
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath(); ctx.arc(cp.x + cp.w / 2, cp.y - 2, 4, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(cp.x + cp.w / 2 - 1.4, cp.y - 3.4, 1.4, 0, 7); ctx.fill();
  // Bandera ondeante con degradado y pliegue en sombra.
  const wave = REDUCED_MOTION ? 0 : Math.sin(elapsed * 6 + cp.x) * 2.5;
  const fx = cp.x + cp.w / 2 + 2;
  const fg = ctx.createLinearGradient(fx, cp.y, fx + 24, cp.y + 16);
  if (cp.active) { fg.addColorStop(0, '#63c74d'); fg.addColorStop(1, '#2f7d32'); }
  else { fg.addColorStop(0, '#ff7a5e'); fg.addColorStop(1, '#c81e1e'); }
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(fx, cp.y + 1);
  ctx.quadraticCurveTo(fx + 12, cp.y - 2 + wave, fx + 24, cp.y + 6 + wave);
  ctx.quadraticCurveTo(fx + 12, cp.y + 13 + wave, fx, cp.y + 16);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = cp.active ? '#1f6b2c' : '#7a1500'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.moveTo(fx, cp.y + 1);
  ctx.quadraticCurveTo(fx + 10, cp.y - 1 + wave, fx + 18, cp.y + 4 + wave);
  ctx.quadraticCurveTo(fx + 9, cp.y + 7 + wave, fx, cp.y + 9);
  ctx.closePath(); ctx.fill();
  // Base de piedra 3D.
  box3d(cp.x + cp.w / 2 - 11, cp.y + cp.h - 5, 22, 6, '#8b9aa5', '#c3ced4', '#5d6b76', 3);
}

function drawBox(b) {
  if (b.hanging) {
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(b.x + b.w / 2 + 2, 0); ctx.lineTo(b.x + b.w / 2 + 2, b.y); ctx.stroke();
    ctx.strokeStyle = '#a8845a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(b.x + b.w / 2, 0); ctx.lineTo(b.x + b.w / 2, b.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,210,0.6)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(b.x + b.w / 2 - 1, 0); ctx.lineTo(b.x + b.w / 2 - 1, b.y); ctx.stroke();
  } else {
    softShadow(b.x + b.w / 2 + 5, b.y + b.h + 5, b.w * 0.58, 6, 0.32);
  }
  const d = 8;
  // Cara superior y lateral derecho de la caja.
  poly([b.x, b.y, b.x + d, b.y - d, b.x + b.w + d, b.y - d, b.x + b.w, b.y], '#e8bd7d');
  poly([b.x + b.w, b.y, b.x + b.w + d, b.y - d, b.x + b.w + d, b.y + b.h - d, b.x + b.w, b.y + b.h], '#9c6a33');
  ctx.strokeStyle = 'rgba(107,68,35,0.6)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(b.x + d, b.y - d); ctx.lineTo(b.x + b.w, b.y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.x + b.w + d, b.y - d); ctx.lineTo(b.x + b.w + d, b.y + b.h - d); ctx.stroke();
  // Frente con degradado, tablones y diagonal con volumen.
  const fg = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  fg.addColorStop(0, '#e2b06e'); fg.addColorStop(0.6, '#d09a52'); fg.addColorStop(1, '#b57f3d');
  ctx.fillStyle = fg; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.strokeStyle = 'rgba(140,95,45,0.45)'; ctx.lineWidth = 1.4;
  for (let i = 1; i < 3; i++) {
    ctx.beginPath(); ctx.moveTo(b.x + 3, b.y + (b.h / 3) * i); ctx.lineTo(b.x + b.w - 3, b.y + (b.h / 3) * i); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(b.x + 5, b.y + 6); ctx.lineTo(b.x + b.w - 4, b.y + b.h - 3); ctx.stroke();
  ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(b.x + 4, b.y + 4); ctx.lineTo(b.x + b.w - 5, b.y + b.h - 5); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,230,190,0.55)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(b.x + 4, b.y + 2.5); ctx.lineTo(b.x + b.w - 6, b.y + b.h - 6.5); ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2.4;
  ctx.strokeRect(b.x + 1.2, b.y + 1.2, b.w - 2.4, b.h - 2.4);
  ctx.fillStyle = 'rgba(255,240,210,0.5)'; ctx.fillRect(b.x, b.y, b.w, 2.4);
  // Esquinas metálicas con brillo y remaches.
  const c = 10;
  for (const [cx, cy] of [[b.x, b.y], [b.x + b.w - c, b.y], [b.x, b.y + b.h - c], [b.x + b.w - c, b.y + b.h - c]]) {
    const mg = ctx.createLinearGradient(cx, cy, cx + c, cy + c);
    mg.addColorStop(0, '#d7e1e8'); mg.addColorStop(0.5, '#9aa5ad'); mg.addColorStop(1, '#66737d');
    ctx.fillStyle = mg; ctx.fillRect(cx, cy, c, c);
    ctx.fillStyle = '#46525b';
    ctx.beginPath(); ctx.arc(cx + c / 2, cy + c / 2, 2, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(cx + c / 2 - 0.8, cy + c / 2 - 0.8, 0.9, 0, 7); ctx.fill();
  }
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
  softShadow(m.x + m.w / 2 + 5, m.y + m.h + 8, m.w * 0.52, 6, 0.3);
  if (m.axis !== 'x') {
    // Pistón del elevador con brillo metálico.
    const pg = ctx.createLinearGradient(m.x + m.w / 2 - 4, 0, m.x + m.w / 2 + 4, 0);
    pg.addColorStop(0, '#d7e1e8'); pg.addColorStop(0.5, '#8b9aa5'); pg.addColorStop(1, '#4a565f');
    ctx.fillStyle = pg;
    ctx.fillRect(m.x + m.w / 2 - 3.5, Math.max(0, m.y - 20), 7, 20);
  }
  const d = 7;
  poly([m.x, m.y, m.x + d, m.y - d, m.x + m.w + d, m.y - d, m.x + m.w, m.y], c.light);
  poly([m.x + m.w, m.y, m.x + m.w + d, m.y - d, m.x + m.w + d, m.y + m.h - d, m.x + m.w, m.y + m.h], c.dark);
  const fg = ctx.createLinearGradient(0, m.y, 0, m.y + m.h);
  fg.addColorStop(0, c.light); fg.addColorStop(0.35, c.main); fg.addColorStop(1, c.dark);
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.roundRect(m.x, m.y, m.w, m.h, 6); ctx.fill();
  ctx.strokeStyle = c.dark; ctx.lineWidth = 2; ctx.stroke();
  // Franjas antideslizantes y tornillos brillantes.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let xx = m.x + 16; xx < m.x + m.w - 12; xx += 18) ctx.fillRect(xx, m.y + 3, 7, m.h - 6);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(m.x + 6, m.y + 2, m.w - 12, 2.4);
  for (const bx of [m.x + 10, m.x + m.w - 10]) {
    ctx.fillStyle = '#46525b';
    ctx.beginPath(); ctx.arc(bx, m.y + m.h / 2, 3, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8eef2';
    ctx.beginPath(); ctx.arc(bx - 1, m.y + m.h / 2 - 1, 1.2, 0, 7); ctx.fill();
  }
}
// Tablón vertical de madera con tornillos (decorativo, estilo original).


function drawPlank(p) {
  const x = p.x, y = p.y, w = p.w, h = p.h;
  softShadow(x + w / 2 + 4, y + h + 5, w * 0.7, 5, 0.3);
  const d = 7;
  poly([x, y, x + d, y - d, x + w + d, y - d, x + w, y], '#c89a5a');
  poly([x + w, y, x + w + d, y - d, x + w + d, y + h - d, x + w, y + h], '#5e3a17');
  const fg = ctx.createLinearGradient(x, 0, x + w, 0);
  fg.addColorStop(0, '#b57f47'); fg.addColorStop(0.5, '#9c6a33'); fg.addColorStop(1, '#6b4423');
  ctx.fillStyle = fg; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(90,58,30,0.5)'; ctx.lineWidth = 1.4;
  for (let i = 1; i < 4; i++) {
    const yy = y + (h / 4) * i;
    ctx.beginPath(); ctx.moveTo(x + 3, yy); ctx.lineTo(x + w - 3, yy); ctx.stroke();
  }
  // Veta vertical de la madera.
  ctx.strokeStyle = 'rgba(107,68,35,0.4)';
  ctx.beginPath(); ctx.moveTo(x + w * 0.35, y + 5); ctx.quadraticCurveTo(x + w * 0.5, y + h / 2, x + w * 0.35, y + h - 5); ctx.stroke();
  ctx.fillStyle = 'rgba(255,230,190,0.4)'; ctx.fillRect(x, y, 3, h);
  ctx.strokeStyle = '#5e3a17'; ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  for (const ny of [y + 12, y + h - 12]) {
    ctx.fillStyle = '#46525b';
    ctx.beginPath(); ctx.arc(x + w / 2, ny, 4.2, 0, 7); ctx.fill();
    ctx.fillStyle = '#d7e1e8';
    ctx.beginPath(); ctx.arc(x + w / 2 - 1.4, ny - 1.4, 1.7, 0, 7); ctx.fill();
  }
}
// Roca gris redonda, con brillo y grietas.

function drawRock(r) {
  softShadow(r.x + 5, r.y + r.r + 4, r.r * 0.95, 6, 0.34);
  const g = ctx.createRadialGradient(r.x - r.r * 0.35, r.y - r.r * 0.4, r.r * 0.15, r.x, r.y, r.r * 1.1);
  g.addColorStop(0, '#e8eef2'); g.addColorStop(0.45, '#b9c4cc');
  g.addColorStop(0.8, '#8b9aa5'); g.addColorStop(1, '#66737d');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.fill();
  // Facetas: planos de luz y sombra como piedra tallada.
  poly([r.x - r.r * 0.7, r.y - r.r * 0.2, r.x - r.r * 0.15, r.y - r.r * 0.75, r.x + r.r * 0.25, r.y - r.r * 0.1, r.x - r.r * 0.2, r.y + r.r * 0.3], 'rgba(255,255,255,0.22)');
  poly([r.x + r.r * 0.25, r.y - r.r * 0.1, r.x + r.r * 0.8, r.y + r.r * 0.25, r.x + r.r * 0.3, r.y + r.r * 0.8, r.x - r.r * 0.2, r.y + r.r * 0.3], 'rgba(40,55,70,0.2)');
  ctx.strokeStyle = '#4a565f'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(70,85,95,0.75)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(r.x - 12, r.y - 4); ctx.lineTo(r.x - 2, r.y + 4); ctx.lineTo(r.x + 6, r.y - 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(r.x + 4, r.y + 10); ctx.lineTo(r.x + 12, r.y + 16); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(r.x - r.r * 0.36, r.y - r.r * 0.44, r.r * 0.3, r.r * 0.16, -0.5, 0, 7); ctx.fill();
}
// Jabalí/cerdito naranja con manchas (como el del video): patrulla,
// empuja el ambiente y presiona el botón si pasa por encima. Tocar
// a Pou lo hace reaparecer; al globo lo revienta.
const ENEMY_COLORS_2D = {
  saltador: ['#7ed957', '#2f7d32'], volador: ['#b388f2', '#5e35a0'],
  pinchos: ['#b9c4cc', '#4a565f'], perseguidor: ['#ff7a5c', '#a02c14'],
  jefe: ['#a9743f', '#4a2c14'],
};
function drawEnemy(e) {
  const cx = e.x + e.w / 2, cy = e.y + e.h / 2;
  if (e.kind && e.kind !== 'jabali') {
    // Respaldo 2D de los enemigos nuevos: gota Pou de su color,
    // ojos enormes enojados y su rasgo (alas, pinchos, gorra…).
    const [main, dark] = ENEMY_COLORS_2D[e.kind] || ENEMY_COLORS_2D.perseguidor;
    softShadow(cx + 4, e.y + e.h + 4, e.w * 0.55, 6, 0.34);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(e.face || 1, 1);
    if (e.kind === 'volador') {
      ctx.fillStyle = '#e3ccff';
      const flap = Math.sin(elapsed * 18 + (e.phase || 0)) * 6;
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.ellipse(sx * e.w * 0.62, -6 - flap * sx * 0.2, 15, 6, sx * 0.5, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = main; ctx.strokeStyle = dark; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 0, e.w / 2, e.h / 2, 0, 0, 7); ctx.fill(); ctx.stroke();
    if (e.kind === 'pinchos') {
      ctx.fillStyle = '#eef4f8';
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * e.w * 0.42, Math.sin(a) * e.h * 0.42);
        ctx.lineTo(Math.cos(a) * e.w * 0.62, Math.sin(a) * e.h * 0.62);
        ctx.lineTo(Math.cos(a + 0.4) * e.w * 0.42, Math.sin(a + 0.4) * e.h * 0.42);
        ctx.closePath(); ctx.fill();
      }
    }
    if (e.kind === 'saltador') {
      ctx.fillStyle = '#ffd23f'; ctx.fillRect(-14, e.h / 2 - 2, 28, 6);
      ctx.strokeStyle = '#e33d1e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-8, e.h / 2 - 2); ctx.lineTo(8, e.h / 2 + 4); ctx.stroke();
    }
    if (e.kind === 'perseguidor') {
      ctx.fillStyle = '#2a4d8f';
      ctx.beginPath(); ctx.ellipse(0, -e.h / 2 + 2, e.w * 0.34, 9, 0, Math.PI, 7); ctx.fill();
      ctx.fillRect(2, -e.h / 2, e.w * 0.42, 5);
    }
    if (e.kind === 'jefe') {
      ctx.fillStyle = '#e8dcc8';
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sx * e.w * 0.3, -e.h / 2 + 6);
        ctx.lineTo(sx * e.w * 0.46, -e.h / 2 - 12); ctx.lineTo(sx * e.w * 0.16, -e.h / 2 + 2);
        ctx.closePath(); ctx.fill();
      }
    }
    for (const sx of [-1, 1]) {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#14100e'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx * 9, -6, 9, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = e.kind === 'jefe' || e.kind === 'perseguidor' ? '#c00' : '#111';
      ctx.beginPath(); ctx.arc(sx * 9 + 2, -5, 4.6, 0, 7); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(sx * 2, -19); ctx.lineTo(sx * 16, -14); ctx.stroke();
    }
    ctx.fillStyle = '#7a1f16';
    ctx.beginPath(); ctx.ellipse(2, 9, 8, 6, 0, 0, 7); ctx.fill();
    ctx.restore();
    return;
  }
  const face = e.face || 1;
  const trot = Math.sin(elapsed * 10 + (e.phase || 0) * 4) * 3;
  softShadow(cx + 4, e.y + e.h + 4, e.w * 0.55, 6, 0.34);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(face, 1);
  // Patitas trotando.
  ctx.fillStyle = '#b25a0d';
  for (const [lx, ph] of [[-13, 0], [-5, 1], [7, 1], [15, 0]]) {
    ctx.fillRect(lx - 2.5, e.h / 2 - 9 + (ph ? trot : -trot) * 0.4, 5, 9);
    ctx.fillStyle = '#7a3d08';
    ctx.fillRect(lx - 2.5, e.h / 2 - 2 + (ph ? trot : -trot) * 0.4, 5, 2.4);
    ctx.fillStyle = '#b25a0d';
  }
  // Cola enroscada.
  ctx.strokeStyle = '#b25a0d'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-e.w / 2 - 2, -4, 5, 0.4, 5.2); ctx.stroke();
  // Cuerpo ovalado naranja.
  const g = ctx.createRadialGradient(-8, -e.h / 2 + 2, 4, 0, 0, e.w * 0.72);
  g.addColorStop(0, '#ffc078'); g.addColorStop(0.55, '#ffa040'); g.addColorStop(1, '#d96a08');
  ctx.fillStyle = g; ctx.strokeStyle = '#b25a0d'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, e.w / 2, e.h / 2 - 4, 0, 0, 7); ctx.fill(); ctx.stroke();
  // Panza clara y brillo superior (volumen).
  ctx.fillStyle = 'rgba(255,224,180,0.55)';
  ctx.beginPath(); ctx.ellipse(2, e.h / 2 - 11, e.w * 0.3, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.beginPath(); ctx.ellipse(-10, -e.h / 2 + 8, 11, 4.5, -0.35, 0, 7); ctx.fill();
  // Manchas con sombra suave.
  ctx.fillStyle = 'rgba(140,70,10,0.35)';
  ctx.beginPath(); ctx.ellipse(-8, -3.5, 7, 5, 0.4, 0, 7); ctx.fill();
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
  const sg = ctx.createRadialGradient(e.w / 2 - 6, 0, 1, e.w / 2 - 3, 3, 9);
  sg.addColorStop(0, '#ffd2a3'); sg.addColorStop(1, '#f29a52');
  ctx.fillStyle = sg; ctx.strokeStyle = '#b25a0d'; ctx.lineWidth = 1.8;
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
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(12.2, -7.2, 1, 0, 7); ctx.fill();
  ctx.strokeStyle = '#7a1500'; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(4, -13); ctx.lineTo(16, -10); ctx.stroke();
  ctx.restore();
}
// Ventilador azul: cuadro azul con aspas que giran y rejilla.

function drawDowndraft(d) {
  // Corriente descendente anti-vuelo: columna azul translúcida con
  // flechas hacia abajo animadas y ventilador en el techo.
  ctx.save();
  const g = ctx.createLinearGradient(d.x, d.y, d.x, d.y + d.h);
  g.addColorStop(0, 'rgba(42,169,242,0.30)');
  g.addColorStop(1, 'rgba(42,169,242,0.05)');
  ctx.fillStyle = g;
  ctx.fillRect(d.x, d.y, d.w, d.h);
  ctx.fillStyle = '#14608f';
  ctx.fillRect(d.x, d.y, d.w, 16);
  ctx.fillStyle = '#7ed0f7';
  for (let x = d.x + 14; x < d.x + d.w - 8; x += 34) ctx.fillRect(x, d.y + 4, 18, 8);
  ctx.strokeStyle = 'rgba(20,96,143,0.75)';
  ctx.lineWidth = 4; ctx.lineCap = 'round';
  const paso = 64, off = REDUCED_MOTION ? 0 : (elapsed * 150) % paso;
  for (let x = d.x + 28; x < d.x + d.w; x += 52) {
    for (let y = d.y + 34 + off - paso; y < d.y + d.h - 12; y += paso) {
      if (y < d.y + 24) continue;
      ctx.beginPath();
      ctx.moveTo(x - 11, y); ctx.lineTo(x, y + 13); ctx.lineTo(x + 11, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}
function drawFan(f) {
  softShadow(f.x + f.w / 2 + 4, f.y + f.h + 5, f.w * 0.55, 6, 0.3);
  // Carcasa con volumen: lateral, cara superior y frente con bisel.
  const d = 7;
  poly([f.x, f.y, f.x + d, f.y - d, f.x + f.w + d, f.y - d, f.x + f.w, f.y], '#7ed0f7');
  poly([f.x + f.w, f.y, f.x + f.w + d, f.y - d, f.x + f.w + d, f.y + f.h - d, f.x + f.w, f.y + f.h], '#14608f');
  const fg = ctx.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
  fg.addColorStop(0, '#4db8f7'); fg.addColorStop(0.55, '#2aa9f2'); fg.addColorStop(1, '#1a7fc4');
  ctx.fillStyle = fg; ctx.strokeStyle = '#14608f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(f.x, f.y, f.w, f.h, 10); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(f.x + 5, f.y + 3, f.w - 18, 3);
  const cx = f.x + f.w / 2, cy = f.y + f.h / 2;
  // Interior hundido con degradado radial.
  const ig = ctx.createRadialGradient(cx, cy, 4, cx, cy, f.w / 2 - 5);
  ig.addColorStop(0, '#e3f5ff'); ig.addColorStop(0.75, '#a8dcff'); ig.addColorStop(1, '#6db9e8');
  ctx.fillStyle = ig;
  ctx.beginPath(); ctx.arc(cx, cy, f.w / 2 - 6, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(20,96,143,0.55)'; ctx.lineWidth = 2.4; ctx.stroke();
  // Aspas con degradado y estela de movimiento.
  for (let i = 0; i < 4; i++) {
    const a = (REDUCED_MOTION ? 0.6 : elapsed * 6) + (i * Math.PI) / 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    const bg = ctx.createLinearGradient(0, -20, 0, 0);
    bg.addColorStop(0, '#2a7fc4'); bg.addColorStop(1, '#7ed0f7');
    ctx.fillStyle = 'rgba(42,127,196,0.35)';
    ctx.beginPath(); ctx.ellipse(3, -10, 5.5, 11, 0.35, 0, 7); ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.ellipse(0, -10, 5, 11, 0.2, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(-1.6, -13, 1.8, 6, 0.2, 0, 7); ctx.fill();
    ctx.restore();
  }
  // Rejilla y buje brillante.
  ctx.strokeStyle = 'rgba(20,96,143,0.4)'; ctx.lineWidth = 1.4;
  for (const rr2 of [f.w / 2 - 12, f.w / 2 - 20]) {
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(4, rr2), 0, 7); ctx.stroke();
  }
  const hg = ctx.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 7);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(1, '#9aa5ad');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(cx, cy, 6, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5d6b76'; ctx.lineWidth = 1.4; ctx.stroke();
  // Tornillos de esquina.
  for (const [tx, ty] of [[f.x + 7, f.y + 7], [f.x + f.w - 7, f.y + 7], [f.x + 7, f.y + f.h - 7], [f.x + f.w - 7, f.y + f.h - 7]]) {
    ctx.fillStyle = '#46525b'; ctx.beginPath(); ctx.arc(tx, ty, 2.6, 0, 7); ctx.fill();
    ctx.fillStyle = '#e8eef2'; ctx.beginPath(); ctx.arc(tx - 0.9, ty - 0.9, 1.1, 0, 7); ctx.fill();
  }
}
// Rueda de madera giratoria: círculo con radios y un tablón que gira
// (el tablón es la superficie sobre la que se apoya Pou).

function drawWheel(w) {
  const cos = Math.cos(w.angle), sin = Math.sin(w.angle);
  softShadow(w.cx + 6, w.cy + w.r + 6, w.r * 0.95, 7, 0.3);
  // Llanta de madera con degradado radial y anillo metálico.
  const g = ctx.createRadialGradient(w.cx - w.r * 0.3, w.cy - w.r * 0.35, w.r * 0.15, w.cx, w.cy, w.r);
  g.addColorStop(0, '#d9a860'); g.addColorStop(0.7, '#b57f47'); g.addColorStop(1, '#7a4a22');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(w.cx, w.cy, w.r, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5e3a17'; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(90,58,30,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(w.cx, w.cy, w.r - 7, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,235,200,0.4)';
  ctx.beginPath(); ctx.arc(w.cx, w.cy, w.r - 3, Math.PI * 1.05, Math.PI * 1.6); ctx.stroke();
  // Radios con sombra y luz.
  for (const [off, col, lw] of [[1.6, 'rgba(0,0,0,0.3)', 6], [0, '#8a5a2b', 5], [-1.2, 'rgba(255,230,190,0.5)', 1.8]]) {
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      const a = w.angle + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(w.cx + off, w.cy + off);
      ctx.lineTo(w.cx + Math.cos(a) * (w.r - 5) + off, w.cy + Math.sin(a) * (w.r - 5) + off);
      ctx.stroke();
    }
  }
  // Tablón giratorio con volumen (sombra, cuerpo, luz superior).
  const x0 = w.cx - cos * (w.len / 2), y0 = w.cy - sin * (w.len / 2);
  const x1 = w.cx + cos * (w.len / 2), y1 = w.cy + sin * (w.len / 2);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 15;
  ctx.beginPath(); ctx.moveTo(x0 + 2, y0 + 3); ctx.lineTo(x1 + 2, y1 + 3); ctx.stroke();
  ctx.strokeStyle = '#c89a5a'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.strokeStyle = '#e8bd7d'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x0, y0 - 3); ctx.lineTo(x1, y1 - 3); ctx.stroke();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x0, y0 + 6); ctx.lineTo(x1, y1 + 6); ctx.stroke();
  // Eje metálico brillante.
  const hg = ctx.createRadialGradient(w.cx - 3, w.cy - 3, 1, w.cx, w.cy, 9);
  hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.6, '#9aa5ad'); hg.addColorStop(1, '#4a565f');
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(w.cx, w.cy, 8, 0, 7); ctx.fill();
  ctx.strokeStyle = '#3d474f'; ctx.lineWidth = 1.6; ctx.stroke();
}
// Estrella con pinchos (peligro estático): marrón o bola blanca con pinchos.

function drawHazardStar(hs) {
  const cx = hs.x, cy = hs.y;
  softShadow(cx + 4, cy + hs.r + 7, hs.r * 0.9, 5.5, 0.3);
  if (hs.color === 'white') {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const tipX = cx + Math.cos(a) * (hs.r + 9), tipY = cy + Math.sin(a) * (hs.r + 9);
      poly([cx + Math.cos(a - 0.16) * (hs.r - 3), cy + Math.sin(a - 0.16) * (hs.r - 3), tipX, tipY, cx, cy], '#d7e1e8');
      poly([cx, cy, tipX, tipY, cx + Math.cos(a + 0.16) * (hs.r - 3), cy + Math.sin(a + 0.16) * (hs.r - 3)], '#8b9aa5');
    }
    const g = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, hs.r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#e8eef2'); g.addColorStop(1, '#aebac2');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, hs.r - 2, 0, 7); ctx.fill();
    ctx.strokeStyle = '#66737d'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(cx - 5, cy - 7, 4.5, 2.6, -0.5, 0, 7); ctx.fill();
    return;
  }
  ctx.fillStyle = '#5e3a17';
  drawStarShape(cx + 2.5, cy + 3, hs.r + 6); ctx.fill();
  const g = ctx.createRadialGradient(cx - 5, cy - 6, 2, cx, cy, hs.r + 7);
  g.addColorStop(0, '#c89a5a'); g.addColorStop(0.6, '#9c6a33'); g.addColorStop(1, '#6b4423');
  ctx.fillStyle = g; ctx.strokeStyle = '#4a2c10'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
  drawStarShape(cx, cy, hs.r + 6); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,235,200,0.35)';
  drawStarShape(cx - 2, cy - 3, hs.r - 5); ctx.fill();
}

// Tronco hueco que lleva a la siguiente pantalla (Adulto
// multi-pantalla): cilindro de madera tumbado, boca oscura con
// anillos, hojas que se mecen y letrero con flecha.
function drawTrunk(t) {
  const cx = t.x + t.w / 2, baseY = t.y + t.h;
  softShadow(cx, baseY + 5, t.w * 0.55, 8, 0.3);
  const g = ctx.createLinearGradient(t.x, t.y, t.x, baseY);
  g.addColorStop(0, '#a9743f'); g.addColorStop(0.55, '#8a5a2b'); g.addColorStop(1, '#6b4423');
  ctx.fillStyle = g; ctx.strokeStyle = '#4a2c10'; ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.roundRect(t.x, t.y + 14, t.w, t.h - 14, 26); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(74,44,16,0.55)'; ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(t.x + 8, t.y + 14 + i * (t.h - 14) / 4);
    ctx.quadraticCurveTo(cx, t.y + 20 + i * (t.h - 14) / 4, t.x + t.w - 8, t.y + 14 + i * (t.h - 14) / 4);
    ctx.stroke();
  }
  // Boca oscura del tronco (por ahí entra Pou).
  const mg = ctx.createRadialGradient(cx - 6, t.y + t.h * 0.55, 4, cx, t.y + t.h * 0.58, 34);
  mg.addColorStop(0, '#120a04'); mg.addColorStop(0.8, '#2a1808'); mg.addColorStop(1, '#4a2c10');
  ctx.fillStyle = mg;
  ctx.beginPath(); ctx.ellipse(cx, t.y + t.h * 0.58, 30, 34, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#c89a5a'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.ellipse(cx, t.y + t.h * 0.58, 33, 37, 0, 0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(200,154,90,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, t.y + t.h * 0.58, 40, 43, 0, 0, 7); ctx.stroke();
  // Hojas que se mecen encima (movimiento secundario).
  const sway = REDUCED_MOTION ? 0 : Math.sin(elapsed * 2.1) * 3;
  ctx.fillStyle = '#3d9e4d';
  for (const [lx, ly, r] of [[-34, 6, 17], [0, -4, 21], [34, 6, 17]]) {
    ctx.beginPath(); ctx.arc(cx + lx + sway, t.y + ly, r, 0, 7); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(cx - 6 + sway, t.y - 10, 9, 0, 7); ctx.fill();
  // Letrero: siguiente pantalla.
  ctx.fillStyle = '#8a5a2b'; ctx.strokeStyle = '#4a2c10'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(cx - 52, t.y - 52, 104, 26, 8); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#fff8e2'; ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SIGUIENTE →', cx, t.y - 34);
  ctx.textAlign = 'left';
}
function drawHouse(hx, platY) {
  // Casita pseudo-3D: pared lateral en sombra, frente crema con luz,
  // tejado rojo con dos aguas y volumen, chimenea, puerta hundida
  // con marco y ventanita redonda con cristal brillante.
  const d = doorRect(world);
  const dpth = 14;
  softShadow(hx + 8, platY + 5, 62, 8, 0.32);
  // Pared lateral derecha (extruida) y su tejado lateral.
  poly([hx + 45, platY - 52, hx + 45 + dpth, platY - 52 - dpth, hx + 45 + dpth, platY - dpth, hx + 45, platY], '#e3cf9f');
  ctx.strokeStyle = 'rgba(160,120,70,0.5)'; ctx.lineWidth = 1.4;
  for (let i = 1; i < 4; i++) {
    const yy = platY - 52 + i * 13;
    ctx.beginPath(); ctx.moveTo(hx + 45, yy); ctx.lineTo(hx + 45 + dpth, yy - dpth); ctx.stroke();
  }
  // Frente crema con degradado y tablones.
  const wg = ctx.createLinearGradient(hx - 45, platY - 52, hx + 45, platY);
  wg.addColorStop(0, '#fff8e2'); wg.addColorStop(0.6, '#fdf3d8'); wg.addColorStop(1, '#ecd9ae');
  ctx.fillStyle = wg; ctx.fillRect(hx - 45, platY - 52, 90, 52);
  ctx.strokeStyle = 'rgba(200,160,106,0.65)'; ctx.lineWidth = 1.5;
  for (let x = hx - 30; x <= hx + 30; x += 15) {
    ctx.beginPath(); ctx.moveTo(x, platY - 52); ctx.lineTo(x, platY); ctx.stroke();
  }
  ctx.strokeStyle = '#b98d55'; ctx.lineWidth = 2.2;
  ctx.strokeRect(hx - 45, platY - 52, 90, 52);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(hx - 45, platY - 52, 90, 3);
  // Zócalo de piedra.
  box3d(hx - 47, platY - 7, 94, 7, '#9aa5ad', '#c3ced4', '#5d6b76', 5);
  // Chimenea con humo suave.
  box3d(hx + 26, platY - 96, 15, 26, '#b5533c', '#d97757', '#7a3320', 5);
  ctx.fillStyle = '#8a8f94'; ctx.fillRect(hx + 24, platY - 100, 19, 5);
  if (!REDUCED_MOTION) {
    for (let i = 0; i < 3; i++) {
      const t = (elapsed * 0.35 + i / 3) % 1;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * (1 - t)).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(hx + 34 + t * 14, platY - 104 - t * 26, 4 + t * 6, 0, 7);
      ctx.fill();
    }
  }
  // Tejado: agua derecha extruida (sombra), agua frontal con tejas.
  poly([hx, platY - 94, hx + dpth, platY - 94 - dpth, hx + 58 + dpth, platY - 50 - dpth, hx + 58, platY - 50], '#a82c1c');
  const rg = ctx.createLinearGradient(hx - 58, platY - 94, hx + 58, platY - 50);
  rg.addColorStop(0, '#e8563f'); rg.addColorStop(0.5, '#d63c2a'); rg.addColorStop(1, '#b02a18');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(hx - 58, platY - 50); ctx.lineTo(hx, platY - 94); ctx.lineTo(hx + 58, platY - 50);
  ctx.closePath(); ctx.fill();
  // Filas de tejas con sombra.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(hx - 58, platY - 50); ctx.lineTo(hx, platY - 94); ctx.lineTo(hx + 58, platY - 50);
  ctx.closePath(); ctx.clip();
  for (let row = 0; row < 4; row++) {
    const yy = platY - 58 - row * 10;
    ctx.strokeStyle = 'rgba(122,21,0,0.5)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(hx - 58, yy); ctx.lineTo(hx + 58, yy); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,190,170,0.4)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(hx - 58, yy - 2.4); ctx.lineTo(hx + 58, yy - 2.4); ctx.stroke();
    ctx.strokeStyle = 'rgba(122,21,0,0.35)';
    for (let xx = hx - 48 + (row % 2) * 8; xx < hx + 52; xx += 16) {
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy - 9); ctx.stroke();
    }
  }
  ctx.restore();
  ctx.strokeStyle = '#7a1500'; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(hx - 58, platY - 50); ctx.lineTo(hx, platY - 94); ctx.lineTo(hx + 58, platY - 50);
  ctx.stroke();
  // Cumbrera y alero con sombra sobre la pared.
  ctx.fillStyle = '#8a1f10';
  ctx.beginPath(); ctx.arc(hx, platY - 94, 4.5, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(90,40,10,0.28)'; ctx.fillRect(hx - 45, platY - 52, 90, 6);
  // Ventanita redonda: marco hundido, cristal con degradado y brillo.
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.arc(hx + 28, platY - 33, 11.5, 0, 7); ctx.fill();
  const glass = ctx.createRadialGradient(hx + 24, platY - 38, 1.5, hx + 28, platY - 33, 10);
  glass.addColorStop(0, '#fff6c9'); glass.addColorStop(0.6, '#ffe9a8'); glass.addColorStop(1, '#f0b84e');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.arc(hx + 28, platY - 33, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.moveTo(hx + 19, platY - 33); ctx.lineTo(hx + 37, platY - 33); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(hx + 28, platY - 42); ctx.lineTo(hx + 28, platY - 24); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(hx + 24.5, platY - 38, 3, 1.8, -0.6, 0, 7); ctx.fill();
  // Macetas con flores junto a la puerta.
  for (const fx of [hx - 38, hx + 42]) {
    poly([fx - 6, platY - 8, fx + 6, platY - 8, fx + 4, platY, fx - 4, platY], '#b5533c');
    ctx.fillStyle = '#8a3b26'; ctx.fillRect(fx - 7, platY - 11, 14, 4);
    ctx.fillStyle = '#3da33d';
    ctx.beginPath(); ctx.arc(fx, platY - 14, 6, 0, 7); ctx.fill();
    for (const [ox, oy, col] of [[-4, -17, '#ff6b9d'], [3, -19, '#ffd93b'], [0, -13, '#ff9f1c']]) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(fx + ox, platY + oy, 3.2, 0, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath(); ctx.arc(fx + ox - 1, platY + oy - 1, 1.1, 0, 7); ctx.fill();
    }
  }
  // Puerta hundida: marco, hoja con degradado, tablones y pomo.
  ctx.fillStyle = '#4a2c10';
  ctx.beginPath();
  ctx.moveTo(d.x - 4, d.y + d.h); ctx.lineTo(d.x - 4, d.y + 13);
  ctx.arc(d.x + d.w / 2, d.y + 13, d.w / 2 + 4, Math.PI, 0);
  ctx.lineTo(d.x + d.w + 4, d.y + d.h); ctx.closePath(); ctx.fill();
  const dg = ctx.createLinearGradient(d.x, d.y, d.x + d.w, d.y + d.h);
  dg.addColorStop(0, '#96683c'); dg.addColorStop(0.55, '#7a4a22'); dg.addColorStop(1, '#5a3413');
  ctx.fillStyle = dg;
  ctx.beginPath();
  ctx.moveTo(d.x, d.y + d.h); ctx.lineTo(d.x, d.y + 15);
  ctx.arc(d.x + d.w / 2, d.y + 15, d.w / 2, Math.PI, 0);
  ctx.lineTo(d.x + d.w, d.y + d.h); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(58,32,10,0.65)'; ctx.lineWidth = 1.6;
  for (let i = 1; i < 3; i++) {
    const xx = d.x + (d.w / 3) * i;
    ctx.beginPath(); ctx.moveTo(xx, d.y + 8); ctx.lineTo(xx, d.y + d.h - 2); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,225,180,0.4)';
  ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + 15, d.w / 2 - 2, Math.PI * 1.08, Math.PI * 1.6); ctx.stroke();
  const kg = ctx.createRadialGradient(d.x + d.w - 8, d.y + 26, 0.8, d.x + d.w - 6, d.y + 28, 4);
  kg.addColorStop(0, '#fff3b0'); kg.addColorStop(1, '#c99327');
  ctx.fillStyle = kg;
  ctx.beginPath(); ctx.arc(d.x + d.w - 6, d.y + 28, 3.4, 0, 7); ctx.fill();
  // Escalón de piedra.
  box3d(d.x - 5, platY - 3, d.w + 10, 4, '#aebac2', '#d7e1e8', '#66737d', 3);
  // Luz cálida pulsante si la puerta está libre.
  if (!world.gate || world.gate.open) {
    const pulse = REDUCED_MOTION ? 0.18 : 0.15 + Math.sin(elapsed * 3) * 0.06;
    const lg = ctx.createRadialGradient(d.x + d.w / 2, d.y + 24, 3, d.x + d.w / 2, d.y + 24, 34);
    lg.addColorStop(0, 'rgba(255,226,140,' + (pulse + 0.22).toFixed(3) + ')');
    lg.addColorStop(1, 'rgba(255,214,90,0)');
    ctx.fillStyle = lg;
    ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + 24, 34, 0, 7); ctx.fill();
  }
}

function drawSpikes() {
  for (const s of (world.spikes || [])) {
    softShadow(s.x + s.w / 2 + 3, s.y + s.h + 4, s.w * 0.52, 5, 0.3);
    // Base 3D verde con cara superior.
    box3d(s.x - 2, s.y + s.h - 5, s.w + 4, 5, '#3f9e2c', '#8be04e', '#2f7d32', 4);
    const n = Math.max(2, Math.round(s.w / 14));
    for (let i = 0; i < n; i++) {
      const x0 = s.x + (i * s.w) / n, x1 = s.x + ((i + 1) * s.w) / n;
      const mx = (x0 + x1) / 2;
      // Cada pincho con cara iluminada y cara en sombra.
      poly([x0, s.y + s.h - 3, mx, s.y, mx, s.y + s.h - 3], '#f7e3ae');
      poly([mx, s.y, x1, s.y + s.h - 3, mx, s.y + s.h - 3], '#d9ae5e');
      ctx.strokeStyle = '#a97e2e'; ctx.lineWidth = 1.3; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(x0, s.y + s.h - 3); ctx.lineTo(mx, s.y); ctx.lineTo(x1, s.y + s.h - 3);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(mx - 1, s.y + 3.5, 1.4, 0, 7); ctx.fill();
    }
  }
}

function drawButton() {
  const b = world.button;
  if (!b) return;
  const c = b.color || { main: '#ff7f2a', dark: '#8a4d00', light: '#ffd77c' };
  softShadow(b.x + b.w / 2 + 3, b.y + 11, b.w * 0.62, 4.5, 0.32);
  // Placa base metálica 3D.
  box3d(b.x - 4, b.y + 5, b.w + 8, 5, '#8b9aa5', '#d7e1e8', '#4a565f', 3);
  // Cúpula del botón con degradado radial; baja al presionarse.
  const press = b.pressed ? 3.5 : 0;
  const g = ctx.createRadialGradient(b.x + b.w * 0.36, b.y - 1 + press, 2, b.x + b.w / 2, b.y + 4 + press, b.w * 0.62);
  g.addColorStop(0, c.light); g.addColorStop(0.5, c.main); g.addColorStop(1, c.dark);
  ctx.fillStyle = g; ctx.strokeStyle = c.dark; ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(b.x + b.w / 2, b.y + 5 + press * 0.4, b.w / 2, b.pressed ? 4.5 : 7, 0, Math.PI, 0);
  ctx.lineTo(b.x + b.w, b.y + 7); ctx.lineTo(b.x, b.y + 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(b.x + b.w * 0.36, b.y + 1.5 + press, 5, 2.2, -0.35, 0, 7); ctx.fill();
  if (!b.pressed && !REDUCED_MOTION) {
    const pulse = 0.16 + Math.sin(elapsed * 4) * 0.08;
    ctx.strokeStyle = 'rgba(255,255,255,' + pulse.toFixed(3) + ')';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(b.x + b.w / 2, b.y + 6, b.w / 2 + 5, 8, 0, 0, 7); ctx.stroke();
  }
}

function drawGate() {
  const gt = world.gate;
  if (!gt || (gt.openT || 0) >= 1) return;
  const c = gt.color || { main: '#e33d1e', dark: '#7a1500', light: '#ffd77c' };
  const lift = (gt.openT || 0) * gt.h;
  // Postes laterales 3D fijos (no suben con la reja).
  box3d(gt.x - 6, gt.y - 4, 7, gt.h + 4, '#7d8b96', '#c3ced4', '#4a565f', 3);
  box3d(gt.x + gt.w - 1, gt.y - 4, 7, gt.h + 4, '#7d8b96', '#c3ced4', '#4a565f', 3);
  ctx.save();
  ctx.beginPath(); ctx.rect(gt.x - 2, gt.y - 2, gt.w + 4, gt.h + 2); ctx.clip();
  ctx.translate(0, -lift);
  // Fondo translúcido del color y barras cilíndricas con luz.
  ctx.fillStyle = c.dark; ctx.globalAlpha = 0.35;
  ctx.fillRect(gt.x, gt.y, gt.w, gt.h);
  ctx.globalAlpha = 1;
  const bars = Math.max(3, Math.round(gt.w / 11));
  for (let i = 0; i < bars; i++) {
    const bx = gt.x + 3 + (i * (gt.w - 6)) / Math.max(1, bars - 1);
    const bg = ctx.createLinearGradient(bx - 3.4, 0, bx + 3.4, 0);
    bg.addColorStop(0, c.dark); bg.addColorStop(0.38, c.light);
    bg.addColorStop(0.62, c.main); bg.addColorStop(1, c.dark);
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.roundRect(bx - 3.4, gt.y, 6.8, gt.h, 3); ctx.fill();
    // Punta cónica de cada barra.
    poly([bx - 3.4, gt.y + 7, bx, gt.y - 1, bx + 3.4, gt.y + 7], c.main);
  }
  // Travesaños horizontales con remaches.
  for (const ry of [gt.y + 12, gt.y + gt.h / 2, gt.y + gt.h - 16]) {
    const rg = ctx.createLinearGradient(0, ry, 0, ry + 9);
    rg.addColorStop(0, c.light); rg.addColorStop(0.5, c.main); rg.addColorStop(1, c.dark);
    ctx.fillStyle = rg; ctx.fillRect(gt.x, ry, gt.w, 9);
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(gt.x, ry, gt.w, 2);
    ctx.fillStyle = c.dark;
    for (let i = 0; i < bars; i++) {
      const bx = gt.x + 3 + (i * (gt.w - 6)) / Math.max(1, bars - 1);
      ctx.beginPath(); ctx.arc(bx, ry + 4.5, 1.9, 0, 7); ctx.fill();
    }
  }
  ctx.strokeStyle = c.dark; ctx.lineWidth = 2.2;
  ctx.strokeRect(gt.x + 1, gt.y + 1, gt.w - 2, gt.h - 2);
  ctx.restore();
  // Viga superior fija.
  box3d(gt.x - 8, gt.y - 11, gt.w + 16, 8, '#96683c', '#c89a5a', '#5e3a17', 4);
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
  // Estela suave de burbujas al flotar y líneas al caer rápido.
  if (floatMode && !REDUCED_MOTION) {
    for (let i = 1; i <= 4; i++) {
      const ty = cy + 26 + i * 15 + Math.sin(frame * 0.3 + i) * 2.5;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.34 - i * 0.07).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(cx + Math.sin(frame * 0.22 + i * 1.4) * 6, ty, 6.5 - i * 1.1, 0, 7); ctx.fill();
    }
  } else if (!player.ground && player.vy > 430 && !REDUCED_MOTION) {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    for (const ox of [-24, 0, 24]) {
      ctx.beginPath(); ctx.moveTo(cx + ox, cy - 44); ctx.lineTo(cx + ox, cy - 70); ctx.stroke();
    }
  }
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
    const br = 27 + Math.sin(frame * 0.12) * 1.5;
    const g = ctx.createRadialGradient(-10, -12, 3, 0, 0, br * 1.12);
    g.addColorStop(0, '#ffe3c2'); g.addColorStop(0.45, '#f2c79b');
    g.addColorStop(0.8, '#e0a26c'); g.addColorStop(1, '#c07f45');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, br, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a96f3d'; ctx.lineWidth = 2; ctx.stroke();
    // Luz de borde inferior y brillo especular de globo.
    ctx.strokeStyle = 'rgba(255,240,215,0.65)'; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, 0, br - 2.5, Math.PI * 0.55, Math.PI * 1.05); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath(); ctx.ellipse(-11, -14, 6.5, 3.6, -0.6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,150,150,0.4)';
    ctx.beginPath(); ctx.ellipse(-17, 3, 5, 3.4, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(17, 3, 5, 3.4, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); // ojos "> <"
    ctx.moveTo(-14, -10); ctx.lineTo(-8, -6); ctx.lineTo(-14, -2);
    ctx.moveTo(14, -10); ctx.lineTo(8, -6); ctx.lineTo(14, -2);
    ctx.stroke();
    // Boca pequeña abierta, mismo color que en la referencia.
    ctx.fillStyle = '#7e2f1c';
    ctx.beginPath(); ctx.ellipse(0, 8, 4.5, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#c65a4a';
    ctx.beginPath(); ctx.ellipse(0, 11, 3, 2.4, 0, 0, 7); ctx.fill();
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
    // Pies con volumen (detrás del cuerpo).
    ctx.strokeStyle = '#a96f3d'; ctx.lineWidth = 1.5;
    for (const fx of [-13, 13]) {
      const fg2 = ctx.createRadialGradient(fx - 3, 24, 1.5, fx, 27, 10);
      fg2.addColorStop(0, '#f2c79b'); fg2.addColorStop(1, '#c98a52');
      ctx.fillStyle = fg2;
      ctx.beginPath(); ctx.ellipse(fx, 27, 8.5, 6, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(140,90,45,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(fx - 3, 24); ctx.lineTo(fx - 3, 29); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx + 2, 24); ctx.lineTo(fx + 2, 29); ctx.stroke();
      ctx.strokeStyle = '#a96f3d'; ctx.lineWidth = 1.5;
    }
    // Brazos cortos con degradado a los lados.
    for (const [ax, rot] of [[-26, 0.35], [26, -0.35]]) {
      const ag = ctx.createRadialGradient(ax - 2, 2, 2, ax, 8, 14);
      ag.addColorStop(0, '#f2c79b'); ag.addColorStop(1, '#cf9257');
      ctx.fillStyle = ag;
      ctx.beginPath(); ctx.ellipse(ax, 8, 6, 12, rot, 0, 7); ctx.fill(); ctx.stroke();
    }
    // Cuerpo: pera redondeada, estrecho arriba y ancho abajo.
    const g = ctx.createRadialGradient(-11, -16, 4, 0, 2, 46);
    g.addColorStop(0, '#ffe3c2'); g.addColorStop(0.45, '#f2c79b');
    g.addColorStop(0.78, '#e2a66e'); g.addColorStop(1, '#c07f45');
    ctx.fillStyle = g; ctx.strokeStyle = '#a96f3d'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.bezierCurveTo(14, -32, 24, -18, 27, -2);
    ctx.bezierCurveTo(29, 14, 24, 28, 12, 31);
    ctx.quadraticCurveTo(0, 33, -12, 31);
    ctx.bezierCurveTo(-24, 28, -29, 14, -27, -2);
    ctx.bezierCurveTo(-24, -18, -14, -32, 0, -32);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Panza clara, sombra de borde derecho y brillo especular.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.bezierCurveTo(14, -32, 24, -18, 27, -2);
    ctx.bezierCurveTo(29, 14, 24, 28, 12, 31);
    ctx.quadraticCurveTo(0, 33, -12, 31);
    ctx.bezierCurveTo(-24, 28, -29, 14, -27, -2);
    ctx.bezierCurveTo(-24, -18, -14, -32, 0, -32);
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = 'rgba(255,238,214,0.5)';
    ctx.beginPath(); ctx.ellipse(0, 17, 15, 13, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(140,85,35,0.28)';
    ctx.beginPath(); ctx.ellipse(25, 4, 9, 26, 0.15, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-13, -17, 5.5, 10, -0.3, 0, 7); ctx.fill();
    ctx.restore();
    // Mejillas rosadas.
    ctx.fillStyle = 'rgba(255,150,150,0.42)';
    ctx.beginPath(); ctx.ellipse(-19, -4, 5.5, 3.6, 0, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.ellipse(19, -4, 5.5, 3.6, 0, 0, 7); ctx.fill();
    // Ojos enormes: blanco con contorno negro, pupilas mirando arriba a la derecha.
    // En Kids, Pou parpadea un instante cada pocos segundos.
    const blink = (elapsed % 3.6) < 0.12;
    const eye = (ex) => {
      if (blink) {
        ctx.strokeStyle = '#191919'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ex - 7, -20); ctx.lineTo(ex + 7, -20); ctx.stroke();
        return;
      }
      const eg = ctx.createRadialGradient(ex - 3, -25, 2, ex, -20, 12);
      eg.addColorStop(0, '#ffffff'); eg.addColorStop(1, '#d9e4ec');
      ctx.fillStyle = eg; ctx.strokeStyle = '#191919'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(ex, -20, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const ig = ctx.createRadialGradient(ex + 1, -24, 1, ex + 3, -22, 7);
      ig.addColorStop(0, '#5a4632'); ig.addColorStop(0.6, '#241a10'); ig.addColorStop(1, '#000');
      ctx.fillStyle = ig;
      ctx.beginPath(); ctx.arc(ex + 3, -22, 6.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(ex + 1, -25, 2.3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.arc(ex + 5.5, -18.5, 1.2, 0, Math.PI * 2); ctx.fill();
    };
    eye(-11); eye(11);
    // Boca grande abierta (óvalo marrón rojizo), como en la referencia.
    const mg = ctx.createRadialGradient(0, -1, 2, 0, 3, 12);
    mg.addColorStop(0, '#9c4230'); mg.addColorStop(1, '#5e1f10');
    ctx.fillStyle = mg; ctx.strokeStyle = '#4a1808'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, 3, 11, 8.5, -0.08, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.save();
    ctx.beginPath(); ctx.ellipse(0, 3, 11, 8.5, -0.08, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#d97a68';
    ctx.beginPath(); ctx.ellipse(0, 9.5, 7, 4.5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-2, 7.8, 3.4, 1.6, -0.2, 0, 7); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
// Instantánea reutilizada para la capa 3D (sin asignar por frame).
const regreso3dSnap = { world: null, player: null, level: 0, mode: 'normal',
  floatMode: false, elapsed: 0, squashT: 0, walkPhase: 0, deflateT: 0,
  celebrating: false, trauma: 0, particles: [], reducedMotion: false };
function draw() {
  if (!ctx || !world) return;
  // Regreso a casa en 3D real (v1.6.0): la capa Three.js solo dibuja;
  // la lógica sigue aquí. Si WebGL falla, se dibuja el 2D de siempre.
  if (window.Regreso3D && state !== 'selector' && state !== 'venganza') {
    regreso3dSnap.world = world; regreso3dSnap.player = player;
    regreso3dSnap.level = level; regreso3dSnap.mode = gameMode;
    regreso3dSnap.floatMode = floatMode; regreso3dSnap.elapsed = elapsed;
    regreso3dSnap.squashT = squashT; regreso3dSnap.walkPhase = walkPhase;
    regreso3dSnap.deflateT = deflateT; regreso3dSnap.celebrating = celebrating;
    regreso3dSnap.trauma = trauma; regreso3dSnap.particles = particles;
    regreso3dSnap.screen = world.screenIndex || 0;
    regreso3dSnap.reducedMotion = REDUCED_MOTION;
    if (window.Regreso3D.render(regreso3dSnap)) {
      const badge = $('globo-badge');
      if (badge) badge.classList.toggle('hidden', !floatMode || state !== 'playing');
      return;
    }
  }
  const globoBadge = $('globo-badge');
  if (globoBadge) globoBadge.classList.add('hidden');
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
  for (const d of (world.downdrafts || [])) drawDowndraft(d);
  for (const f of world.fans) drawFan(f);
  for (const w of world.wheels) drawWheel(w);
  for (const hs of world.hazardStars) drawHazardStar(hs);
  for (const sp of (world.springs || [])) drawSpring(sp);
  for (const st of (world.stars || [])) if (!st.taken) drawStar(st);
  for (const cp of (world.checkpoints || [])) drawCheckpoint(cp);
  drawSpikes();
  drawButton();
  if (world.trunk) drawTrunk(world.trunk);
  if (world.house) drawHouse(world.house.x, world.house.platY);
  drawGate();
  drawPlayerShadow();
  drawPou();
  for (const q of particles) {
    if (q.life <= 0) continue;
    ctx.globalAlpha = clamp(q.life / q.max, 0, 1);
    ctx.fillStyle = q.color || (q.dust ? '#d9c9a8' : '#e2fbff');
    ctx.beginPath(); ctx.arc(q.x, q.y, q.size, 0, 7); ctx.fill();
    ctx.globalAlpha *= 0.7;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(q.x - q.size * 0.3, q.y - q.size * 0.3, q.size * 0.38, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if (floatMode) {
    ctx.fillStyle = 'rgba(10,40,70,0.35)';
    ctx.beginPath(); ctx.roundRect(65, 19, 158, 32, 14); ctx.fill();
    const pg2 = ctx.createLinearGradient(0, 15, 0, 47);
    pg2.addColorStop(0, 'rgba(110,205,250,0.92)'); pg2.addColorStop(0.5, 'rgba(42,150,210,0.92)');
    pg2.addColorStop(1, 'rgba(18,96,160,0.94)');
    ctx.fillStyle = pg2; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.roundRect(64, 15, 158, 32, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.roundRect(68, 17.5, 150, 11, 6); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.shadowColor = 'rgba(10,50,90,0.7)'; ctx.shadowOffsetY = 1.5;
    ctx.fillText('🎈 MODO GLOBO', 75, 36);
    ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
  }
  // Primer plano con profundidad: briznas grandes en las esquinas
  // inferiores y viñeta cinematográfica muy suave.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(24,84,34,0.5)';
  for (const baseX of [6, cw - 6]) {
    const dir = baseX < cw / 2 ? 1 : -1;
    for (let i = 0; i < 7; i++) {
      const bx = baseX + dir * i * 13;
      const bh = (44 + ((i * 29) % 38)) * (ch / 720 + 0.35);
      const sway = REDUCED_MOTION ? 0 : Math.sin(elapsed * 1.8 + i * 1.3) * 4;
      ctx.beginPath();
      ctx.moveTo(bx, ch);
      ctx.quadraticCurveTo(bx + dir * 5 + sway, ch - bh * 0.62, bx + dir * (10 + i * 2) + sway, ch - bh);
      ctx.quadraticCurveTo(bx + dir * 12, ch - bh * 0.5, bx + dir * 11, ch);
      ctx.closePath(); ctx.fill();
    }
  }
  const vg = ctx.createRadialGradient(cw / 2, ch / 2, ch * 0.52, cw / 2, ch / 2, cw * 0.72);
  vg.addColorStop(0, 'rgba(8,40,80,0)');
  vg.addColorStop(1, 'rgba(8,40,80,0.16)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, cw, ch);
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
  buildLevel, doorRect, doorTriggerRect, starsFor, SCORE_START, AIR_MAX, FLOAT_SPEED_ADULT,
  get airLeft() { return airLeft; },
  setAirLeft(v) { airLeft = v; },
  get state() { return state; },
  get level() { return level; },
  get score() { return score; },
  get totalScore() { return totalScore; },
  get unlocked() { return unlocked; },
  get unlockedByMode() { return { ...unlockedByMode }; },
  get starsByMode() { return JSON.parse(JSON.stringify(starsByMode)); },
  setGyro(on, tx, ty) {
    controlMode = on ? 'gyro' : 'buttons';
    gyroAvailable = !!on;
    tiltX = tx || 0; tiltY = ty || 0;
    applyControlMode();
  },
  get gyro() { return { active: gyroActive(), tiltX, tiltY, floatMode }; },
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
  updateStarHud, applyScreen,
  get screenIndex() { return world ? (world.screenIndex || 0) : 0; },
  get screenCount() { return world ? (world.screenCount || 1) : 1; },
};
})();
