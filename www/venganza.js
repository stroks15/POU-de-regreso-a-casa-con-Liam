/* La venganza de Pou — segundo juego, totalmente separado de
   «Pou de regreso a casa con Liam», dentro de la misma APK.
   Adaptación 2D (vista de la casa por cuartos) del video
   «Hoy jugaré la venganza de pou»: primero cuidar a Pou (comida,
   jabón, agua, medicina, pelota y cama), luego cuidar a Pou y
   Poulina (alimentarlos, sala de juegos, compras y la nota de
   Poulina) y al final, de noche, escapar de Pou gigante con el
   autito de juguete. Terror suave, sin violencia gráfica.
   Guardado propio: localStorage 'pou-venganza-progress'. No toca el
   progreso, los modos ni los controles del otro juego.
   Controles: joystick táctil inferior izquierdo + botón circular
   INTERACTUAR a la derecha; teclado flechas/WASD + E o Espacio. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const W = 960, H = 720;
const SAVE_KEY = 'pou-venganza-progress';
const SAVE_VERSION = 2; // v1 = guardados sin campo version
const FIXED_DT = 1 / 60, MAX_STEPS = 4;
const REDUCED_MOTION = typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Casa por cuartos (960x720) ---------- */
const ROOMS = [
  { id: 'cocina', name: 'Cocina', x: 24, y: 24, w: 292, h: 300, floor: '#e8734a', floor2: '#d95f36', wall: '#ffb59a', wall2: '#e88a68' },
  { id: 'bano', name: 'Baño', x: 332, y: 24, w: 268, h: 300, floor: '#4fb3a9', floor2: '#3f9a91', wall: '#a8e6de', wall2: '#6fc4ba' },
  { id: 'recamara', name: 'Recámara', x: 616, y: 24, w: 320, h: 300, floor: '#7a6fc0', floor2: '#695cae', wall: '#c4bcf0', wall2: '#968ad8' },
  { id: 'juegos', name: 'Sala de juegos', x: 24, y: 340, w: 430, h: 356, floor: '#58b368', floor2: '#489a57', wall: '#b5e6a8', wall2: '#7cc96a' },
  { id: 'sala', name: 'Sala', x: 470, y: 340, w: 466, h: 356, floor: '#c98a4b', floor2: '#b57a3e', wall: '#f0d0a0', wall2: '#d9ab6a' },
];
// Paredes con huecos de puerta (60px).
const WALLS = [
  { x: 316, y: 24, w: 16, h: 126 }, { x: 316, y: 210, w: 16, h: 114 },
  { x: 600, y: 24, w: 16, h: 126 }, { x: 600, y: 210, w: 16, h: 114 },
  { x: 24, y: 324, w: 126, h: 16 }, { x: 210, y: 324, w: 250, h: 16 },
  { x: 520, y: 324, w: 220, h: 16 }, { x: 800, y: 324, w: 136, h: 16 },
  { x: 454, y: 340, w: 16, h: 160 }, { x: 454, y: 560, w: 16, h: 136 },
];
const FURNITURE = [
  { x: 44, y: 44, w: 74, h: 96, kind: 'fridge', label: 'Refrigerador' },
  { x: 150, y: 52, w: 140, h: 44, kind: 'counter', label: 'Cocina' },
  { x: 360, y: 48, w: 150, h: 74, kind: 'tub', label: 'Tina' },
  { x: 540, y: 48, w: 44, h: 64, kind: 'shower', label: 'Regadera' },
  { x: 352, y: 250, w: 90, h: 52, kind: 'cabinet', label: 'Botiquín' },
  { x: 660, y: 52, w: 190, h: 104, kind: 'bed', label: 'Cama' },
  { x: 520, y: 560, w: 190, h: 64, kind: 'sofa', label: 'Sofá' },
  { x: 760, y: 384, w: 150, h: 26, kind: 'tv', label: 'Televisión' },
];
const SOLIDS = WALLS.concat(FURNITURE); // una sola vez, no por frame
const STATIONS = {
  fridge: { x: 96, y: 168, icon: '🍔', label: 'Refrigerador' },
  soap: { x: 560, y: 150, icon: '🧼', label: 'Jabón' },
  tub: { x: 435, y: 150, icon: '🛁', label: 'Tina' },
  shower: { x: 562, y: 140, icon: '🚿', label: 'Regadera' },
  medicine: { x: 397, y: 228, icon: '💊', label: 'Medicina' },
  ball: { x: 240, y: 520, icon: '⚽', label: 'Pelota' },
  bed: { x: 755, y: 188, icon: '🛏️', label: 'Cama' },
  door: { x: 884, y: 648, icon: '🚪', label: 'Puerta de salida' },
  table: { x: 220, y: 130, icon: '🧺', label: 'Mesa de la cocina' },
  note: { x: 700, y: 268, icon: '💌', label: 'Nota de Poulina' },
  car: { x: 92, y: 636, icon: '🚗', label: 'Autito de juguete' },
  games: { x: 240, y: 520, icon: '🧸', label: 'Sala de juegos' },
};
const COLLECTIBLES = [
  { id: 0, x: 280, y: 90 }, { id: 1, x: 380, y: 300 }, { id: 2, x: 880, y: 80 },
  { id: 3, x: 70, y: 400 }, { id: 4, x: 420, y: 660 }, { id: 5, x: 520, y: 400 },
  { id: 6, x: 900, y: 470 }, { id: 7, x: 640, y: 660 }, { id: 8, x: 170, y: 300 },
];

/* ---------- Tareas por fase ----------
   Cada paso: etiqueta para la lista, pista, objetivo (estación,
   mascota o zona) y qué llevar. `auto` se completa al llegar. */
const PHASES = [
  {
    title: 'Cuida a Pou',
    steps: [
      { label: 'Recoger comida', hint: 'Ve al refrigerador de la cocina y recoge comida', target: 'fridge', carry: '🍔', need: '🍔' },
      { label: 'Darle de comer a Pou', hint: 'Lleva la comida hasta Pou', target: 'pou', need: '🍔' },
      { label: 'Recoger el jabón', hint: 'El jabón está en el baño', target: 'soap', carry: '🧼', need: '🧼' },
      { label: 'Bañar a Pou en la tina', hint: 'Lleva a Pou a la tina y báñalo con jabón', target: 'tub', need: '🧼' },
      { label: 'Enjuagar a Pou', hint: 'Enjuaga a Pou en la regadera', target: 'shower', need: '🚿' },
      { label: 'Darle su medicina', hint: 'La medicina está en el botiquín del baño', target: 'medicine', need: '💊' },
      { label: 'Jugar con la pelota', hint: 'Juega con Pou en la sala de juegos', target: 'ball', need: '⚽' },
      { label: 'Acostar a Pou a dormir', hint: 'Acuesta a Pou en su cama', target: 'bed', need: '💤' },
    ],
  },
  {
    title: 'Cuida a Pou y Poulina',
    steps: [
      { label: 'Recoger comida para Pou', hint: 'Recoge comida del refrigerador', target: 'fridge', carry: '🍔', need: '🍔' },
      { label: 'Darle de comer a Pou', hint: 'Lleva la comida hasta Pou', target: 'pou', need: '🍔' },
      { label: 'Recoger comida para Poulina', hint: 'Recoge más comida del refrigerador', target: 'fridge', carry: '🍎', need: '🍎' },
      { label: 'Darle de comer a Poulina', hint: 'Lleva la comida hasta Poulina', target: 'poulina', need: '🍎' },
      { label: 'Llevarlos a la sala de juegos', hint: 'Pou y Poulina te siguen: llévalos a la sala de juegos', target: 'games', auto: true, need: '🧸' },
      { label: 'Ir de compras', hint: 'Recoge la caja de compras en la puerta de salida', target: 'door', carry: '🧺', need: '🧺' },
      { label: 'Guardar las compras', hint: 'Deja la caja en la mesa de la cocina', target: 'table', need: '🧺' },
      { label: 'Leer la nota de Poulina', hint: 'Hay una nota en la recámara…', target: 'note', need: '💌' },
    ],
  },
  {
    title: '¡Escapa de Pou gigante!',
    steps: [
      { label: 'Encontrar un transporte', hint: 'Busca el autito de juguete… ¡y no dejes que Pou gigante te atrape!', target: 'car', carry: '🚗', need: '🚗' },
      { label: 'Escapar de la casa', hint: '¡Corre a la puerta de salida con el autito!', target: 'door', auto: true, need: '🚪' },
    ],
  },
];

/* ---------- Estado ---------- */
let active = false;
let screen = 'menu';           // menu | playing | paused | caught | win | note
let onExit = null;
let phase = 0, step = 0, carry = null;
let collected = new Set();
let completed = false;
let player = { x: 700, y: 520, r: 16, face: 1, speed: 168 };
let pou = { x: 180, y: 220, r: 26, face: 1, happy: 0, sleep: false };
let poulina = { x: 260, y: 260, r: 19, face: 1, happy: 0 };
let giant = { x: 780, y: 160, r: 54, face: -1, speed: 116 };
let keys = {};
let joy = { x: 0, y: 0, id: null };
let raf = null, last = 0, elapsed = 0;
let soundOn = true;
let particles = [];
let trauma = 0;               // sacudida suave al ser atrapado
let interactBufferT = 0;      // pulsación anticipada de INTERACTUAR
let stepAcc = 0;
let heartT = 0;               // latido cuando Pou gigante está cerca
let vel = { x: 0, y: 0 };     // velocidad suavizada del cuidador
function burst(x, y, n, color) {
  if (REDUCED_MOTION) return;
  for (let i = 0; i < n; i++) {
    particles.push({
      x, y, vx: (Math.random() - 0.5) * 190, vy: -40 - Math.random() * 130,
      life: 0.45 + Math.random() * 0.35, max: 0.8,
      size: 2 + Math.random() * 3, color,
    });
  }
  if (particles.length > 90) particles.splice(0, particles.length - 90);
}
let toastUntil = 0;

const canvas = () => $('venganza-canvas');
const ctx = () => canvas() && canvas().getContext('2d');

function currentStep() {
  const ph = PHASES[phase];
  return ph ? ph.steps[step] || null : null;
}
function targetPos() {
  const st = currentStep();
  if (!st) return null;
  if (st.target === 'pou') return pou;
  if (st.target === 'poulina') return poulina;
  return STATIONS[st.target] || null;
}
function parseSave(raw) {
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    return (p && typeof p === 'object' && !Array.isArray(p) && p.started) ? p : null;
  } catch (e) { return null; }
}
function save() {
  try {
    const prev = localStorage.getItem(SAVE_KEY);
    if (prev && parseSave(prev)) localStorage.setItem(SAVE_KEY + '-bak', prev);
  } catch (e) {}
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: SAVE_VERSION,
      phase, step, carry, collected: [...collected], completed, started: true,
    }));
  } catch (e) {}
}
function loadSave() {
  let p = null;
  try { p = parseSave(localStorage.getItem(SAVE_KEY)); } catch (e) {}
  if (!p) {
    try { p = parseSave(localStorage.getItem(SAVE_KEY + '-bak')); } catch (e) {}
  }
  if (!p) return null;
  const v = Number.isInteger(p.version) ? p.version : 1;
  if (v > 3) return null; // de una versión futura: no adivinar
  // Guardado v3 del 3D: día/paso equivalen a fase/paso; continuar
  // en 2D no debe borrar el progreso hecho en 3D.
  if (v === 3 && p.phase === undefined) { p.phase = p.day; }
  // Validación (skill save-systems): rangos y tipos sanos siempre,
  // para que un guardado raro nunca deje el juego bloqueado.
  const ph = clamp(Number.isInteger(p.phase) ? p.phase : 0, 0, PHASES.length - 1);
  return {
    phase: ph,
    step: clamp(Number.isInteger(p.step) ? p.step : 0, 0, PHASES[ph].steps.length - 1),
    carry: typeof p.carry === 'string' ? p.carry : null,
    collected: Array.isArray(p.collected)
      ? p.collected.filter(id => Number.isInteger(id) && id >= 0 && id < COLLECTIBLES.length)
      : [],
    completed: !!p.completed,
    started: true,
  };
}
function resetPositions() {
  player = { x: 700, y: 520, r: 16, face: 1, speed: 168 };
  pou = { x: 180, y: 220, r: 26, face: 1, happy: 0, sleep: false };
  poulina = { x: 260, y: 260, r: 19, face: 1, happy: 0 };
  giant = { x: 780, y: 160, r: 54, face: -1, speed: 116 };
  if (phase === 2) { player.x = 700; player.y = 600; }
}
function startPhase(p, s) {
  phase = clamp(p, 0, 2); step = s || 0; carry = null;
  interactBufferT = 0; vel = { x: 0, y: 0 };
  resetPositions();
  save();
}
function newGame() {
  collected = new Set(); completed = false;
  startPhase(0, 0);
  screen = 'playing';
  showPanels();
  toast('Cuida a Pou: sigue la lista de tareas');
  sfx('start');
  runLoop();
}
function continueGame() {
  const p = loadSave();
  if (!p) { newGame(); return; }
  collected = new Set(p.collected);
  completed = p.completed;
  phase = p.phase; step = p.step; carry = p.carry;
  resetPositions();
  screen = 'playing';
  showPanels();
  toast(PHASES[phase].title);
  runLoop();
}

