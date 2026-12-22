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
  { id: 'cocina', name: 'Cocina', x: 24, y: 24, w: 292, h: 300, floor: '#e8734a', floor2: '#d95f36' },
  { id: 'bano', name: 'Baño', x: 332, y: 24, w: 268, h: 300, floor: '#4fb3a9', floor2: '#3f9a91' },
  { id: 'recamara', name: 'Recámara', x: 616, y: 24, w: 320, h: 300, floor: '#7a6fc0', floor2: '#695cae' },
  { id: 'juegos', name: 'Sala de juegos', x: 24, y: 340, w: 430, h: 356, floor: '#58b368', floor2: '#489a57' },
  { id: 'sala', name: 'Sala', x: 470, y: 340, w: 466, h: 356, floor: '#c98a4b', floor2: '#b57a3e' },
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
  if (v > SAVE_VERSION) return null; // de una versión futura: no adivinar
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
function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}
function drawPouChar(c, x, y, r, opts) {
  const o = opts || {};
  c.fillStyle = 'rgba(0,0,0,0.22)';
  c.beginPath(); c.ellipse(x, y + r * 0.96, r * 0.78, r * 0.2, 0, 0, 7); c.fill();
  c.save();
  c.translate(x, y);
  c.scale(o.face || 1, 1);
  const bob = o.sleep ? Math.sin(elapsed * 2) * 2 : Math.abs(Math.sin(elapsed * 6 + x * 0.02)) * (o.giant ? 2 : 3);
  c.translate(0, -bob);
  const g = c.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.15, 0, 0, r * 1.15);
  g.addColorStop(0, o.color || '#f2c79b');
  g.addColorStop(1, o.dark || '#d99b66');
  c.fillStyle = g; c.strokeStyle = o.dark || '#b97f4e'; c.lineWidth = Math.max(2, r * 0.07);
  c.beginPath();
  c.moveTo(0, -r);
  c.bezierCurveTo(r * 0.55, -r, r * 0.95, -r * 0.4, r * 0.92, r * 0.25);
  c.bezierCurveTo(r * 0.88, r * 0.8, r * 0.45, r, 0, r);
  c.bezierCurveTo(-r * 0.45, r, -r * 0.88, r * 0.8, -r * 0.92, r * 0.25);
  c.bezierCurveTo(-r * 0.95, -r * 0.4, -r * 0.55, -r, 0, -r);
  c.closePath(); c.fill(); c.stroke();
  if (o.bow) {
    c.fillStyle = '#ff6b9d';
    c.beginPath(); c.ellipse(-r * 0.35, -r * 0.92, r * 0.28, r * 0.16, -0.5, 0, 7); c.fill();
    c.beginPath(); c.ellipse(r * 0.1, -r * 0.98, r * 0.28, r * 0.16, 0.5, 0, 7); c.fill();
  }
  const eyeY = -r * 0.42, eyeR = r * 0.3;
  for (const ex of [-r * 0.34, r * 0.34]) {
    if (o.sleep) {
      c.strokeStyle = '#3a2412'; c.lineWidth = Math.max(2, r * 0.08); c.lineCap = 'round';
      c.beginPath(); c.moveTo(ex - eyeR * 0.7, eyeY); c.lineTo(ex + eyeR * 0.7, eyeY); c.stroke();
    } else {
      c.fillStyle = '#fff'; c.strokeStyle = '#191919'; c.lineWidth = Math.max(1.5, r * 0.06);
      c.beginPath(); c.arc(ex, eyeY, eyeR, 0, 7); c.fill(); c.stroke();
      c.fillStyle = o.giant ? '#c81e1e' : '#111';
      c.beginPath(); c.arc(ex + r * 0.08, eyeY + r * 0.03, eyeR * 0.52, 0, 7); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(ex, eyeY - eyeR * 0.25, eyeR * 0.18, 0, 7); c.fill();
    }
  }
  if (o.giant) {
    c.strokeStyle = '#3a2412'; c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-r * 0.62, -r * 0.78); c.lineTo(-r * 0.12, -r * 0.62); c.stroke();
    c.beginPath(); c.moveTo(r * 0.62, -r * 0.78); c.lineTo(r * 0.12, -r * 0.62); c.stroke();
  }
  c.fillStyle = '#7e2f1c';
  c.beginPath();
  c.ellipse(0, r * 0.28, r * (o.giant ? 0.34 : 0.26), r * (o.happy ? 0.3 : 0.2), 0, 0, 7);
  c.fill();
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
    c.fillStyle = 'rgba(255,255,255,0.94)';
    c.beginPath(); c.arc(x, y - r - 24, 17, 0, 7); c.fill();
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 2; c.stroke();
    c.font = '19px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(o.need, x, y - r - 23);
    c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  }
}
function drawPlayer(c) {
  const { x, y } = player;
  c.save();
  c.translate(x, y);
  c.scale(player.face, 1);
  c.fillStyle = 'rgba(0,0,0,0.22)';
  c.beginPath(); c.ellipse(0, 20, 17, 6, 0, 0, 7); c.fill();
  // Piernas y cuerpo con playera azul.
  const step = Math.sin(elapsed * 10) * 4;
  c.fillStyle = '#34558b';
  c.fillRect(-11, 8, 8, 13 + step * 0.4); c.fillRect(3, 8, 8, 13 - step * 0.4);
  c.fillStyle = '#2aa9f2'; c.strokeStyle = '#1a6fb0'; c.lineWidth = 2;
  rr(c, -14, -12, 28, 24, 8); c.fill(); c.stroke();
  // Brazos; uno sostiene lo que lleva o la linterna de noche.
  c.strokeStyle = '#e8b183'; c.lineWidth = 7; c.lineCap = 'round';
  c.beginPath(); c.moveTo(-13, -6); c.lineTo(-20, 8); c.stroke();
  c.beginPath(); c.moveTo(13, -6); c.lineTo(21, 4); c.stroke();
  // Cabeza.
  c.fillStyle = '#f2c79b'; c.strokeStyle = '#c98d55'; c.lineWidth = 2;
  c.beginPath(); c.arc(0, -24, 14, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#4a2c14';
  c.beginPath(); c.arc(0, -29, 14, Math.PI, 0); c.fill();
  c.fillStyle = '#111';
  c.beginPath(); c.arc(5, -23, 2.2, 0, 7); c.fill();
  c.strokeStyle = '#7e2f1c'; c.lineWidth = 2;
  c.beginPath(); c.arc(4, -17, 4, 0.2, 2.4); c.stroke();
  if (phase === 2) {
    c.fillStyle = '#ffd93b'; c.strokeStyle = '#8a6d1f';
    rr(c, 18, -2, 14, 8, 3); c.fill(); c.stroke();
  }
  c.restore();
  if (carry) {
    c.font = '30px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(carry, x, y - 48 + Math.sin(elapsed * 4) * 2);
    c.textAlign = 'left';
  }
}
function drawRoom(c, room) {
  c.fillStyle = room.floor; c.fillRect(room.x, room.y, room.w, room.h);
  c.fillStyle = room.floor2;
  const tile = 46;
  for (let y = room.y; y < room.y + room.h; y += tile) {
    for (let x = room.x; x < room.x + room.w; x += tile) {
      if (((x + y) / tile) % 2 === 0) c.fillRect(x, y, Math.min(tile, room.x + room.w - x), Math.min(tile, room.y + room.h - y));
    }
  }
  c.fillStyle = 'rgba(255,255,255,0.75)';
  c.font = 'bold 13px system-ui, sans-serif';
  c.fillText(room.name.toUpperCase(), room.x + 10, room.y + room.h - 10);
}
function drawFurniture(c) {
  for (const f of FURNITURE) {
    c.save();
    if (f.kind === 'fridge') {
      c.fillStyle = '#eef4f7'; c.strokeStyle = '#9aa5ad'; c.lineWidth = 3;
      rr(c, f.x, f.y, f.w, f.h, 8); c.fill(); c.stroke();
      c.strokeStyle = '#c3ced4'; c.beginPath(); c.moveTo(f.x, f.y + 30); c.lineTo(f.x + f.w, f.y + 30); c.stroke();
      c.font = '26px system-ui, sans-serif'; c.fillText('🍔', f.x + 22, f.y + 66);
    } else if (f.kind === 'counter') {
      c.fillStyle = '#fff3e0'; c.strokeStyle = '#b57a3e'; c.lineWidth = 3;
      rr(c, f.x, f.y, f.w, f.h, 6); c.fill(); c.stroke();
      c.font = '24px system-ui, sans-serif'; c.fillText('🍎 🧀 🍌', f.x + 18, f.y + 32);
    } else if (f.kind === 'tub') {
      c.fillStyle = '#ffffff'; c.strokeStyle = '#7fb8c9'; c.lineWidth = 4;
      rr(c, f.x, f.y, f.w, f.h, 26); c.fill(); c.stroke();
      c.fillStyle = '#bfeaff'; rr(c, f.x + 12, f.y + 12, f.w - 24, f.h - 24, 18); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.9)';
      for (let i = 0; i < 7; i++) {
        c.beginPath(); c.arc(f.x + 26 + i * 17, f.y + 24 + (i % 2) * 16, 8, 0, 7); c.fill();
      }
    } else if (f.kind === 'shower') {
      c.fillStyle = 'rgba(191,234,255,0.5)'; c.strokeStyle = '#7fb8c9'; c.lineWidth = 3;
      rr(c, f.x, f.y, f.w, f.h, 8); c.fill(); c.stroke();
      c.font = '24px system-ui, sans-serif'; c.fillText('🚿', f.x + 9, f.y + 36);
    } else if (f.kind === 'cabinet') {
      c.fillStyle = '#fff'; c.strokeStyle = '#c0392b'; c.lineWidth = 3;
      rr(c, f.x, f.y, f.w, f.h, 8); c.fill(); c.stroke();
      c.fillStyle = '#e33d1e';
      c.fillRect(f.x + f.w / 2 - 5, f.y + 10, 10, 32);
      c.fillRect(f.x + f.w / 2 - 16, f.y + 21, 32, 10);
    } else if (f.kind === 'bed') {
      c.fillStyle = '#8a5a2b'; rr(c, f.x, f.y, f.w, f.h, 10); c.fill();
      c.fillStyle = '#7ed0f7'; rr(c, f.x + 8, f.y + 26, f.w - 16, f.h - 34, 8); c.fill();
      c.fillStyle = '#fff'; rr(c, f.x + 14, f.y + 8, 56, 30, 8); c.fill();
      c.font = '22px system-ui, sans-serif'; c.fillText('💤', f.x + f.w - 42, f.y + 34);
    } else if (f.kind === 'sofa') {
      c.fillStyle = '#8e44ad'; c.strokeStyle = '#6c3483'; c.lineWidth = 3;
      rr(c, f.x, f.y, f.w, f.h, 14); c.fill(); c.stroke();
      c.strokeStyle = '#6c3483';
      c.beginPath(); c.moveTo(f.x + f.w / 3, f.y + 6); c.lineTo(f.x + f.w / 3, f.y + f.h - 6); c.stroke();
      c.beginPath(); c.moveTo(f.x + 2 * f.w / 3, f.y + 6); c.lineTo(f.x + 2 * f.w / 3, f.y + f.h - 6); c.stroke();
    } else if (f.kind === 'tv') {
      c.fillStyle = '#222'; c.strokeStyle = '#555'; c.lineWidth = 3;
      rr(c, f.x, f.y, f.w, f.h, 5); c.fill(); c.stroke();
      c.fillStyle = phase === 2 ? '#3a3a55' : '#7ed0f7';
      c.fillRect(f.x + 6, f.y + 5, f.w - 12, f.h - 10);
    }
    c.restore();
  }
  // Bloques y pelota de la sala de juegos.
  const blocks = [['#e33d1e', 70, 430], ['#ffd93b', 112, 430], ['#2aa9f2', 91, 392], ['#ff6b9d', 360, 620]];
  for (const [col, x, y] of blocks) {
    ctx().fillStyle = col; ctx().strokeStyle = 'rgba(0,0,0,0.25)'; ctx().lineWidth = 2;
    rr(ctx(), x, y, 38, 38, 6); ctx().fill(); ctx().stroke();
  }
  // Puerta de salida.
  const d = STATIONS.door;
  ctx().fillStyle = '#6b4423'; ctx().strokeStyle = '#3d2410'; ctx().lineWidth = 3;
  rr(ctx(), d.x - 34, d.y - 52, 68, 76, 8); ctx().fill(); ctx().stroke();
  ctx().fillStyle = '#ffd77c';
  ctx().beginPath(); ctx().arc(d.x + 20, d.y - 14, 5, 0, 7); ctx().fill();
  ctx().fillStyle = '#fff'; ctx().font = 'bold 13px system-ui, sans-serif'; ctx().textAlign = 'center';
  ctx().fillText('SALIDA', d.x, d.y - 60);
  ctx().textAlign = 'left';
}
function draw() {
  const c = ctx();
  if (!c) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#241a33'; c.fillRect(0, 0, W, H);
  if (trauma > 0) {
    const sh = trauma * trauma * 12;
    c.translate(Math.sin(elapsed * 47) * sh, Math.cos(elapsed * 39) * sh * 0.7);
  }
  for (const room of ROOMS) drawRoom(c, room);
  // Paredes.
  c.fillStyle = '#5e3a17';
  for (const w of WALLS) c.fillRect(w.x, w.y, w.w, w.h);
  c.strokeStyle = '#3d2410'; c.lineWidth = 10; c.strokeRect(19, 19, W - 38, H - 38);
  drawFurniture(c);
  // Estaciones con icono y objetivo actual resaltado.
  const st = currentStep();
  const tp = targetPos();
  for (const [id, s] of Object.entries(STATIONS)) {
    if (id === 'games' || id === 'door') continue;
    if (id === 'car' && phase !== 2) continue;
    if (id === 'note' && !(phase === 1 && step >= 7)) continue;
    c.font = '24px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText(s.icon, s.x, s.y + 8);
    c.textAlign = 'left';
  }
  if (tp && screen === 'playing') {
    const pulse = 30 + Math.sin(elapsed * 5) * 5;
    c.strokeStyle = '#ffd93b'; c.lineWidth = 4;
    c.beginPath(); c.arc(tp.x, tp.y, pulse, 0, 7); c.stroke();
    c.fillStyle = '#ffd93b';
    c.beginPath();
    c.moveTo(tp.x, tp.y - pulse - 16);
    c.lineTo(tp.x - 9, tp.y - pulse - 30);
    c.lineTo(tp.x + 9, tp.y - pulse - 30);
    c.closePath(); c.fill();
  }
  // Coleccionables.
  for (const col of COLLECTIBLES) {
    if (collected.has(col.id)) continue;
    c.font = '22px system-ui, sans-serif'; c.textAlign = 'center';
    c.fillText('💩', col.x, col.y + 8 + Math.sin(elapsed * 3 + col.id) * 3);
    c.textAlign = 'left';
  }
  const need = st ? st.need : null;
  if (phase < 2) {
    drawPouChar(c, pou.x, pou.y, pou.r, { face: pou.face, happy: pou.happy > 0, sleep: pou.sleep, need });
    if (phase === 1) {
      drawPouChar(c, poulina.x, poulina.y, poulina.r, {
        face: poulina.face, happy: poulina.happy > 0, bow: true,
        color: '#ffe27a', dark: '#c99327', need: st && st.target === 'poulina' ? need : null,
      });
    }
  }
  drawPlayer(c);
  if (phase === 2) {
    // Noche: oscuridad, linterna y Pou gigante.
    drawPouChar(c, giant.x, giant.y, giant.r, { face: giant.face, giant: true, color: '#c98a5a', dark: '#7a4a26' });
    c.fillStyle = 'rgba(4,4,24,0.62)';
    c.fillRect(0, 0, W, H);
    const grad = c.createRadialGradient(player.x, player.y, 30, player.x, player.y, 240);
    grad.addColorStop(0, 'rgba(255,240,180,0.34)');
    grad.addColorStop(1, 'rgba(255,240,180,0)');
    c.fillStyle = grad;
    c.beginPath(); c.arc(player.x, player.y, 240, 0, 7); c.fill();
    // Ojos de Pou gigante brillan en la oscuridad.
    c.fillStyle = '#ffdf6b';
    c.beginPath(); c.arc(giant.x - 18, giant.y - 24, 5, 0, 7); c.fill();
    c.beginPath(); c.arc(giant.x + 18, giant.y - 24, 5, 0, 7); c.fill();
    drawPlayer(c);
  }
  for (const q of particles) {
    c.globalAlpha = clamp(q.life / q.max, 0, 1);
    c.fillStyle = q.color;
    c.beginPath(); c.arc(q.x, q.y, q.size, 0, 7); c.fill();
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
  // Pista arriba a la izquierda.
  c.fillStyle = 'rgba(10,10,30,0.78)';
  rr(c, 14, 12, 430, 54, 12); c.fill();
  c.fillStyle = '#ffd93b'; c.font = 'bold 16px system-ui, sans-serif';
  c.fillText(ph.title, 26, 34);
  c.fillStyle = '#fff'; c.font = '14px system-ui, sans-serif';
  c.fillText(st ? st.hint : '', 26, 56, 410);
  // Lista de tareas arriba a la derecha, tachando las hechas.
  const listW = 268, rowH = 24, listH = 34 + ph.steps.length * rowH;
  c.fillStyle = 'rgba(10,10,30,0.78)';
  rr(c, W - listW - 14, 12, listW, listH, 12); c.fill();
  c.fillStyle = '#ffd93b'; c.font = 'bold 15px system-ui, sans-serif';
  c.fillText('📋 Tareas', W - listW, 36);
  ph.steps.forEach((s, i) => {
    const y = 60 + i * rowH;
    const done = i < step;
    c.fillStyle = done ? '#8fd07e' : (i === step ? '#fff' : 'rgba(255,255,255,0.55)');
    c.font = (i === step ? 'bold ' : '') + '14px system-ui, sans-serif';
    c.fillText((done ? '✓ ' : '• ') + s.label, W - listW, y, listW - 24);
    if (done) {
      c.strokeStyle = '#8fd07e'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(W - listW, y - 5); c.lineTo(W - 30, y - 5); c.stroke();
    }
  });
  // Coleccionables.
  c.fillStyle = 'rgba(10,10,30,0.78)';
  rr(c, 14, H - 46, 150, 34, 10); c.fill();
  c.fillStyle = '#fff'; c.font = 'bold 15px system-ui, sans-serif';
  c.fillText('💩 ' + collected.size + ' / 9', 28, H - 24);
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
  if (btn) btn.addEventListener('pointerdown', e => { e.preventDefault(); audio(); interact(); });
  const bind = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', fn); };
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
    if (!active) return;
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
