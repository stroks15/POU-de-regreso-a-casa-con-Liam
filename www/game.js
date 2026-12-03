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
   >=2000: 3, >=1000: 2, si no 1. */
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
const FLOAT_SPEED = 180;         // px/s lateral mientras flota
const JUMP_VY = -560;
const GRAVITY = 1400;
const FLOAT_RISE = -75;          // subida continua al flotar
const SCORE_START = 3000;
const SCORE_DECAY = 25;          // puntos por segundo
const FALL_PENALTY = 100;

/* ---------- Estado ---------- */
const canvas = $('game');
const ctx = canvas.getContext('2d', { alpha: false });
const cfg = window.POU_SUPABASE_CONFIG || {};
const sb = (window.supabase && window.supabase.createClient && cfg.url && cfg.anonKey)
  ? window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true } })
  : null;

let state = 'title';             // title | story | levelSelect | playing | levelComplete | paused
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

/* ---------- Orientación horizontal ---------- */
let landscapeLocked = false;     // true si el bloqueo a paisaje tuvo éxito
let landscapeLockTried = false;
async function lockLandscape() {
  landscapeLockTried = true;
  try {
    // 1) Plugin de Capacitor (APK Android, @capacitor/screen-orientation).
    const cap = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.ScreenOrientation;
    if (cap && typeof cap.lock === 'function') {
      await cap.lock({ orientation: 'landscape' });
      landscapeLocked = true; updateRotateHint(); return true;
    }
  } catch (e) { /* cae al siguiente método */ }
  try {
    // 2) API web estándar (navegador / WebView).
    if (screen.orientation && typeof screen.orientation.lock === 'function') {
      await screen.orientation.lock('landscape');
      landscapeLocked = true; updateRotateHint(); return true;
    }
  } catch (e) { /* el bloqueo no se pudo aplicar */ }
  landscapeLocked = false; updateRotateHint(); return false;
}
function isPortrait() {
  try { return window.innerHeight > window.innerWidth; } catch (e) { return false; }
}
function updateRotateHint() {
  const el = $('rotate-hint');
  if (!el) return;
  // Solo se muestra si la pantalla está en vertical y el bloqueo falló.
  el.classList.toggle('hidden', !(isPortrait() && !landscapeLocked));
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
  const show = controlScheme === 'drag' && !(controlMode === 'gyro' && gyroAvailable);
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
    const r = frame.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const xPct = clamp((e.clientX - r.left) / r.width * 100, 4, 96);
    // Reserva ~70px arriba para no tapar el HUD.
    const yMin = clamp(70 / r.height * 100, 12, 30);
    const yPct = clamp((e.clientY - r.top) / r.height * 100, yMin, 96);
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
    let dx = (e.clientX - c.x) / c.radius;
    let dy = (e.clientY - c.y) / c.radius;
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
  document.getElementById('game-shell').classList.toggle('gyro-mode', controlMode === 'gyro' && gyroAvailable);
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
  el.textContent = gyroAvailable
    ? 'Giroscopio detectado ✓. Inclina el teléfono para moverte y flotar.'
    : 'Giroscopio no detectado en este teléfono: se usan los botones.';
}
function setControlMode(mode) {
  controlMode = (mode === 'gyro') ? 'gyro' : 'buttons';
  hasStoredChoice = true;
  try { localStorage.setItem('pou-control-mode', controlMode); } catch (e) {}
  applyControlMode();
  if (controlMode === 'gyro' && gyroAvailable && state === 'playing') {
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
  if (!gyroAvailable || hasStoredChoice || gyroPromptShown) return;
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
   plataformas móviles {x,y,w,h,baseY,amp,speed}, casa {x, platY}.
   La puerta se deriva de la casa: rect de 44x66 sobre la plataforma. */
function buildLevel(n) {
  const ground = [0, GROUND_Y, W, H - GROUND_Y];
  if (n === 1) {
    return {
      spawn: { x: 90, y: 580 },
      plats: [ground, [560, 470, 300, 44]],
      boxes: [],
      moving: [],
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
  let px = 90, py = GROUND_Y - 110;
  for (let i = 0; i < steps; i++) {
    const w = 110 + Math.floor(rnd() * 50);
    py -= 60 + Math.floor(rnd() * 55);                    // subida por escalón
    px += 120 + Math.floor(rnd() * 90);                   // hueco creciente
    if (px + w > houseX - houseW / 2 - 30) break;
    if (py < 240) py = 240;
    plats.push([px, py, w, 20]);
    // Caja sobre algunas plataformas o en el suelo, como obstáculo/plataforma baja.
    if (n >= 4 && rnd() < 0.55) boxes.push({ x: px + 10 + Math.floor(rnd() * 40), y: py - 40, w: 40, h: 40 });
  }
  if (n >= 4 && rnd() < 0.7) boxes.push({ x: 200 + Math.floor(rnd() * 250), y: GROUND_Y - 44, w: 44, h: 44 });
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
  return {
    spawn: { x: 70, y: 580 },
    plats, boxes, moving,
    house: { x: houseX, platY: houseY },
    hint: '',
  };
}
function doorRect(lv) {
  return { x: lv.house.x - 22, y: lv.house.platY - 66, w: 44, h: 66 };
}
function allPlats(lv) {
  return lv.plats.concat(lv.moving.map(m => [m.x, m.y, m.w, m.h]));
}

/* ---------- Setup / flujo ---------- */
function setupLevel(idx) {
  level = idx;
  world = buildLevel(idx + 1);
  world.boxes = world.boxes.map(b => ({ ...b, vx: 0, vy: 0, ground: false }));
  world.moving = world.moving.map(m => ({ ...m }));
  player = {
    x: world.spawn.x, y: world.spawn.y, w: 40, h: 52,
    vx: 0, vy: 0, ground: false, face: 1, groundPlat: null,
  };
  score = SCORE_START;
  floatMode = false;
  leftHeld = rightHeld = false;
  particles = [];
  updateFloatButton();
  $('level-label').textContent = String(idx + 1);
  $('score').textContent = String(score);
  const hint = $('hint-bar');
  if (world.hint) { hint.textContent = world.hint; }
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
  ['title-screen', 'story-screen', 'levels-screen', 'complete-screen', 'pause-screen']
    .forEach(s => $(s).classList.toggle('hidden', s !== id));
  if (!id) ['title-screen', 'story-screen', 'levels-screen', 'complete-screen', 'pause-screen']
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
function setFloat(on) {
  if (state !== 'playing' || !running) return;
  floatMode = !!on;
  if (floatMode) { player.vy = FLOAT_RISE; }
  else if (player.vy < 0) { player.vy = 0; }
  updateFloatButton();
}
function toggleFloat() { setFloat(!floatMode); }
function updateFloatButton() {
  const b = $('float-btn');
  b.classList.toggle('on', floatMode);
  b.setAttribute('aria-pressed', String(floatMode));
}
function updateBestLabels() {
  document.querySelectorAll('.best-label').forEach(el => { el.textContent = String(best); });
}
function respawn() {
  player.x = world.spawn.x; player.y = world.spawn.y;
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
  score = Math.max(0, score - SCORE_DECAY * dt);
  $('score').textContent = String(Math.floor(score));

  // Plataformas móviles: oscilan verticalmente y arrastran a Pou si está encima.
  for (const m of world.moving) {
    const prevY = m.y;
    m.y = m.baseY + Math.sin(elapsed * m.speed) * m.amp;
    if (player.groundPlat === m) player.y += m.y - prevY;
  }

  // Dirección horizontal: botones/teclado, joystick por arrastre,
  // o inclinación si el modo es giroscopio. Prioridad: botones/teclado,
  // luego joystick, y el giroscopio solo si no se usa nada más.
  let dirX = (rightHeld ? 1 : 0) - (leftHeld ? 1 : 0);
  if (dirX === 0 && controlScheme === 'drag' && Math.abs(joyX) > 0.12) dirX = joyX;
  if (dirX === 0 && controlMode === 'gyro' && gyroAvailable) {
    dirX = Math.abs(tiltX) > 0.12 ? tiltX : 0;
  }
  if (floatMode) {
    player.vx = dirX * FLOAT_SPEED;
    // Flotando con giroscopio: inclinar hacia adelante sube más rápido,
    // hacia atrás baja. Sin giroscopio, subida continua como en el original.
    player.vy = (controlMode === 'gyro' && gyroAvailable)
      ? clamp(FLOAT_RISE + tiltY * 180, -260, 220)
      : FLOAT_RISE;                       // subida continua
    if (frame % 4 === 0) emitParticle();
  } else {
    player.vx = dirX * WALK_SPEED;
    player.vy = Math.min(player.vy + GRAVITY * dt, 760);
  }
  if (dirX !== 0) player.face = dirX < 0 ? -1 : 1;

  // Integración horizontal + bloqueo lateral simple en cajas.
  const prevX = player.x;
  player.x += player.vx * dt;
  player.x = clamp(player.x, 0, W - player.w);
  for (const b of world.boxes) {
    if (!intersects(player, b)) continue;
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

  // Integración vertical + aterrizaje por arriba en plataformas y cajas.
  const prevBottom = player.y + player.h;
  player.y += player.vy * dt;
  const wasGround = player.ground;
  player.ground = false;
  player.groundPlat = null;
  if (player.vy >= 0) {
    for (const p of allPlats(world)) {
      const r = { x: p[0], y: p[1], w: p[2], h: p[3] };
      if (intersects(player, r) && prevBottom <= r.y + 12) {
        player.y = r.y - player.h; player.vy = 0; player.ground = true;
        player.groundPlat = world.moving.find(m => m.x === p[0] && m.y === p[1]) || null;
        break;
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
  if (!floatMode && player.ground && !wasGround) { /* aterrizaje */ }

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

  // Caída fuera del mundo: reaparece en el spawn, sin perder el nivel.
  if (player.y > H + 120) { respawn(); return; }

  // Puerta: al solaparla, nivel completado (nunca está bloqueada).
  if (intersects(player, doorRect(world))) { completeLevel(); return; }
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
  // Nubes a lo ancho de todo el canvas
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 8; i++) {
    const x = ((i * 173 + 60 - elapsed * 6) % (cw + 220) + cw + 220) % (cw + 220) - 110;
    const y = 50 + (i % 3) * 50;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, 7); ctx.arc(x + 30, y - 10, 34, 0, 7); ctx.arc(x + 64, y, 24, 0, 7);
    ctx.fill();
  }
  // Suelo y árboles a lo ancho, a la altura del suelo del mundo.
  const gy = oy + GROUND_Y * scale;
  if (gy < ch) {
    const spacing = 92 * scale;
    const startX = (((ox % spacing) + spacing) % spacing) - spacing;
    for (let x = startX; x < cw + spacing; x += spacing) {
      ctx.fillStyle = '#8a5a2b'; ctx.fillRect(x - 4 * scale, gy - 58 * scale, 8 * scale, 58 * scale);
      ctx.fillStyle = '#3da33d';
      ctx.beginPath(); ctx.arc(x, gy - 78 * scale, 34 * scale, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.arc(x - 22 * scale, gy - 58 * scale, 22 * scale, 0, 7);
      ctx.arc(x + 22 * scale, gy - 58 * scale, 22 * scale, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#5ec92e'; ctx.fillRect(0, gy, cw, Math.max(6, 9 * scale));
    ctx.fillStyle = '#a76a3c'; ctx.fillRect(0, gy + 9 * scale, cw, Math.max(0, ch - gy - 9 * scale));
  }
}
function drawPlatform(x, y, w, h) {
  ctx.fillStyle = '#6b3f1d'; ctx.fillRect(x, y + 6, w, h);          // tierra
  ctx.fillStyle = '#a76a3c'; ctx.fillRect(x, y + 3, w, h - 3);
  ctx.fillStyle = '#5ec92e'; ctx.fillRect(x, y, w, 9);              // hierba
  ctx.fillStyle = '#3da33d';
  for (let xx = x + 4; xx < x + w - 4; xx += 16) ctx.fillRect(xx, y + 9, 6, 4);
  ctx.fillStyle = '#7b4929';
  for (let xx = x + 8; xx < x + w; xx += 26) ctx.fillRect(xx, y + 16, 12, 5);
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
  ctx.fillStyle = '#f1d29a'; ctx.fillRect(hx - 52, platY - 62, 104, 62);
  ctx.strokeStyle = '#c8a06a'; ctx.lineWidth = 2; ctx.strokeRect(hx - 52, platY - 62, 104, 62);
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.moveTo(hx - 64, platY - 60); ctx.lineTo(hx, platY - 108); ctx.lineTo(hx + 64, platY - 60); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5e3a17'; ctx.lineWidth = 3; ctx.stroke();
  // Ventanas
  ctx.fillStyle = '#fff0c4';
  ctx.fillRect(hx - 42, platY - 48, 18, 18); ctx.fillRect(hx + 24, platY - 48, 18, 18);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 2;
  ctx.strokeRect(hx - 42, platY - 48, 18, 18); ctx.strokeRect(hx + 24, platY - 48, 18, 18);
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
function drawPou() {
  // Diseño de la foto de referencia (sin fondo): cuerpo beige en forma
  // de pera/triángulo redondeado, ojos enormes mirando arriba a la
  // derecha, boca grande abierta y brazos/pies pequeños.
  const cx = player.x + player.w / 2, cy = player.y + player.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(player.face, 1);
  if (floatMode) {
    // Misma cara, cuerpo redondo de globo, ojos apretados "> <".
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
    const squash = player.ground ? Math.sin(frame * 0.16) * 0.03 : 0;
    ctx.scale(1 + squash, 1 - squash);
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
    const eye = (ex) => {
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
  for (const p of world.plats) drawPlatform(p[0], p[1], p[2], p[3]);
  for (const m of world.moving) drawPlatform(m.x, m.y, m.w, m.h);
  for (const b of world.boxes) drawBox(b);
  drawHouse(world.house.x, world.house.platY);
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
$('play-btn').addEventListener('click', () => {
  Music.start(); requestGyroPermission(); lockLandscape(); showStory();
});
$('story-play-btn').addEventListener('click', () => { requestGyroPermission(); lockLandscape(); showLevels(); });
$('levels-back-btn').addEventListener('click', showTitle);
$('complete-levels-btn').addEventListener('click', showLevels);
$('complete-retry-btn').addEventListener('click', () => startLevel(completedLevel));
$('complete-next-btn').addEventListener('click', () => startLevel(Math.min(LEVEL_COUNT - 1, completedLevel + 1)));
$('pause-btn').addEventListener('click', () => {
  if (state === 'playing') pauseGame();
  else if (state === 'paused') resumeGame();
});
$('resume-btn').addEventListener('click', resumeGame);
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
  if (state === 'title' && e.key === 'Enter') showStory();
});
window.addEventListener('keyup', e => {
  if (e.key === 'ArrowLeft' || e.key === 'a') leftHeld = false;
  if (e.key === 'ArrowRight' || e.key === 'd') rightHeld = false;
});

/* ---------- Arranque ---------- */
function resize() {
  const r = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(r.width * dpr));
  canvas.height = Math.max(1, Math.round(r.height * dpr));
  updateRotateHint();
  draw();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

loadProgress();
loadBtnLayout();
updateBestLabels();
applyControlMode();
applyControlScheme();
applyBtnLayout();
buildBtnSizeList();
setupJoystick();
for (const d of BTN_DEFS) setupEditDrag(d.id);
setupLevel(0);
showTitle();
resize();
updateRotateHint();
loadRemoteProgress().then(() => { updateBestLabels(); }).catch(() => {});

/* Hooks para pruebas (no afectan al juego). */
window.POU_TEST = {
  buildLevel, doorRect, starsFor, SCORE_START,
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
  lockLandscape, updateRotateHint,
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
};
})();