/* ---------- Sonidos WebAudio sencillos ---------- */
let ac = null, ambientTimer = null, master = null;
function audio() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain();
      master.gain.value = 0.9;
      const comp = ac.createDynamicsCompressor();
      comp.threshold.value = -18; comp.ratio.value = 6;
      comp.attack.value = 0.003; comp.release.value = 0.24;
      master.connect(comp); comp.connect(ac.destination);
    }
    if (ac.state === 'suspended') ac.resume();
  } catch (e) { return null; }
  return ac;
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (!soundOn || !audio()) return;
  const t = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'triangle';
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol || 0.07, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master || ac.destination);
  o.start(t); o.stop(t + dur + 0.05);
}
function sfx(name) {
  if (!soundOn) return;
  try {
    const vary = 1 + (Math.random() - 0.5) * 0.07;
    if (name === 'pick') tone(660 * vary, 0.12, 'triangle', 0.08, 990 * vary);
    else if (name === 'heart') { tone(58, 0.14, 'sine', 0.16, 45); tone(52, 0.12, 'sine', 0.12, 42, 0.16); }
    else if (name === 'task') { tone(523, 0.14, 'triangle', 0.09); tone(784, 0.2, 'triangle', 0.09, null, 0.1); }
    else if (name === 'phase') [392, 523, 659, 784].forEach((f, i) => tone(f, 0.22, 'triangle', 0.09, null, i * 0.11));
    else if (name === 'scare') { tone(196, 0.5, 'sawtooth', 0.1, 98); tone(147, 0.6, 'sawtooth', 0.08, 73, 0.08); }
    else if (name === 'win') [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.26, 'triangle', 0.09, null, i * 0.12));
    else if (name === 'start') { tone(440, 0.16, 'triangle', 0.08); tone(660, 0.2, 'triangle', 0.08, null, 0.1); }
    else if (name === 'pop') tone(880 * vary, 0.09, 'sine', 0.08, 1320 * vary);
  } catch (e) {}
}
function ambient() {
  if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; }
  if (!active || !soundOn) return;
  ambientTimer = setInterval(() => {
    if (!active || screen !== 'playing' || !soundOn || document.hidden) return;
    if (phase === 2) { tone(98, 0.9, 'sine', 0.05); tone(104, 0.9, 'sine', 0.035, null, 0.45); }
    else tone(phase === 0 ? 523 : 587, 0.5, 'sine', 0.02);
  }, phase === 2 ? 1100 : 2400);
}

/* ---------- Colisiones con paredes y muebles ---------- */
function collideCircle(p, r) {
  p.x = clamp(p.x, 24 + r, W - 24 - r);
  p.y = clamp(p.y, 24 + r, H - 24 - r);
  const solids = SOLIDS;
  for (let pass = 0; pass < 2; pass++) {
    for (const s of solids) {
      const nx = clamp(p.x, s.x, s.x + s.w), ny = clamp(p.y, s.y, s.y + s.h);
      const dx = p.x - nx, dy = p.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r) continue;
      if (d2 > 0.01) {
        const d = Math.sqrt(d2);
        p.x = nx + (dx / d) * r; p.y = ny + (dy / d) * r;
      } else {
        const left = p.x - s.x, right = s.x + s.w - p.x;
        const top = p.y - s.y, bottom = s.y + s.h - p.y;
        const m = Math.min(left, right, top, bottom);
        if (m === left) p.x = s.x - r;
        else if (m === right) p.x = s.x + s.w + r;
        else if (m === top) p.y = s.y - r;
        else p.y = s.y + s.h + r;
      }
    }
  }
}
function moveToward(p, tx, ty, speed, dt, r) {
  const dx = tx - p.x, dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 2) return d;
  const stepLen = Math.min(d, speed * dt);
  p.x += (dx / d) * stepLen; p.y += (dy / d) * stepLen;
  if (Math.abs(dx) > 4) p.face = dx < 0 ? -1 : 1;
  collideCircle(p, r);
  return d;
}

/* ---------- Lógica de tareas ---------- */
function toast(msg) {
  const el = $('veng-toast');
  if (el) { el.textContent = msg; el.classList.remove('hidden'); }
  toastUntil = elapsed + 3.2;
}
function completeStep() {
  const st = currentStep();
  if (!st) return;
  if (st.carry) { carry = st.carry; sfx('pick'); }
  else if (carry && st.target !== 'car') carry = null;
  if (st.target === 'pou') pou.happy = 1.6;
  if (st.target === 'poulina') poulina.happy = 1.6;
  if (st.target === 'bed') pou.sleep = true;
  step++;
  sfx('task');
  burst(player.x, player.y - 30, 12, '#ffe27a');
  const ph = PHASES[phase];
  if (step >= ph.steps.length) {
    if (phase === 0) {
      startPhase(1, 0); pou.sleep = false;
      toast('¡Pou durmió bien! Ahora cuida también a Poulina');
      sfx('phase');
    } else if (phase === 1) {
      startPhase(2, 0);
      toast('De noche… Pou se volvió gigante. ¡Busca el autito y escapa!');
      sfx('scare');
      ambient();
    } else {
      winGame();
      return;
    }
  } else {
    toast('✓ ' + st.label);
  }
  save();
}
function interact() {
  if (!active || screen !== 'playing') return false;
  const st = currentStep();
  const tp = targetPos();
  if (!st || !tp) return false;
  if (dist(player, tp) > 92) {
    // Buffer (skill input-systems): si pulsó un poco antes de llegar,
    // la acción se guarda 0.18 s y se ejecuta al entrar en rango.
    interactBufferT = 0.18;
    toast('Acércate a: ' + st.hint);
    return false;
  }
  interactBufferT = 0;
  if (st.target === 'note') {
    screen = 'note';
    showPanels();
    sfx('pop');
    return true;
  }
  completeStep();
  return true;
}
function closeNote() {
  if (screen !== 'note') return;
  screen = 'playing';
  showPanels();
  completeStep(); // la nota lleva a la fase de noche
}
function caught() {
  screen = 'caught';
  if (!REDUCED_MOTION) trauma = 0.65;
  burst(player.x, player.y - 20, 16, '#ff9d8a');
  sfx('scare');
  showPanels();
  draw();
}
function retryPhase3() {
  startPhase(2, 0);
  screen = 'playing';
  showPanels();
  toast('Otra vez: busca el autito y escapa');
  runLoop();
}
function winGame() {
  completed = true;
  screen = 'win';
  save();
  sfx('win');
  showPanels();
  draw();
}

function update(dt) {
  elapsed += dt;
  trauma = Math.max(0, trauma - dt * 1.5);
  for (const q of particles) {
    q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 260 * dt; q.life -= dt;
  }
  let alive = 0;
  for (let i = 0; i < particles.length; i++) {
    if (particles[i].life > 0) particles[alive++] = particles[i];
  }
  particles.length = alive;
  if (interactBufferT > 0) {
    interactBufferT = Math.max(0, interactBufferT - dt);
    const st0 = currentStep(), tp0 = targetPos();
    if (screen === 'playing' && st0 && tp0 && !st0.auto && dist(player, tp0) <= 92) {
      interactBufferT = 0;
      interact();
    }
  }
  if (toastUntil && elapsed > toastUntil) {
    const el = $('veng-toast');
    if (el) el.classList.add('hidden');
    toastUntil = 0;
  }
  if (screen !== 'playing') return;
  // Movimiento del cuidador: teclado o joystick.
  let mx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0) + joy.x;
  let my = (keys.down ? 1 : 0) - (keys.up ? 1 : 0) + joy.y;
  const len = Math.hypot(mx, my);
  // Zona muerta radial con reescalado: sin salto al salir de ella y
  // con velocidad analógica según cuánto se empuja el joystick.
  let mag = 0;
  if (len > 0.12) mag = Math.min(1, (len - 0.12) / 0.88);
  const speed = player.speed * (carry === '🚗' ? 1.28 : 1);
  const tx = len > 0 ? (mx / len) * mag * speed : 0;
  const ty = len > 0 ? (my / len) * mag * speed : 0;
  const blend = Math.min(1, dt * 12); // aceleración/fricción suaves
  vel.x += (tx - vel.x) * blend;
  vel.y += (ty - vel.y) * blend;
  if (Math.hypot(vel.x, vel.y) > 4) {
    player.x += vel.x * dt;
    player.y += vel.y * dt;
    if (Math.abs(vel.x) > 24) player.face = vel.x < 0 ? -1 : 1;
    collideCircle(player, player.r);
  }
  // Las mascotas te siguen durante el cuidado.
  if (phase < 2) {
    // Si una mascota se queda tras una pared, aparece junto a ti.
    if (!pou.sleep && dist(pou, player) > 300) { pou.x = player.x - 44 * player.face; pou.y = player.y + 26; }
    if (phase === 1 && dist(poulina, player) > 340) { poulina.x = player.x - 78 * player.face; poulina.y = player.y + 40; }
    if (!pou.sleep) moveToward(pou, player.x - 44 * player.face, player.y + 26, 150, dt, 20);
    if (phase === 1) moveToward(poulina, player.x - 78 * player.face, player.y + 40, 145, dt, 15);
    pou.happy = Math.max(0, pou.happy - dt);
    poulina.happy = Math.max(0, poulina.happy - dt);
  } else {
    // Pou gigante persigue respetando paredes y puertas.
    moveToward(giant, player.x, player.y, giant.speed, dt, 26);
    // Latido adaptativo: más rápido cuanto más cerca está el gigante.
    const gd = dist(giant, player);
    heartT -= dt;
    if (gd < 300 && heartT <= 0) {
      sfx('heart');
      heartT = clamp(gd / 300, 0.25, 1) * 0.95;
    }
    if (dist(giant, player) < 64) { caught(); return; }
  }
  // Coleccionables.
  for (const c of COLLECTIBLES) {
    if (!collected.has(c.id) && dist(player, c) < 34) {
      collected.add(c.id);
      sfx('pop');
      burst(c.x, c.y, 10, '#b7e39a');
      toast('Coleccionable ' + collected.size + ' de 9');
      save();
    }
  }
  // Pasos automáticos al llegar a la zona.
  const st = currentStep();
  const tp = targetPos();
  if (st && st.auto && tp && dist(player, tp) < 84) completeStep();
  updateInteractLabel();
}
function updateInteractLabel() {
  const btn = $('veng-interact');
  if (!btn) return;
  const st = currentStep();
  const tp = targetPos();
  const near = st && tp && dist(player, tp) <= 92 && !st.auto;
  btn.classList.toggle('ready', !!near);
  btn.textContent = near ? 'INTERACTUAR' : 'INTERACTUAR';
}

/* ---------- Dibujo ---------- */
/* ---------- Utilidades pseudo-3D (v1.3.0) ----------
   Volumen en Canvas 2D: cara superior iluminada, frente con
   degradado, lateral en sombra y sombra proyectada. Solo dibujo:
   paredes, muebles sólidos y colisiones no cambian. */
function poly(c, pts, fill) {
  c.fillStyle = fill;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fill();
}
function softShadow(c, x, y, rx, ry, alpha) {
  if (!Number.isFinite(x + y + rx + ry) || rx <= 0 || ry <= 0) return;
  c.fillStyle = 'rgba(20,12,30,' + (alpha || 0.3) + ')';
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
  c.fillStyle = 'rgba(20,12,30,' + ((alpha || 0.3) * 0.55) + ')';
  c.beginPath(); c.ellipse(x, y, rx * 0.68, ry * 0.68, 0, 0, 7); c.fill();
}
// Mueble pseudo-3D: sombra, cara superior y lateral extruidos
// hacia arriba-derecha, frente con degradado y bisel de luz.
function box3d(c, x, y, w, h, front, top, side, d) {
  d = d === undefined ? 9 : d;
  softShadow(c, x + w / 2 + 6, y + h + 6, w * 0.54, 7, 0.3);
  poly(c, [x, y, x + d, y - d, x + w + d, y - d, x + w, y], top);
  poly(c, [x + w, y, x + w + d, y - d, x + w + d, y + h - d, x + w, y + h], side);
  c.fillStyle = front; c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(255,255,255,0.32)'; c.fillRect(x, y, w, 2.4);
  c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x, y, 2.4, h);
  c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(x, y + h - 3.4, w, 3.4);
}

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function drawPouChar(c, x, y, r, opts) {
  const o = opts || {};
  softShadow(c, x + r * 0.12, y + r * 1.0, r * 0.82, r * 0.21, o.giant ? 0.42 : 0.3);
  c.save();
  c.translate(x, y);
  c.scale(o.face || 1, 1);
  const bob = o.sleep ? Math.sin(elapsed * 2) * 2 : Math.abs(Math.sin(elapsed * 6 + x * 0.02)) * (o.giant ? 2 : 3);
  c.translate(0, -bob);
  // Pies con volumen bajo el cuerpo.
  c.fillStyle = o.dark || '#c98a52';
  c.beginPath(); c.ellipse(-r * 0.42, r * 0.94, r * 0.3, r * 0.16, 0, 0, 7); c.fill();
  c.beginPath(); c.ellipse(r * 0.42, r * 0.94, r * 0.3, r * 0.16, 0, 0, 7); c.fill();
  const g = c.createRadialGradient(-r * 0.34, -r * 0.44, r * 0.14, 0, r * 0.05, r * 1.22);
  g.addColorStop(0, o.light || '#ffe3c2');
  g.addColorStop(0.48, o.color || '#f2c79b');
  g.addColorStop(0.82, o.mid || '#e2a66e');
  g.addColorStop(1, o.dark || '#c07f45');
  c.fillStyle = g; c.strokeStyle = o.dark || '#b97f4e'; c.lineWidth = Math.max(2, r * 0.07);
  c.beginPath();
  c.moveTo(0, -r);
  c.bezierCurveTo(r * 0.55, -r, r * 0.95, -r * 0.4, r * 0.92, r * 0.25);
  c.bezierCurveTo(r * 0.88, r * 0.8, r * 0.45, r, 0, r);
  c.bezierCurveTo(-r * 0.45, r, -r * 0.88, r * 0.8, -r * 0.92, r * 0.25);
  c.bezierCurveTo(-r * 0.95, -r * 0.4, -r * 0.55, -r, 0, -r);
  c.closePath(); c.fill(); c.stroke();
  // Panza, sombra de borde y brillo especular (volumen).
  c.save();
  c.beginPath();
  c.moveTo(0, -r);
  c.bezierCurveTo(r * 0.55, -r, r * 0.95, -r * 0.4, r * 0.92, r * 0.25);
  c.bezierCurveTo(r * 0.88, r * 0.8, r * 0.45, r, 0, r);
  c.bezierCurveTo(-r * 0.45, r, -r * 0.88, r * 0.8, -r * 0.92, r * 0.25);
  c.bezierCurveTo(-r * 0.95, -r * 0.4, -r * 0.55, -r, 0, -r);
  c.closePath(); c.clip();
  c.fillStyle = 'rgba(255,238,214,0.45)';
  c.beginPath(); c.ellipse(0, r * 0.55, r * 0.5, r * 0.42, 0, 0, 7); c.fill();
  c.fillStyle = o.giant ? 'rgba(30,16,8,0.4)' : 'rgba(140,85,35,0.26)';
  c.beginPath(); c.ellipse(r * 0.86, r * 0.1, r * 0.3, r * 0.85, 0.15, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  c.beginPath(); c.ellipse(-r * 0.42, -r * 0.56, r * 0.19, r * 0.32, -0.3, 0, 7); c.fill();
  c.restore();
  c.fillStyle = 'rgba(255,150,150,0.4)';
  c.beginPath(); c.ellipse(-r * 0.64, -r * 0.08, r * 0.19, r * 0.12, 0, 0, 7); c.fill();
  c.beginPath(); c.ellipse(r * 0.64, -r * 0.08, r * 0.19, r * 0.12, 0, 0, 7); c.fill();
  if (o.bow) {
    for (const [bx, by, rot] of [[-r * 0.35, -r * 0.92, -0.5], [r * 0.1, -r * 0.98, 0.5]]) {
      const bg = c.createRadialGradient(bx - 3, by - 3, 1.5, bx, by, r * 0.3);
      bg.addColorStop(0, '#ffb3cd'); bg.addColorStop(1, '#e04a7d');
      c.fillStyle = bg; c.strokeStyle = '#b02a58'; c.lineWidth = 1.4;
      c.beginPath(); c.ellipse(bx, by, r * 0.28, r * 0.16, rot, 0, 7); c.fill(); c.stroke();
    }
    c.fillStyle = '#ffd93b';
    c.beginPath(); c.arc(-r * 0.12, -r * 0.95, r * 0.11, 0, 7); c.fill();
  }
  const eyeY = -r * 0.42, eyeR = r * 0.3;
  for (const ex of [-r * 0.34, r * 0.34]) {
    if (o.sleep) {
      c.strokeStyle = '#3a2412'; c.lineWidth = Math.max(2, r * 0.08); c.lineCap = 'round';
      c.beginPath(); c.moveTo(ex - eyeR * 0.7, eyeY); c.lineTo(ex + eyeR * 0.7, eyeY); c.stroke();
    } else {
      const eg = c.createRadialGradient(ex - eyeR * 0.3, eyeY - eyeR * 0.35, eyeR * 0.2, ex, eyeY, eyeR * 1.05);
      eg.addColorStop(0, '#ffffff'); eg.addColorStop(1, o.giant ? '#f3d9c9' : '#d9e4ec');
      c.fillStyle = eg; c.strokeStyle = '#191919'; c.lineWidth = Math.max(1.5, r * 0.06);
      c.beginPath(); c.arc(ex, eyeY, eyeR, 0, 7); c.fill(); c.stroke();
      const ig = c.createRadialGradient(ex + r * 0.04, eyeY - r * 0.02, 1, ex + r * 0.08, eyeY + r * 0.03, eyeR * 0.58);
      if (o.giant) { ig.addColorStop(0, '#ff8a6b'); ig.addColorStop(0.55, '#e02a1e'); ig.addColorStop(1, '#6d0d08'); }
      else { ig.addColorStop(0, '#5a4632'); ig.addColorStop(0.6, '#241a10'); ig.addColorStop(1, '#000'); }
      c.fillStyle = ig;
      c.beginPath(); c.arc(ex + r * 0.08, eyeY + r * 0.03, eyeR * 0.52, 0, 7); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(ex, eyeY - eyeR * 0.25, eyeR * 0.2, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.75)';
      c.beginPath(); c.arc(ex + eyeR * 0.34, eyeY + eyeR * 0.22, eyeR * 0.11, 0, 7); c.fill();
    }
  }
  if (o.giant) {
    c.strokeStyle = '#3a2412'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-r * 0.62, -r * 0.78); c.lineTo(-r * 0.12, -r * 0.62); c.stroke();
    c.beginPath(); c.moveTo(r * 0.62, -r * 0.78); c.lineTo(r * 0.12, -r * 0.62); c.stroke();
  }
  const mg = c.createRadialGradient(0, r * 0.18, r * 0.06, 0, r * 0.28, r * 0.36);
  mg.addColorStop(0, '#9c4230'); mg.addColorStop(1, '#5e1f10');
  c.fillStyle = mg; c.strokeStyle = '#4a1808'; c.lineWidth = Math.max(1.4, r * 0.045);
  c.beginPath();
  c.ellipse(0, r * 0.28, r * (o.giant ? 0.34 : 0.26), r * (o.happy ? 0.3 : 0.2), 0, 0, 7);
  c.fill(); c.stroke();
  c.save();
  c.beginPath();
  c.ellipse(0, r * 0.28, r * (o.giant ? 0.34 : 0.26), r * (o.happy ? 0.3 : 0.2), 0, 0, 7);
  c.clip();
  c.fillStyle = '#d97a68';
  c.beginPath(); c.ellipse(0, r * 0.46, r * 0.2, r * 0.13, 0, 0, 7); c.fill();
  c.restore();
  if (o.giant) {
    c.fillStyle = '#fff8ec';
    for (const tx of [-0.2, 0, 0.2]) {
      c.beginPath();
      c.moveTo(r * tx - 5, r * 0.12); c.lineTo(r * tx, r * 0.34); c.lineTo(r * tx + 5, r * 0.12);
      c.closePath(); c.fill();
    }
  }
  c.restore();
  if (o.sleep) {
    c.fillStyle = '#fff'; c.font = 'bold 22px system-ui, sans-serif';
    c.fillText('Z z z', x + r * 0.5, y - r - 8 + Math.sin(elapsed * 2) * 3);
  }
  if (o.need) {
    const nb = y - r - 24 + (REDUCED_MOTION ? 0 : Math.sin(elapsed * 3.4) * 2.5);
    c.fillStyle = 'rgba(20,12,30,0.28)';
    c.beginPath(); c.ellipse(x + 2, nb + 17, 13, 4, 0, 0, 7); c.fill();
    poly(c, [x - 6, nb + 13, x + 6, nb + 13, x, nb + 23], '#ffffff');
    const ng = c.createRadialGradient(x - 6, nb - 7, 2, x, nb, 19);
    ng.addColorStop(0, '#ffffff'); ng.addColorStop(0.75, '#fff6e0'); ng.addColorStop(1, '#e8d9b8');
    c.fillStyle = ng;
    c.beginPath(); c.arc(x, nb, 17, 0, 7); c.fill();
    c.strokeStyle = '#b98d55'; c.lineWidth = 2; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath(); c.ellipse(x - 6, nb - 8, 5, 3, -0.6, 0, 7); c.fill();
    c.font = '19px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(o.need, x, (y - r - 24 + (REDUCED_MOTION ? 0 : Math.sin(elapsed * 3.4) * 2.5)) + 1);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
}

function drawPlayer(c) {
  const { x, y } = player;
  softShadow(c, x + 3, y + 22, 19, 6.5, 0.34);
  c.save();
  c.translate(x, y);
  c.scale(player.face, 1);
  const moving = Math.hypot(vel.x, vel.y) > 18;
  const step = moving ? Math.sin(elapsed * 11) * 4.5 : 0;
  const bob = moving ? Math.abs(Math.sin(elapsed * 11)) * 2 : Math.sin(elapsed * 2.2) * 0.8;
  c.translate(0, -bob);
  // Piernas con pantalón degradado y zapatos con suela.
  for (const [lx, off] of [[-11, step], [3, -step]]) {
    const lg = c.createLinearGradient(lx, 6, lx + 9, 22);
    lg.addColorStop(0, '#4a6fa5'); lg.addColorStop(1, '#2c4470');
    c.fillStyle = lg;
    rr(c, lx, 7, 9, 13 + off * 0.35, 3.5); c.fill();
    c.fillStyle = '#f2f2f2';
    rr(c, lx - 1.5, 18 + off * 0.35, 13, 5.5, 2.6); c.fill();
    c.fillStyle = '#e33d1e'; c.fillRect(lx - 1.5, 21.6 + off * 0.35, 13, 2);
  }
  // Torso con playera degradada, cuello y franja.
  const tg = c.createLinearGradient(-15, -14, 15, 12);
  tg.addColorStop(0, '#5ec4f7'); tg.addColorStop(0.55, '#2aa9f2'); tg.addColorStop(1, '#1a6fb0');
  c.fillStyle = tg; c.strokeStyle = '#14608f'; c.lineWidth = 2;
  rr(c, -14.5, -13, 29, 25, 9); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.5)';
  rr(c, -11, -11, 22, 6, 3); c.fill();
  c.fillStyle = '#ffd93b'; c.fillRect(-14.5, 5, 29, 4.5);
  c.strokeStyle = '#14608f'; c.lineWidth = 2;
  c.beginPath(); c.arc(1, -13, 6, 0.15, Math.PI - 0.15); c.stroke();
  // Brazos: manga + piel con degradado; el delantero sostiene.
  for (const [sx, ex, ey] of [[-13, -21, 9 - step * 0.5], [13, 22, 5 + step * 0.3]]) {
    c.strokeStyle = '#1a7fc4'; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.moveTo(sx, -8); c.lineTo(sx + (ex - sx) * 0.45, -1); c.stroke();
    c.strokeStyle = '#eebd8f'; c.lineWidth = 7;
    c.beginPath(); c.moveTo(sx + (ex - sx) * 0.45, -1); c.lineTo(ex, ey); c.stroke();
    c.fillStyle = '#f2c79b';
    c.beginPath(); c.arc(ex, ey, 4.4, 0, 7); c.fill();
  }
  // Cabeza volumétrica con pelo, oreja, ojo brillante y mejilla.
  const hg = c.createRadialGradient(-5, -30, 3, 0, -24, 17);
  hg.addColorStop(0, '#ffe3c2'); hg.addColorStop(0.6, '#f2c79b'); hg.addColorStop(1, '#d99b66');
  c.fillStyle = hg; c.strokeStyle = '#b97f4e'; c.lineWidth = 2;
  c.beginPath(); c.arc(0, -24, 14.5, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#f2c79b';
  c.beginPath(); c.arc(-13.5, -23, 3.6, 0, 7); c.fill(); c.stroke();
  const hair = c.createLinearGradient(0, -40, 0, -26);
  hair.addColorStop(0, '#7a4a26'); hair.addColorStop(1, '#4a2c14');
  c.fillStyle = hair;
  c.beginPath();
  c.arc(0, -27.5, 14.2, Math.PI * 0.98, Math.PI * 2.02);
  c.quadraticCurveTo(7, -33, 2, -30.5);
  c.quadraticCurveTo(-4, -34, -9, -30);
  c.quadraticCurveTo(-13, -33, -14.2, -27.5);
  c.closePath(); c.fill();
  c.fillStyle = 'rgba(255,220,180,0.4)';
  c.beginPath(); c.ellipse(-6, -35, 5.5, 2.4, -0.4, 0, 7); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(6, -23.5, 3.6, 0, 7); c.fill();
  c.fillStyle = '#1c1410';
  c.beginPath(); c.arc(7.2, -23.2, 2, 0, 7); c.fill();
  c.fillStyle = '#fff';
  c.beginPath(); c.arc(6.4, -24.4, 0.9, 0, 7); c.fill();
  c.strokeStyle = '#4a2c14'; c.lineWidth = 1.8; c.lineCap = 'round';
  c.beginPath(); c.moveTo(2.6, -28.6); c.lineTo(9.4, -28.2); c.stroke();
  c.fillStyle = 'rgba(255,150,150,0.45)';
  c.beginPath(); c.ellipse(10.5, -18.5, 3.4, 2.2, 0, 0, 7); c.fill();
  c.strokeStyle = '#9c4a30'; c.lineWidth = 2;
  c.beginPath(); c.arc(5.5, -17.5, 4.2, 0.25, 2.2); c.stroke();
  if (phase === 2) {
    // Linterna metálica con lente brillante.
    const lg2 = c.createLinearGradient(18, -4, 34, 5);
    lg2.addColorStop(0, '#8b9aa5'); lg2.addColorStop(0.55, '#5d6b76'); lg2.addColorStop(1, '#333d45');
    c.fillStyle = lg2; c.strokeStyle = '#222a30'; c.lineWidth = 1.6;
    rr(c, 18, -2.5, 13, 8.5, 3); c.fill(); c.stroke();
    c.fillStyle = '#ffd93b'; c.fillRect(22, -2.5, 3, 8.5);
    const lens = c.createRadialGradient(32, 1.5, 0.6, 32, 1.5, 4.6);
    lens.addColorStop(0, '#ffffff'); lens.addColorStop(0.55, '#ffeeb0'); lens.addColorStop(1, '#f0b84e');
    c.fillStyle = lens;
    c.beginPath(); c.ellipse(31.5, 1.5, 3.4, 4.6, 0, 0, 7); c.fill();
    c.strokeStyle = '#8a6d1f'; c.lineWidth = 1.4; c.stroke();
  }
  c.restore();
  if (carry) {
    const cy = y - 52 + Math.sin(elapsed * 4) * 2.5;
    softShadow(c, x + 2, cy + 17, 15, 4, 0.25);
    const bg = c.createRadialGradient(x - 6, cy - 8, 2, x, cy, 21);
    bg.addColorStop(0, 'rgba(255,255,255,0.95)'); bg.addColorStop(1, 'rgba(255,240,205,0.88)');
    c.fillStyle = bg; c.strokeStyle = 'rgba(185,141,85,0.9)'; c.lineWidth = 1.8;
    c.beginPath(); c.arc(x, cy, 19, 0, 7); c.fill(); c.stroke();
    c.font = '25px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(carry, x, cy + 1);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
}

function drawRoom(c, room) {
  // Suelo con degradado diagonal y luz cenital suave.
  const fg = c.createLinearGradient(room.x, room.y, room.x + room.w, room.y + room.h);
  fg.addColorStop(0, room.floor); fg.addColorStop(1, room.floor2);
  c.fillStyle = fg; c.fillRect(room.x, room.y, room.w, room.h);
  // Baldosas en perspectiva suave: filas que se espacian hacia abajo
  // y juntas verticales que convergen levemente.
  c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = 2;
  let yy = room.y + 34, gap = 34;
  while (yy < room.y + room.h - 4) {
    c.beginPath(); c.moveTo(room.x, yy); c.lineTo(room.x + room.w, yy); c.stroke();
    yy += gap; gap = Math.min(58, gap * 1.16);
  }
  const cxr = room.x + room.w / 2;
  for (let i = -5; i <= 5; i++) {
    c.beginPath();
    c.moveTo(cxr + i * room.w * 0.075, room.y);
    c.lineTo(cxr + i * room.w * 0.115, room.y + room.h);
    c.stroke();
  }
  c.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = room.y; y < room.y + room.h; y += 46) {
    for (let x = room.x; x < room.x + room.w; x += 46) {
      if (((x + y) / 46) % 2 === 0) {
        c.fillRect(x, y, Math.min(46, room.x + room.w - x), Math.min(46, room.y + room.h - y));
      }
    }
  }
  // Pared trasera con zócalo: franja superior con degradado, moldura
  // y sombra que cae sobre el suelo.
  const wh = 30;
  const wg = c.createLinearGradient(0, room.y, 0, room.y + wh);
  wg.addColorStop(0, room.wall || '#e8dcc8'); wg.addColorStop(1, room.wall2 || '#c9b896');
  c.fillStyle = wg; c.fillRect(room.x, room.y, room.w, wh);
  c.fillStyle = 'rgba(255,255,255,0.35)'; c.fillRect(room.x, room.y, room.w, 3);
  c.fillStyle = 'rgba(90,60,35,0.85)'; c.fillRect(room.x, room.y + wh - 6, room.w, 6);
  c.fillStyle = 'rgba(255,240,215,0.5)'; c.fillRect(room.x, room.y + wh - 6, room.w, 2);
  const sh = c.createLinearGradient(0, room.y + wh, 0, room.y + wh + 26);
  sh.addColorStop(0, 'rgba(30,18,40,0.28)'); sh.addColorStop(1, 'rgba(30,18,40,0)');
  c.fillStyle = sh; c.fillRect(room.x, room.y + wh, room.w, 26);
  // Luz ambiental y viñeta de esquinas del cuarto.
  const lg = c.createRadialGradient(room.x + room.w / 2, room.y + room.h * 0.32, 20,
    room.x + room.w / 2, room.y + room.h * 0.5, room.w * 0.75);
  lg.addColorStop(0, 'rgba(255,246,214,0.16)'); lg.addColorStop(1, 'rgba(20,10,35,0.16)');
  c.fillStyle = lg; c.fillRect(room.x, room.y, room.w, room.h);
  // Nombre del cuarto en píldora de cristal.
  c.font = 'bold 12px system-ui, sans-serif';
  const label = room.name.toUpperCase();
  const tw = c.measureText(label).width + 20;
  c.fillStyle = 'rgba(18,12,34,0.42)';
  rr(c, room.x + 8, room.y + room.h - 26, tw, 19, 9); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.2; c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.92)';
  c.fillText(label, room.x + 18, room.y + room.h - 12.5);
}


// Decoración de pared y luz ambiental por cuarto (solo dibujo).
function drawDecor(c) {
  const win = (x, y, w, h) => {
    box3d(c, x, y, w, h, '#8a5a2b', '#c89a5a', '#5e3a17', 5);
    const sky = c.createLinearGradient(0, y, 0, y + h);
    if (phase === 2) { sky.addColorStop(0, '#1c2450'); sky.addColorStop(1, '#0d1230'); }
    else { sky.addColorStop(0, '#a8e6ff'); sky.addColorStop(1, '#e3f7ff'); }
    c.fillStyle = sky; c.fillRect(x + 5, y + 5, w - 10, h - 10);
    if (phase === 2) {
      c.fillStyle = '#fff3b0';
      c.beginPath(); c.arc(x + w - 18, y + 16, 8, 0, 7); c.fill();
      c.fillStyle = '#1c2450';
      c.beginPath(); c.arc(x + w - 13, y + 13, 7, 0, 7); c.fill();
      c.fillStyle = '#fff';
      for (let i = 0; i < 6; i++) {
        c.globalAlpha = 0.5 + 0.5 * Math.sin(elapsed * 3 + i * 1.8);
        c.beginPath(); c.arc(x + 10 + (i * 13) % (w - 18), y + 9 + (i * 7) % (h - 18), 1.5, 0, 7); c.fill();
      }
      c.globalAlpha = 1;
    } else {
      c.fillStyle = '#ffd93b';
      c.beginPath(); c.arc(x + w - 17, y + 15, 8, 0, 7); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.92)';
      c.beginPath(); c.arc(x + 17, y + 15, 7, 0, 7); c.fill();
      c.beginPath(); c.arc(x + 25, y + 12, 5.5, 0, 7); c.fill();
      c.fillStyle = '#63c74d';
      c.beginPath(); c.arc(x + 16, y + h - 4, 15, Math.PI, 0); c.fill();
      c.beginPath(); c.arc(x + w - 14, y + h - 4, 12, Math.PI, 0); c.fill();
      // Haz de luz que entra por la ventana.
      c.save();
      c.globalCompositeOperation = 'lighter';
      const shaft = c.createLinearGradient(x, y + h, x + 60, y + h + 150);
      shaft.addColorStop(0, 'rgba(255,242,190,0.2)'); shaft.addColorStop(1, 'rgba(255,242,190,0)');
      poly(c, [x + 4, y + h, x + w - 4, y + h, x + w + 52, y + h + 148, x + 34, y + h + 148], shaft);
      c.restore();
    }
    c.strokeStyle = '#7a4a22'; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(x + w / 2, y + 4); c.lineTo(x + w / 2, y + h - 4); c.stroke();
    c.beginPath(); c.moveTo(x + 4, y + h / 2); c.lineTo(x + w - 4, y + h / 2); c.stroke();
    poly(c, [x + 9, y + h - 6, x + 24, y + 6, x + 33, y + 6, x + 18, y + h - 6], 'rgba(255,255,255,0.3)');
  };
  win(238, 40, 62, 58);          // cocina
  win(858, 116, 64, 58);         // recámara
  // Reloj de cocina.
  softShadow(c, 205, 66, 17, 5, 0.25);
  const clockG = c.createRadialGradient(197, 50, 3, 203, 58, 19);
  clockG.addColorStop(0, '#ffffff'); clockG.addColorStop(1, '#d9e2e8');
  c.fillStyle = clockG; c.strokeStyle = '#7a4a22'; c.lineWidth = 3.4;
  c.beginPath(); c.arc(203, 58, 17, 0, 7); c.fill(); c.stroke();
  c.strokeStyle = '#333'; c.lineWidth = 2.2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(203, 58); c.lineTo(203, 47); c.stroke();
  c.beginPath(); c.moveTo(203, 58); c.lineTo(211, 62); c.stroke();
  c.strokeStyle = '#e33d1e'; c.lineWidth = 1.5;
  const sa = elapsed * (Math.PI * 2 / 60);
  c.beginPath(); c.moveTo(203, 58); c.lineTo(203 + Math.sin(sa) * 13, 58 - Math.cos(sa) * 13); c.stroke();
  // Espejo del baño con reflejo.
  box3d(c, 522, 128, 56, 72, '#9fc9d9', '#e3f5ff', '#5d93ad', 5);
  const mir = c.createLinearGradient(522, 128, 578, 200);
  mir.addColorStop(0, '#eaf9ff'); mir.addColorStop(0.55, '#a8dcf7'); mir.addColorStop(1, '#6db9e8');
  c.fillStyle = mir; c.fillRect(527, 133, 46, 62);
  poly(c, [532, 192, 552, 136, 562, 136, 542, 192], 'rgba(255,255,255,0.45)');
  c.strokeStyle = '#7fb8c9'; c.lineWidth = 2.4; c.strokeRect(527, 133, 46, 62);
  // Póster de luna en la recámara.
  box3d(c, 648, 196, 58, 72, '#2b2140', '#4a3673', '#150e24', 5);
  c.fillStyle = '#ffd93b';
  c.beginPath(); c.arc(682, 222, 14, 0, 7); c.fill();
  c.fillStyle = '#2b2140';
  c.beginPath(); c.arc(690, 217, 12.5, 0, 7); c.fill();
  c.fillStyle = '#fff';
  for (let i = 0; i < 7; i++) {
    c.globalAlpha = 0.55 + 0.45 * Math.sin(elapsed * 2.6 + i * 2.1);
    c.beginPath(); c.arc(656 + (i * 11) % 44, 206 + (i * 17) % 54, 1.7, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  // Guirnalda de banderines en la sala de juegos.
  const buntCols = ['#e33d1e', '#ffd93b', '#2aa9f2', '#58b368', '#ff6b9d', '#c084fc'];
  c.strokeStyle = 'rgba(90,58,30,0.8)'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(36, 356); c.quadraticCurveTo(240, 396, 444, 356); c.stroke();
  for (let i = 0; i < 11; i++) {
    const t = (i + 0.5) / 11;
    const bx = 36 + t * 408;
    const by = 356 + Math.sin(t * Math.PI) * 21;
    const sway = REDUCED_MOTION ? 0 : Math.sin(elapsed * 2.4 + i) * 1.8;
    poly(c, [bx - 13, by, bx + 13, by, bx + sway, by + 24], buntCols[i % buntCols.length]);
    poly(c, [bx - 13, by, bx, by, bx + sway, by + 24], 'rgba(255,255,255,0.28)');
  }
  // Planta y cuadro en la sala.
  softShadow(c, 512, 430, 22, 6, 0.3);
  poly(c, [496, 402, 528, 402, 522, 430, 502, 430], '#b5533c');
  c.fillStyle = '#8a3b26'; c.fillRect(494, 396, 36, 8);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.42;
    const sway = REDUCED_MOTION ? 0 : Math.sin(elapsed * 1.7 + i) * 2;
    c.strokeStyle = i % 2 ? '#2f7d32' : '#3da33d'; c.lineWidth = 4.4; c.lineCap = 'round';
    c.beginPath();
    c.moveTo(512, 398);
    c.quadraticCurveTo(512 + Math.cos(a) * 22, 398 + Math.sin(a) * 26,
      512 + Math.cos(a) * 38 + sway, 398 + Math.sin(a) * 44);
    c.stroke();
  }
  box3d(c, 600, 362, 92, 58, '#7a4a22', '#a9743f', '#4a2c10', 5);
  const pic = c.createLinearGradient(0, 367, 0, 415);
  pic.addColorStop(0, '#a8e6ff'); pic.addColorStop(0.62, '#e3f7ff'); pic.addColorStop(1, '#8be04e');
  c.fillStyle = pic; c.fillRect(606, 368, 80, 46);
  c.fillStyle = '#ffd93b';
  c.beginPath(); c.arc(668, 380, 8, 0, 7); c.fill();
  c.fillStyle = '#d63c2a';
  poly(c, [626, 398, 646, 382, 666, 398], '#d63c2a');
  c.fillStyle = '#fdf3d8'; c.fillRect(632, 398, 28, 15);
  c.fillStyle = '#6b4423'; c.fillRect(642, 402, 9, 11);
  // Motas de polvo en la luz del día.
  if (phase !== 2 && !REDUCED_MOTION) {
    for (let i = 0; i < 22; i++) {
      const mx = ((i * 173 + elapsed * 9) % (W - 60)) + 30;
      const my = 60 + ((i * 97) % (H - 140)) + Math.sin(elapsed * 0.9 + i * 1.6) * 10;
      c.fillStyle = 'rgba(255,248,220,' + (0.16 + 0.14 * Math.sin(elapsed * 1.8 + i * 2.2)).toFixed(3) + ')';
      c.beginPath(); c.arc(mx, my, 1.5 + (i % 3) * 0.7, 0, 7); c.fill();
    }
  }
}

function drawFurniture(c) {
  for (const f of FURNITURE) {
    c.save();
    if (f.kind === 'fridge') {
      const fg = c.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
      fg.addColorStop(0, '#ffffff'); fg.addColorStop(0.6, '#e3edf2'); fg.addColorStop(1, '#b9c9d4');
      box3d(c, f.x, f.y, f.w, f.h, fg, '#ffffff', '#8fa5b3');
      c.strokeStyle = '#9aa5ad'; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(f.x + 3, f.y + 30); c.lineTo(f.x + f.w - 3, f.y + 30); c.stroke();
      // Manijas metálicas y brillo de puerta.
      for (const hy of [f.y + 12, f.y + 40]) {
        const hg = c.createLinearGradient(f.x + f.w - 14, 0, f.x + f.w - 8, 0);
        hg.addColorStop(0, '#e8eef2'); hg.addColorStop(1, '#66737d');
        c.fillStyle = hg; rr(c, f.x + f.w - 14, hy, 5.5, 20, 2.6); c.fill();
      }
      c.fillStyle = 'rgba(255,255,255,0.55)';
      poly(c, [f.x + 8, f.y + 4, f.x + 26, f.y + 4, f.x + 14, f.y + f.h - 6, f.x + 4, f.y + f.h - 6], 'rgba(255,255,255,0.35)');
      // Imanes de colores y nota.
      for (const [mx, my, col] of [[16, 44, '#e33d1e'], [30, 52, '#ffd93b'], [18, 64, '#2aa9f2'], [44, 44, '#58b368']]) {
        c.fillStyle = col; c.beginPath(); c.arc(f.x + mx, f.y + my, 4.4, 0, 7); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.75)';
        c.beginPath(); c.arc(f.x + mx - 1.4, f.y + my - 1.4, 1.5, 0, 7); c.fill();
      }
      c.fillStyle = '#fff6c9'; c.fillRect(f.x + 34, f.y + 58, 26, 30);
      c.strokeStyle = '#d9c98a'; c.lineWidth = 1.4; c.strokeRect(f.x + 34, f.y + 58, 26, 30);
      c.font = '24px system-ui, sans-serif'; c.fillText('🍔', f.x + 14, f.y + 24);
    } else if (f.kind === 'counter') {
      const cg = c.createLinearGradient(0, f.y, 0, f.y + f.h);
      cg.addColorStop(0, '#c98a4b'); cg.addColorStop(1, '#96602f');
      box3d(c, f.x, f.y + 10, f.w, f.h - 10, cg, '#f3e2c2', '#6b4423');
      // Encimera de mármol con vetas.
      const mg = c.createLinearGradient(f.x, f.y, f.x + f.w, f.y + 14);
      mg.addColorStop(0, '#ffffff'); mg.addColorStop(1, '#d9e2e8');
      poly(c, [f.x - 3, f.y + 12, f.x + 6, f.y + 3, f.x + f.w + 9, f.y + 3, f.x + f.w + 3, f.y + 12], mg);
      c.strokeStyle = 'rgba(150,170,185,0.6)'; c.lineWidth = 1.3;
      c.beginPath(); c.moveTo(f.x + 16, f.y + 10); c.quadraticCurveTo(f.x + 60, f.y + 4, f.x + 104, f.y + 9); c.stroke();
      // Puertas de alacena con marco y perillas.
      for (let i = 0; i < 3; i++) {
        const dx = f.x + 8 + i * ((f.w - 16) / 3);
        c.strokeStyle = 'rgba(90,55,25,0.75)'; c.lineWidth = 2;
        rr(c, dx, f.y + 17, (f.w - 24) / 3, f.h - 24, 4); c.stroke();
        c.fillStyle = '#ffd77c';
        c.beginPath(); c.arc(dx + (f.w - 24) / 3 - 7, f.y + 26, 2.8, 0, 7); c.fill();
      }
      c.font = '23px system-ui, sans-serif'; c.fillText('🍎 🧀 🍌', f.x + 22, f.y + 8);
    } else if (f.kind === 'tub') {
      softShadow(c, f.x + f.w / 2 + 6, f.y + f.h + 7, f.w * 0.54, 8, 0.3);
      // Cuerpo de la tina con volumen y patas.
      const tg = c.createLinearGradient(0, f.y, 0, f.y + f.h);
      tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.7, '#e3f0f5'); tg.addColorStop(1, '#b9d2de');
      c.fillStyle = tg; c.strokeStyle = '#7fb8c9'; c.lineWidth = 3.4;
      rr(c, f.x, f.y + 8, f.w, f.h - 8, 24); c.fill(); c.stroke();
      c.fillStyle = '#8fa5b3';
      rr(c, f.x + 16, f.y + f.h - 4, 12, 8, 3); c.fill();
      rr(c, f.x + f.w - 28, f.y + f.h - 4, 12, 8, 3); c.fill();
      // Borde superior y agua con degradado.
      c.fillStyle = '#ffffff'; c.strokeStyle = '#9fc9d9'; c.lineWidth = 2.6;
      c.beginPath(); c.ellipse(f.x + f.w / 2, f.y + 17, f.w / 2 - 2, 17, 0, 0, 7); c.fill(); c.stroke();
      const wg = c.createRadialGradient(f.x + f.w * 0.38, f.y + 12, 6, f.x + f.w / 2, f.y + 17, f.w / 2);
      wg.addColorStop(0, '#d9f4ff'); wg.addColorStop(0.6, '#8fd8f7'); wg.addColorStop(1, '#4db3e8');
      c.fillStyle = wg;
      c.beginPath(); c.ellipse(f.x + f.w / 2, f.y + 17, f.w / 2 - 12, 12.5, 0, 0, 7); c.fill();
      // Burbujas con brillo.
      for (let i = 0; i < 9; i++) {
        const bx = f.x + 24 + i * ((f.w - 48) / 8);
        const by = f.y + 13 + (i % 3) * 5 + (REDUCED_MOTION ? 0 : Math.sin(elapsed * 2.4 + i) * 1.4);
        c.fillStyle = 'rgba(255,255,255,0.92)';
        c.beginPath(); c.arc(bx, by, 6.5 - (i % 3), 0, 7); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.95)';
        c.beginPath(); c.arc(bx - 2, by - 2.4, 1.9, 0, 7); c.fill();
      }
      // Grifo cromado.
      c.strokeStyle = '#8fa5b3'; c.lineWidth = 5; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(f.x + 14, f.y + 16); c.lineTo(f.x + 14, f.y - 2);
      c.quadraticCurveTo(f.x + 14, f.y - 9, f.x + 26, f.y - 8);
      c.stroke();
      c.strokeStyle = '#e8eef2'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(f.x + 12.4, f.y + 14); c.lineTo(f.x + 12.4, f.y - 3); c.stroke();
      c.fillStyle = '#e33d1e';
      c.beginPath(); c.arc(f.x + 14, f.y - 11, 4.4, 0, 7); c.fill();
    } else if (f.kind === 'shower') {
      const sg = c.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
      sg.addColorStop(0, 'rgba(220,246,255,0.75)'); sg.addColorStop(1, 'rgba(140,205,235,0.5)');
      box3d(c, f.x, f.y, f.w, f.h, sg, 'rgba(255,255,255,0.9)', 'rgba(90,160,200,0.65)', 6);
      // Reflejo diagonal del cristal y marco.
      poly(c, [f.x + 7, f.y + f.h - 5, f.x + 20, f.y + 4, f.x + 29, f.y + 4, f.x + 16, f.y + f.h - 5], 'rgba(255,255,255,0.4)');
      c.strokeStyle = '#6db9d9'; c.lineWidth = 2.6;
      rr(c, f.x + 1.5, f.y + 1.5, f.w - 3, f.h - 3, 7); c.stroke();
      c.font = '23px system-ui, sans-serif'; c.fillText('🚿', f.x + 9, f.y + 30);
      // Gotas cayendo.
      c.strokeStyle = 'rgba(110,200,250,0.85)'; c.lineWidth = 2; c.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const dx = f.x + 9 + i * 7;
        const dy = f.y + 36 + ((elapsed * 46 + i * 13) % 22);
        c.beginPath(); c.moveTo(dx, dy); c.lineTo(dx - 1.5, dy + 6); c.stroke();
      }
    } else if (f.kind === 'cabinet') {
      const cg = c.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
      cg.addColorStop(0, '#ffffff'); cg.addColorStop(1, '#dde6ec');
      box3d(c, f.x, f.y, f.w, f.h, cg, '#ffffff', '#9aa5ad', 7);
      c.strokeStyle = '#c0392b'; c.lineWidth = 2.6;
      rr(c, f.x + 4, f.y + 4, f.w - 8, f.h - 8, 6); c.stroke();
      const rg = c.createLinearGradient(0, f.y + 8, 0, f.y + f.h - 8);
      rg.addColorStop(0, '#ff7a5e'); rg.addColorStop(1, '#c81e1e');
      c.fillStyle = rg;
      rr(c, f.x + f.w / 2 - 5.5, f.y + 9, 11, 34, 3); c.fill();
      rr(c, f.x + f.w / 2 - 17, f.y + 20.5, 34, 11, 3); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(f.x + 7, f.y + 6, f.w - 26, 3);
    } else if (f.kind === 'bed') {
      softShadow(c, f.x + f.w / 2 + 7, f.y + f.h + 7, f.w * 0.54, 8, 0.32);
      // Cabecera de madera con volumen.
      const hg = c.createLinearGradient(f.x, f.y, f.x + f.w, f.y + 30);
      hg.addColorStop(0, '#a9743f'); hg.addColorStop(1, '#6b4423');
      box3d(c, f.x, f.y, f.w, 30, hg, '#c89a5a', '#4a2c10', 8);
      c.strokeStyle = 'rgba(74,44,16,0.6)'; c.lineWidth = 2;
      for (let i = 1; i < 5; i++) {
        const xx = f.x + (f.w / 5) * i;
        c.beginPath(); c.moveTo(xx, f.y + 4); c.lineTo(xx, f.y + 27); c.stroke();
      }
      // Colchón y cobija con pliegues.
      box3d(c, f.x + 4, f.y + 28, f.w - 8, f.h - 28, '#eef4f7', '#ffffff', '#aebac2', 7);
      const bg = c.createLinearGradient(0, f.y + 46, 0, f.y + f.h);
      bg.addColorStop(0, '#7ed0f7'); bg.addColorStop(0.6, '#4db3e8'); bg.addColorStop(1, '#2a7fc4');
      c.fillStyle = bg;
      rr(c, f.x + 8, f.y + 48, f.w - 16, f.h - 54, 9); c.fill();
      c.strokeStyle = 'rgba(20,80,130,0.45)'; c.lineWidth = 2.2;
      for (let i = 1; i < 4; i++) {
        const yy = f.y + 48 + ((f.h - 54) / 4) * i;
        c.beginPath();
        c.moveTo(f.x + 12, yy);
        c.quadraticCurveTo(f.x + f.w / 2, yy + 5, f.x + f.w - 12, yy);
        c.stroke();
      }
      c.fillStyle = 'rgba(255,255,255,0.45)';
      rr(c, f.x + 12, f.y + 51, f.w - 40, 6, 3); c.fill();
      // Almohada mullida con sombra.
      softShadow(c, f.x + 44, f.y + 52, 32, 6, 0.22);
      const pg = c.createRadialGradient(f.x + 30, f.y + 36, 4, f.x + 42, f.y + 44, 38);
      pg.addColorStop(0, '#ffffff'); pg.addColorStop(1, '#cfdde8');
      c.fillStyle = pg; c.strokeStyle = '#aebac2'; c.lineWidth = 2;
      rr(c, f.x + 13, f.y + 31, 60, 25, 11); c.fill(); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.8)';
      c.beginPath(); c.ellipse(f.x + 30, f.y + 37, 13, 4.5, -0.25, 0, 7); c.fill();
      c.font = '21px system-ui, sans-serif'; c.fillText('💤', f.x + f.w - 40, f.y + 44);
    } else if (f.kind === 'sofa') {
      softShadow(c, f.x + f.w / 2 + 7, f.y + f.h + 7, f.w * 0.54, 8, 0.34);
      // Respaldo, asientos y brazos con volumen.
      const bg = c.createLinearGradient(0, f.y, 0, f.y + f.h);
      bg.addColorStop(0, '#a55fc4'); bg.addColorStop(0.6, '#8e44ad'); bg.addColorStop(1, '#652d7d');
      box3d(c, f.x + 10, f.y, f.w - 20, 30, bg, '#c084fc', '#4a1f5e', 8);
      box3d(c, f.x + 10, f.y + 26, f.w - 20, f.h - 26, bg, '#b57ed6', '#4a1f5e', 8);
      for (let i = 0; i < 3; i++) {
        const cx0 = f.x + 16 + i * ((f.w - 32) / 3);
        const cg = c.createRadialGradient(cx0 + 18, f.y + 36, 4, cx0 + 26, f.y + 46, 34);
        cg.addColorStop(0, '#c084fc'); cg.addColorStop(1, '#7d3a9e');
        c.fillStyle = cg; c.strokeStyle = '#652d7d'; c.lineWidth = 2;
        rr(c, cx0, f.y + 30, (f.w - 40) / 3, f.h - 38, 9); c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,0.4)';
        c.beginPath(); c.ellipse(cx0 + 16, f.y + 37, 11, 3.6, -0.2, 0, 7); c.fill();
        // Botón del respaldo.
        c.fillStyle = '#652d7d';
        c.beginPath(); c.arc(cx0 + (f.w - 40) / 6, f.y + 15, 3, 0, 7); c.fill();
      }
      for (const ax of [f.x, f.x + f.w - 24]) {
        const ag = c.createLinearGradient(ax, f.y + 8, ax + 24, f.y + f.h);
        ag.addColorStop(0, '#b57ed6'); ag.addColorStop(1, '#652d7d');
        box3d(c, ax, f.y + 10, 24, f.h - 10, ag, '#d9b3f2', '#4a1f5e', 6);
      }
      // Cojín amarillo.
      c.save();
      c.translate(f.x + f.w - 52, f.y + 34); c.rotate(0.16);
      const yg = c.createRadialGradient(-6, -7, 3, 0, 0, 24);
      yg.addColorStop(0, '#ffeeb0'); yg.addColorStop(1, '#f0b84e');
      c.fillStyle = yg; c.strokeStyle = '#c99327'; c.lineWidth = 2;
      rr(c, -17, -15, 34, 30, 9); c.fill(); c.stroke();
      c.restore();
    } else if (f.kind === 'tv') {
      softShadow(c, f.x + f.w / 2 + 5, f.y + f.h + 9, f.w * 0.5, 6, 0.32);
      // Mueble bajo y pantalla con cristal.
      box3d(c, f.x + 8, f.y + f.h - 2, f.w - 16, 12, '#7a4a22', '#a9743f', '#4a2c10', 6);
      const fg = c.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
      fg.addColorStop(0, '#3d474f'); fg.addColorStop(1, '#141a20');
      box3d(c, f.x, f.y, f.w, f.h, fg, '#5d6b76', '#0d1116', 6);
      const sg = c.createLinearGradient(f.x, f.y, f.x + f.w, f.y + f.h);
      if (phase === 2) { sg.addColorStop(0, '#23233d'); sg.addColorStop(1, '#0d0d1f'); }
      else { sg.addColorStop(0, '#a8e6ff'); sg.addColorStop(0.55, '#4db3e8'); sg.addColorStop(1, '#1a6fb0'); }
      c.fillStyle = sg;
      rr(c, f.x + 6, f.y + 4.5, f.w - 12, f.h - 9, 4); c.fill();
      if (phase !== 2) {
        c.fillStyle = '#ffd93b';
        c.beginPath(); c.arc(f.x + f.w - 26, f.y + 12, 6, 0, 7); c.fill();
        c.fillStyle = '#58b368';
        c.beginPath(); c.arc(f.x + 34, f.y + f.h - 3, 17, Math.PI, 0); c.fill();
        c.beginPath(); c.arc(f.x + 76, f.y + f.h - 3, 13, Math.PI, 0); c.fill();
      }
      poly(c, [f.x + 14, f.y + f.h - 6, f.x + 52, f.y + 5, f.x + 72, f.y + 5, f.x + 34, f.y + f.h - 6], 'rgba(255,255,255,0.28)');
      c.fillStyle = '#ff5e4d';
      c.beginPath(); c.arc(f.x + f.w - 9, f.y + f.h - 4.5, 1.9, 0, 7); c.fill();
    }
    c.restore();
  }
  // Bloques de juguete como cubos 3D con letra.
  const blocks = [['#e33d1e', '#ff8a75', '#8a1500', 'A', 70, 430], ['#ffd93b', '#ffeeb0', '#b97f00', 'B', 112, 430],
    ['#2aa9f2', '#a8e6ff', '#14608f', 'C', 91, 392], ['#ff6b9d', '#ffb3cd', '#b02a58', 'D', 360, 620]];
  for (const [col, light, dark, letter, x, y] of blocks) {
    const bg = c.createLinearGradient(x, y, x + 38, y + 38);
    bg.addColorStop(0, light); bg.addColorStop(0.45, col); bg.addColorStop(1, dark);
    box3d(c, x, y, 38, 38, bg, light, dark, 8);
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 2;
    rr(c, x + 6, y + 6, 26, 26, 5); c.stroke();
    c.fillStyle = '#fff'; c.font = 'bold 19px system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(letter, x + 19, y + 20);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
  // Pelota de la sala de juegos con volumen.
  softShadow(c, 244, 540, 17, 5, 0.3);
  const ballG = c.createRadialGradient(233, 512, 3, 240, 520, 19);
  ballG.addColorStop(0, '#ffffff'); ballG.addColorStop(0.7, '#e8eef2'); ballG.addColorStop(1, '#9aa5ad');
  c.fillStyle = ballG; c.strokeStyle = '#5d6b76'; c.lineWidth = 2;
  c.beginPath(); c.arc(240, 520, 16, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#2c3440';
  c.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    const px = 240 + Math.cos(a) * 6.4, py = 520 + Math.sin(a) * 6.4;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath(); c.fill();
  c.strokeStyle = 'rgba(70,85,95,0.7)'; c.lineWidth = 1.5;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    c.beginPath();
    c.moveTo(240 + Math.cos(a) * 6.4, 520 + Math.sin(a) * 6.4);
    c.lineTo(240 + Math.cos(a) * 15.4, 520 + Math.sin(a) * 15.4);
    c.stroke();
  }
  c.fillStyle = 'rgba(255,255,255,0.8)';
  c.beginPath(); c.ellipse(233, 511, 4.6, 2.8, -0.6, 0, 7); c.fill();
  // Alfombra redonda de la sala.
  c.save();
  c.globalAlpha = 0.5;
  c.fillStyle = '#8e44ad';
  c.beginPath(); c.ellipse(700, 520, 105, 42, 0, 0, 7); c.fill();
  c.fillStyle = '#a55fc4';
  c.beginPath(); c.ellipse(700, 518, 88, 34, 0, 0, 7); c.fill();
  c.strokeStyle = '#ffd93b'; c.lineWidth = 3;
  c.beginPath(); c.ellipse(700, 518, 70, 26, 0, 0, 7); c.stroke();
  c.restore();
  // Puerta de salida con marco, paneles, luz bajo la puerta y letrero.
  const d = STATIONS.door;
  softShadow(c, d.x + 5, d.y + 28, 42, 7, 0.34);
  box3d(c, d.x - 38, d.y - 56, 76, 82, '#5a3413', '#8a5a2b', '#33200c', 7);
  const dg = c.createLinearGradient(d.x - 32, d.y - 52, d.x + 32, d.y + 24);
  dg.addColorStop(0, '#96683c'); dg.addColorStop(0.55, '#7a4a22'); dg.addColorStop(1, '#4f2d10');
  c.fillStyle = dg;
  rr(c, d.x - 32, d.y - 50, 64, 74, 7); c.fill();
  c.strokeStyle = 'rgba(48,28,8,0.8)'; c.lineWidth = 2.2;
  rr(c, d.x - 24, d.y - 42, 48, 26, 5); c.stroke();
  rr(c, d.x - 24, d.y - 9, 48, 26, 5); c.stroke();
  c.strokeStyle = 'rgba(255,225,180,0.35)'; c.lineWidth = 1.5;
  rr(c, d.x - 24, d.y - 40.5, 48, 24, 5); c.stroke();
  // Ventanita con luz cálida.
  const wg = c.createRadialGradient(d.x, d.y - 36, 2, d.x, d.y - 33, 13);
  wg.addColorStop(0, '#fff6c9'); wg.addColorStop(1, '#f0b84e');
  c.fillStyle = wg; c.strokeStyle = '#4a2c10'; c.lineWidth = 2.4;
  c.beginPath(); c.arc(d.x, d.y - 33, 10.5, 0, 7); c.fill(); c.stroke();
  c.strokeStyle = '#7a4a22'; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(d.x - 10.5, d.y - 33); c.lineTo(d.x + 10.5, d.y - 33); c.stroke();
  c.beginPath(); c.moveTo(d.x, d.y - 43.5); c.lineTo(d.x, d.y - 22.5); c.stroke();
  const kg = c.createRadialGradient(d.x + 18, d.y - 16, 1, d.x + 20, d.y - 14, 6);
  kg.addColorStop(0, '#fff3b0'); kg.addColorStop(1, '#b97f00');
  c.fillStyle = kg; c.strokeStyle = '#7a5200'; c.lineWidth = 1.4;
  c.beginPath(); c.arc(d.x + 20, d.y - 14, 5.2, 0, 7); c.fill(); c.stroke();
  // Luz que se escapa bajo la puerta (guía de noche).
  const under = c.createLinearGradient(0, d.y + 24, 0, d.y + 40);
  under.addColorStop(0, 'rgba(255,226,140,0.75)'); under.addColorStop(1, 'rgba(255,226,140,0)');
  c.fillStyle = under; c.fillRect(d.x - 30, d.y + 24, 60, 16);
  // Letrero SALIDA con volumen.
  box3d(c, d.x - 34, d.y - 76, 68, 17, '#2f7d32', '#63c74d', '#1c4d20', 4);
  c.fillStyle = '#fff'; c.font = 'bold 12.5px system-ui, sans-serif'; c.textAlign = 'center';
  c.fillText('SALIDA', d.x, d.y - 63.5);
  c.textAlign = 'left';
}

function draw() {
  const c = ctx();
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  // Marco exterior de la casa con profundidad.
  const frameG = c.createLinearGradient(0, 0, W, H);
  frameG.addColorStop(0, '#3a2a55'); frameG.addColorStop(0.55, '#241a33'); frameG.addColorStop(1, '#150e24');
  c.fillStyle = frameG; c.fillRect(0, 0, W, H);
  if (trauma > 0) {
    const sh = trauma * trauma * 12;
    c.translate(Math.sin(elapsed * 47) * sh, Math.cos(elapsed * 39) * sh * 0.7);
  }
  for (const room of ROOMS) drawRoom(c, room);
  // Paredes interiores 3D: sombra proyectada, cara superior clara,
  // frente con degradado y bisel. Las puertas quedan libres.
  for (const w of WALLS) {
    c.fillStyle = 'rgba(24,14,38,0.3)';
    c.fillRect(w.x + 5, w.y + 6, w.w, w.h);
    const wg = c.createLinearGradient(w.x, w.y, w.x + w.w, w.y + w.h);
    wg.addColorStop(0, '#96683c'); wg.addColorStop(0.55, '#7a4a22'); wg.addColorStop(1, '#4f2d10');
    c.fillStyle = wg; c.fillRect(w.x, w.y, w.w, w.h);
    c.fillStyle = '#c89a5a';
    if (w.w >= w.h) c.fillRect(w.x, w.y, w.w, 4.5); else c.fillRect(w.x, w.y, 4.5, w.h);
    c.fillStyle = 'rgba(255,240,215,0.55)';
    if (w.w >= w.h) c.fillRect(w.x, w.y, w.w, 1.8); else c.fillRect(w.x, w.y, 1.8, w.h);
    c.fillStyle = 'rgba(0,0,0,0.32)';
    if (w.w >= w.h) c.fillRect(w.x, w.y + w.h - 3, w.w, 3); else c.fillRect(w.x + w.w - 3, w.y, 3, w.h);
    // Remates en los extremos (junto a cada puerta).
    c.fillStyle = '#a9743f'; c.strokeStyle = '#4a2c10'; c.lineWidth = 1.6;
    if (w.w >= w.h) {
      rr(c, w.x - 2, w.y - 2, 9, w.h + 4, 3); c.fill(); c.stroke();
      rr(c, w.x + w.w - 7, w.y - 2, 9, w.h + 4, 3); c.fill(); c.stroke();
    } else {
      rr(c, w.x - 2, w.y - 2, w.w + 4, 9, 3); c.fill(); c.stroke();
      rr(c, w.x - 2, w.y + w.h - 7, w.w + 4, 9, 3); c.fill(); c.stroke();
    }
  }
  // Marco perimetral con bisel.
  c.strokeStyle = '#33200c'; c.lineWidth = 13; c.strokeRect(17.5, 17.5, W - 35, H - 35);
  c.strokeStyle = '#7a4a22'; c.lineWidth = 8; c.strokeRect(19, 19, W - 38, H - 38);
  c.strokeStyle = 'rgba(255,225,180,0.45)'; c.lineWidth = 2.2;
  c.beginPath(); c.moveTo(24, H - 24); c.lineTo(24, 24); c.lineTo(W - 24, 24); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.4)';
  c.beginPath(); c.moveTo(24, H - 24); c.lineTo(W - 24, H - 24); c.lineTo(W - 24, 24); c.stroke();
  drawDecor(c);
  drawFurniture(c);
  // Estaciones sobre pedestal luminoso con sombra.
  const st = currentStep();
  const tp = targetPos();
  for (const [id, s2] of Object.entries(STATIONS)) {
    if (id === 'games' || id === 'door') continue;
    if (id === 'car' && phase !== 2) continue;
    if (id === 'note' && !(phase === 1 && step >= 7)) continue;
    const isTarget = st && st.target === id;
    softShadow(c, s2.x + 2, s2.y + 15, 19, 5.5, 0.3);
    const pg = c.createRadialGradient(s2.x, s2.y + 8, 2, s2.x, s2.y + 10, 21);
    pg.addColorStop(0, isTarget ? 'rgba(255,240,180,0.95)' : 'rgba(255,255,255,0.72)');
    pg.addColorStop(1, 'rgba(255,255,255,0.08)');
    c.fillStyle = pg;
    c.beginPath(); c.ellipse(s2.x, s2.y + 10, 20, 8.5, 0, 0, 7); c.fill();
    c.strokeStyle = isTarget ? 'rgba(240,165,0,0.9)' : 'rgba(255,255,255,0.5)';
    c.lineWidth = 1.8; c.stroke();
    const bob = REDUCED_MOTION ? 0 : Math.sin(elapsed * 3 + s2.x * 0.04) * 2.2;
    c.font = '25px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(s2.icon, s2.x, s2.y + 7 + bob);
    c.textAlign = 'left';
  }
  if (tp && screen === 'playing') {
    const pulse = 30 + (REDUCED_MOTION ? 0 : Math.sin(elapsed * 5) * 5);
    softShadow(c, tp.x + 3, tp.y + pulse * 0.72, pulse * 0.8, 6, 0.26);
    c.strokeStyle = 'rgba(240,165,0,0.55)'; c.lineWidth = 7;
    c.beginPath(); c.arc(tp.x, tp.y, pulse, 0, 7); c.stroke();
    c.strokeStyle = '#ffd93b'; c.lineWidth = 3.6;
    c.beginPath(); c.arc(tp.x, tp.y, pulse, 0, 7); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(tp.x, tp.y, pulse - 3, Math.PI * 1.05, Math.PI * 1.55); c.stroke();
    const ay = tp.y - pulse - 16 + (REDUCED_MOTION ? 0 : Math.sin(elapsed * 5) * 3.5);
    const ag = c.createLinearGradient(tp.x, ay - 15, tp.x, ay + 2);
    ag.addColorStop(0, '#ffeeb0'); ag.addColorStop(1, '#f0a500');
    c.fillStyle = 'rgba(24,14,38,0.3)';
    poly(c, [tp.x + 2, ay + 3, tp.x - 8, ay - 12, tp.x + 12, ay - 12], 'rgba(24,14,38,0.3)');
    poly(c, [tp.x, ay, tp.x - 10, ay - 15, tp.x + 10, ay - 15], ag);
    c.strokeStyle = '#b97f00'; c.lineWidth = 1.6; c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(tp.x, ay); c.lineTo(tp.x - 10, ay - 15); c.lineTo(tp.x + 10, ay - 15);
    c.closePath(); c.stroke();
  }
  // Coleccionables con sombra y brillo.
  for (const col of COLLECTIBLES) {
    if (collected.has(col.id)) continue;
    const bob = REDUCED_MOTION ? 0 : Math.sin(elapsed * 3 + col.id) * 3;
    softShadow(c, col.x + 2, col.y + 13, 13, 4.2, 0.3);
    c.font = '23px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('💩', col.x, col.y + 8 + bob);
    c.textAlign = 'left';
    if (!REDUCED_MOTION) {
      const tw = 0.5 + 0.5 * Math.sin(elapsed * 4 + col.id * 1.7);
      c.strokeStyle = 'rgba(255,255,255,' + (0.3 + tw * 0.45).toFixed(3) + ')';
      c.lineWidth = 1.6; c.lineCap = 'round';
      const tx = col.x + 12, ty = col.y - 8 + bob, tr = 2.6 + tw * 2.6;
      c.beginPath();
      c.moveTo(tx - tr, ty); c.lineTo(tx + tr, ty);
      c.moveTo(tx, ty - tr); c.lineTo(tx, ty + tr);
      c.stroke();
    }
  }
  const need = st ? st.need : null;
  if (phase < 2) {
    drawPouChar(c, pou.x, pou.y, pou.r, { face: pou.face, happy: pou.happy > 0, sleep: pou.sleep, need });
    if (phase === 1) {
      drawPouChar(c, poulina.x, poulina.y, poulina.r, {
        face: poulina.face, happy: poulina.happy > 0, bow: true,
        color: '#ffe27a', dark: '#c99327', light: '#fff6c9', mid: '#ffd93b',
        need: st && st.target === 'poulina' ? need : null,
      });
    }
  }
  drawPlayer(c);
  if (phase === 2) {
    // Noche: Pou gigante imponente, oscuridad azul, cono de linterna
    // en la dirección del cuidador y ojos que brillan.
    drawPouChar(c, giant.x, giant.y, giant.r, {
      face: giant.face, giant: true, color: '#c98a5a', dark: '#6d3f1e', light: '#e8b183', mid: '#a96f3d',
    });
    const dark = c.createLinearGradient(0, 0, 0, H);
    dark.addColorStop(0, 'rgba(6,6,34,0.66)');
    dark.addColorStop(1, 'rgba(3,3,22,0.74)');
    c.fillStyle = dark;
    c.fillRect(0, 0, W, H);
    // Halo cálido alrededor del cuidador.
    const grad = c.createRadialGradient(player.x, player.y, 24, player.x, player.y, 250);
    grad.addColorStop(0, 'rgba(255,242,190,0.42)');
    grad.addColorStop(0.55, 'rgba(255,230,160,0.18)');
    grad.addColorStop(1, 'rgba(255,230,160,0)');
    c.fillStyle = grad;
    c.beginPath(); c.arc(player.x, player.y, 250, 0, 7); c.fill();
    // Cono de linterna hacia donde mira, con motas de polvo.
    const dir = player.face;
    const fx = player.x + dir * 30, fy = player.y - 2;
    const cone = c.createLinearGradient(fx, fy, fx + dir * 330, fy);
    cone.addColorStop(0, 'rgba(255,246,200,0.5)');
    cone.addColorStop(0.6, 'rgba(255,238,175,0.22)');
    cone.addColorStop(1, 'rgba(255,238,175,0)');
    c.save();
    c.globalCompositeOperation = 'lighter';
    poly(c, [fx, fy - 7, fx + dir * 330, fy - 118, fx + dir * 330, fy + 118, fx, fy + 7], cone);
    c.fillStyle = 'rgba(255,250,220,0.55)';
    for (let i = 0; i < 14; i++) {
      const t = ((i * 67 + (REDUCED_MOTION ? 0 : elapsed * 26)) % 300) / 300;
      const mx = fx + dir * (24 + t * 290);
      const spread = 8 + t * 96;
      const my = fy + Math.sin(i * 12.9) * spread * 0.82;
      c.globalAlpha = 0.5 * (1 - t);
      c.beginPath(); c.arc(mx, my, 1.5 + (i % 3) * 0.6, 0, 7); c.fill();
    }
    c.restore();
    c.globalAlpha = 1;
    // Ojos de Pou gigante brillan en la oscuridad, con halo.
    for (const ex of [giant.x - 18, giant.x + 18]) {
      const eg = c.createRadialGradient(ex, giant.y - 24, 1, ex, giant.y - 24, 20);
      eg.addColorStop(0, 'rgba(255,240,170,0.95)');
      eg.addColorStop(0.35, 'rgba(255,190,70,0.55)');
      eg.addColorStop(1, 'rgba(255,150,50,0)');
      c.fillStyle = eg;
      c.beginPath(); c.arc(ex, giant.y - 24, 20, 0, 7); c.fill();
      c.fillStyle = '#fff3b0';
      c.beginPath(); c.arc(ex, giant.y - 24, 4.6, 0, 7); c.fill();
      c.fillStyle = '#c81e1e';
      c.beginPath(); c.arc(ex, giant.y - 24, 2.2, 0, 7); c.fill();
    }
    drawPlayer(c);
  }
  for (const q of particles) {
    c.globalAlpha = clamp(q.life / q.max, 0, 1);
    c.fillStyle = q.color;
    c.beginPath(); c.arc(q.x, q.y, q.size, 0, 7); c.fill();
    c.globalAlpha *= 0.7;
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(q.x - q.size * 0.3, q.y - q.size * 0.3, q.size * 0.38, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  // Viñeta roja suave cuando el gigante está cerca (sin destellos).
  if (phase === 2 && screen === 'playing') {
    const gd = dist(giant, player);
    if (gd < 300) {
      const a = (1 - gd / 300) * (REDUCED_MOTION ? 0.16 : 0.13 + Math.sin(elapsed * 6) * 0.05);
      const vg = c.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.78);
      vg.addColorStop(0, 'rgba(160,20,20,0)');
      vg.addColorStop(1, 'rgba(160,20,20,' + a.toFixed(3) + ')');
      c.fillStyle = vg; c.fillRect(0, 0, W, H);
    }
  }
  drawHud(c);
}

function drawHud(c) {
  if (screen === 'menu') return;
  const ph = PHASES[phase];
  const st = currentStep();
  // Panel de cristal con sombra, degradado y bisel.
  const panel = (x, y, w, h) => {
    c.fillStyle = 'rgba(5,4,20,0.4)';
    rr(c, x + 3, y + 5, w, h, 14); c.fill();
    const g = c.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(52,42,92,0.92)');
    g.addColorStop(0.5, 'rgba(24,18,52,0.92)');
    g.addColorStop(1, 'rgba(12,9,34,0.95)');
    c.fillStyle = g;
    rr(c, x, y, w, h, 14); c.fill();
    c.strokeStyle = 'rgba(196,170,255,0.55)'; c.lineWidth = 1.6; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.16)';
    rr(c, x + 4, y + 3.5, w - 8, Math.min(15, h * 0.3), 8); c.fill();
  };
  panel(14, 12, 430, 56);
  c.fillStyle = '#ffd93b'; c.font = 'bold 16.5px system-ui, sans-serif';
  c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowOffsetY = 1.6;
  c.fillText(ph.title, 27, 36);
  c.fillStyle = '#fff'; c.font = '14px system-ui, sans-serif';
  c.fillText(st ? st.hint : '', 27, 58, 408);
  c.shadowColor = 'transparent'; c.shadowOffsetY = 0;
  // Lista de tareas arriba a la derecha, tachando las hechas.
  const listW = 268, rowH = 24, listH = 36 + ph.steps.length * rowH;
  panel(W - listW - 14, 12, listW, listH);
  c.fillStyle = '#ffd93b'; c.font = 'bold 15px system-ui, sans-serif';
  c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowOffsetY = 1.5;
  c.fillText('📋 Tareas', W - listW, 37);
  c.shadowColor = 'transparent'; c.shadowOffsetY = 0;
  ph.steps.forEach((s2, i) => {
    const y = 62 + i * rowH;
    const done = i < step;
    if (i === step) {
      c.fillStyle = 'rgba(255,217,59,0.16)';
      rr(c, W - listW - 6, y - 16, listW - 4, 21, 7); c.fill();
      c.fillStyle = '#ffd93b';
      c.beginPath();
      c.moveTo(W - listW - 1, y - 11); c.lineTo(W - listW + 6, y - 5.5); c.lineTo(W - listW - 1, y);
      c.closePath(); c.fill();
    }
    c.fillStyle = done ? '#8fd07e' : (i === step ? '#fff' : 'rgba(255,255,255,0.55)');
    c.font = (i === step ? 'bold ' : '') + '14px system-ui, sans-serif';
    c.fillText((done ? '✓ ' : '• ') + s2.label, W - listW + 8, y, listW - 34);
    if (done) {
      c.strokeStyle = 'rgba(143,208,126,0.9)'; c.lineWidth = 2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(W - listW + 8, y - 5); c.lineTo(W - 34, y - 5); c.stroke();
    }
  });
  // Coleccionables.
  panel(14, H - 48, 154, 36);
  c.fillStyle = '#fff'; c.font = 'bold 15.5px system-ui, sans-serif';
  c.shadowColor = 'rgba(0,0,0,0.65)'; c.shadowOffsetY = 1.5;
  c.fillText('💩 ' + collected.size + ' / 9', 30, H - 24);
  c.shadowColor = 'transparent'; c.shadowOffsetY = 0;
  // Barra de progreso de la fase.
  const total = ph.steps.length;
  const bw = 190, bx = W / 2 - bw / 2, by = H - 46;
  c.fillStyle = 'rgba(5,4,20,0.45)';
  rr(c, bx - 8, by - 17, bw + 16, 30, 11); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.18)';
  rr(c, bx, by, bw, 8, 4); c.fill();
  const pg = c.createLinearGradient(bx, 0, bx + bw, 0);
  pg.addColorStop(0, '#ffe27a'); pg.addColorStop(1, '#f5821f');
  c.fillStyle = pg;
  if (step > 0) { rr(c, bx, by, Math.max(8, bw * (step / total)), 8, 4); c.fill(); }
  c.fillStyle = 'rgba(255,255,255,0.92)'; c.font = 'bold 10.5px system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText('TAREA ' + Math.min(step + 1, total) + ' DE ' + total, W / 2, by - 5);
  c.textAlign = 'left';
}
/* ---------- Pantallas y bucle ---------- */
function showPanels() {
  const scr = $('venganza-screen');
  if (scr && scr.dataset) scr.dataset.screen = screen;
  const menu = $('veng-menu'), pause = $('veng-pause'), caughtEl = $('veng-caught');
  const win = $('veng-win'), note = $('veng-note');
  if (menu) menu.classList.toggle('hidden', screen !== 'menu');
  if (pause) pause.classList.toggle('hidden', screen !== 'paused');
  if (caughtEl) caughtEl.classList.toggle('hidden', screen !== 'caught');
  if (win) win.classList.toggle('hidden', screen !== 'win');
  if (note) note.classList.toggle('hidden', screen !== 'note');
  const cont = $('veng-continue-btn');
  if (cont) cont.disabled = !loadSave();
  const winText = $('veng-win-text');
  if (winText) winText.textContent = 'Escapaste de Pou gigante con el autito. Coleccionables: ' + collected.size + ' de 9.';
  const snd = $('veng-sound-btn');
  if (snd) snd.textContent = soundOn ? '♪ SONIDO: SÍ' : '♪ SONIDO: NO';
  draw();
}
// Paso fijo con acumulador, igual que en Regreso a casa: la
// simulación no depende de los Hz de la pantalla.
function advance(frameDt) {
  stepAcc += Math.min(Math.max(frameDt, 0), MAX_STEPS * FIXED_DT);
  let steps = 0;
  while (stepAcc >= FIXED_DT && steps < MAX_STEPS && active) {
    update(FIXED_DT);
    stepAcc -= FIXED_DT;
    steps++;
  }
  if (!active) stepAcc = 0;
  return steps;
}
function runLoop() {
  if (raf) cancelAnimationFrame(raf);
  stepAcc = 0;
  last = performance.now();
  const tick = t => {
    if (!active) return;
    const frameDt = (t - last) / 1000;
    last = t;
    advance(frameDt);
    draw();
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
}
function exitToSelector() {
  active = false;
  if (raf) cancelAnimationFrame(raf);
  raf = null;
  if (ambientTimer) { clearInterval(ambientTimer); ambientTimer = null; }
  const scr = $('venganza-screen');
  if (scr) scr.classList.add('hidden');
  if (onExit) onExit();
}
function start(exitCb) {
  onExit = exitCb || null;
  active = true;
  screen = 'menu';
  const scr = $('venganza-screen');
  if (scr) scr.classList.remove('hidden');
  resetPositions();
  showPanels();
  ambient();
  runLoop();
}
function pauseGame() {
  if (screen !== 'playing') return;
  screen = 'paused';
  showPanels();
}
function resumeGame() {
  if (screen !== 'paused') return;
  screen = 'playing';
  showPanels();
  runLoop();
}
function restartPhase() {
  const keepCollected = collected;
  startPhase(phase, 0);
  collected = keepCollected;
  save();
  screen = 'playing';
  showPanels();
  toast('Fase reiniciada: ' + PHASES[phase].title);
  runLoop();
}

/* ---------- Entrada: joystick, botón y teclado ---------- */
function setupInput() {
  const joyEl = $('veng-joy'), knob = $('veng-joy-knob');
  if (joyEl) {
    const setKnob = (dx, dy) => {
      if (knob) knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
    };
    joyEl.addEventListener('pointerdown', e => {
      if (window.__VENG3D_ACTIVE) return;
      e.preventDefault();
      joy.id = e.pointerId;
      try { joyEl.setPointerCapture(e.pointerId); } catch (err) {}
      moveJoy(e);
    });
    const moveJoy = e => {
      if (joy.id !== e.pointerId) return;
      const r = joyEl.getBoundingClientRect();
      let dx = e.clientX - (r.left + r.width / 2);
      let dy = e.clientY - (r.top + r.height / 2);
      const max = r.width / 2;
      const len = Math.hypot(dx, dy);
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      joy.x = dx / max; joy.y = dy / max;
      setKnob(dx * 0.55, dy * 0.55);
    };
    joyEl.addEventListener('pointermove', moveJoy);
    const endJoy = e => {
      if (joy.id !== e.pointerId) return;
      joy.id = null; joy.x = 0; joy.y = 0; setKnob(0, 0);
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => joyEl.addEventListener(ev, endJoy));
  }
  const btn = $('veng-interact');
  if (btn) btn.addEventListener('pointerdown', e => { if (window.__VENG3D_ACTIVE) return; e.preventDefault(); audio(); interact(); });
  const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', () => { if (!window.__VENG3D_ACTIVE) fn(); }); };
  bind('veng-new-btn', () => { audio(); newGame(); ambient(); });
  bind('veng-continue-btn', () => { audio(); continueGame(); ambient(); });
  bind('veng-menu-exit-btn', exitToSelector);
  bind('veng-pause-btn', pauseGame);
  bind('veng-resume-btn', resumeGame);
  bind('veng-restart-btn', restartPhase);
  bind('veng-pause-exit-btn', exitToSelector);
  bind('veng-caught-retry-btn', retryPhase3);
  bind('veng-caught-exit-btn', exitToSelector);
  bind('veng-win-again-btn', () => { newGame(); ambient(); });
  bind('veng-win-exit-btn', exitToSelector);
  bind('veng-note-close-btn', closeNote);
  bind('veng-sound-btn', () => {
    soundOn = !soundOn;
    showPanels(); ambient();
    if (soundOn) sfx('pop');
  });
  window.addEventListener('keydown', e => {
    if (!active || window.__VENG3D_ACTIVE) return;
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
    if (k === 'arrowleft' || k === 'a') keys.left = true;
    if (k === 'arrowright' || k === 'd') keys.right = true;
    if (k === 'arrowup' || k === 'w') keys.up = true;
    if (k === 'arrowdown' || k === 's') keys.down = true;
    if (e.repeat) return;
    if (k === 'e' || k === ' ') interact();
    if (k === 'escape' || k === 'p') {
      if (screen === 'playing') pauseGame();
      else if (screen === 'paused') resumeGame();
    }
  });
  window.addEventListener('keyup', e => {
    if (window.__VENG3D_ACTIVE) return;
    const k = e.key.toLowerCase();
    if (k === 'arrowleft' || k === 'a') keys.left = false;
    if (k === 'arrowright' || k === 'd') keys.right = false;
    if (k === 'arrowup' || k === 'w') keys.up = false;
    if (k === 'arrowdown' || k === 's') keys.down = false;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active && screen === 'playing') pauseGame();
  });
}
setupInput();

window.Venganza = { start, stop: exitToSelector, get active() { return active; } };
window.Venganza2D = window.Venganza; // respaldo si WebGL no está disponible (v1.5.0)
/* Hooks para pruebas (no afectan al juego). */
window.VENGANZA_TEST = {
  start, newGame, continueGame, interact, closeNote, retryPhase3, restartPhase,
  get state() {
    return { active, screen, phase, step, carry, collected: [...collected], completed,
      player: { ...player }, pou: { ...pou }, giant: { ...giant },
      stepLabel: currentStep() ? currentStep().label : null };
  },
  teleport(x, y) { player.x = x; player.y = y; },
  teleportGiant(x, y) { giant.x = x; giant.y = y; },
  targetPos, update, draw, advance, loadSave,
  get trauma() { return trauma; },
  get interactBufferT() { return interactBufferT; },
  setKeys(k) { keys = { ...k }; },
};
})();
