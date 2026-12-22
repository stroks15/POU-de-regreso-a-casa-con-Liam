/* Pruebas automáticas sin dependencias: cargan www/venganza.js y
   www/game.js en una VM con stubs de DOM/canvas/localStorage y
   comprueban las reglas nuevas de la v1.2.0.
   Ejecutar: node tests/run-tests.js */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');

/* ---------- Stubs de DOM ---------- */
function makeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(t, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => grad;
      if (prop === 'measureText') return () => ({ width: 10 });
      if (typeof prop === 'string' && !(prop in t)) return () => {};
      return t[prop];
    },
    set(t, prop, v) { t[prop] = v; return true; },
  });
}
class El {
  constructor(tag) {
    this.tagName = (tag || 'div').toUpperCase();
    this.children = [];
    this.style = {};
    this._classes = new Set();
    this.textContent = '';
    this.innerHTML = '';
    this.disabled = false;
    this.width = 960; this.height = 720;
    this.clientWidth = 960; this.clientHeight = 720;
    this._listeners = {};
    this.dataset = {};
    const self = this;
    this.classList = {
      add(...c) { c.forEach(x => self._classes.add(x)); },
      remove(...c) { c.forEach(x => self._classes.delete(x)); },
      toggle(c, force) {
        const on = force === undefined ? !self._classes.has(c) : !!force;
        if (on) self._classes.add(c); else self._classes.delete(c);
        return on;
      },
      contains(c) { return self._classes.has(c); },
    };
  }
  appendChild(ch) { this.children.push(ch); return ch; }
  addEventListener(ev, fn) { (this._listeners[ev] = this._listeners[ev] || []).push(fn); }
  removeEventListener() {}
  setAttribute() {}
  getAttribute() { return null; }
  getContext() { return makeCtx(); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 720 }; }
  setPointerCapture() {}
  click() { (this._listeners.click || []).forEach(fn => fn({ preventDefault() {} })); }
}
const elements = new Map();
const documentStub = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, new El('div'));
    return elements.get(id);
  },
  createElement(tag) { return new El(tag); },
  querySelectorAll() { return []; },
  addEventListener() {},
  hidden: false,
};
const storage = new Map();
const localStorageStub = {
  getItem(k) { return storage.has(k) ? storage.get(k) : null; },
  setItem(k, v) { storage.set(k, String(v)); },
  removeItem(k) { storage.delete(k); },
};
const sandbox = {
  console, Math, JSON, Date, Promise, Set, Map, Array, Object, Number, String, Boolean,
  setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => Date.now() },
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  document: documentStub,
  localStorage: localStorageStub,
  navigator: {},
  screen: { orientation: {} },
  devicePixelRatio: 1,
  innerWidth: 960, innerHeight: 720,
  addEventListener() {}, removeEventListener() {},
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
for (const f of ['www/venganza.js', 'www/game.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
}
const T = sandbox.POU_TEST;
const V = sandbox.VENGANZA_TEST;
if (!T || !V) { console.error('No se cargaron los hooks de prueba'); process.exit(1); }

/* ---------- Mini framework ---------- */
let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}
function section(name) { console.log('\n' + name); }
const DT = 1 / 60;
function run(seconds) { for (let i = 0; i < seconds * 60; i++) T.update(DT); }

/* ---------- Selector de juego ---------- */
section('Selector de juego');
check('al abrir se muestra el selector', T.state === 'selector', T.state);
T.showTitle();
check('elegir Regreso lleva a su título', T.state === 'title');
T.showSelector();
check('volver al selector desde Regreso', T.state === 'selector');

/* ---------- Bases sólidas flotando ---------- */
section('Bases sólidas flotando (Normal y Adulto) / Kids libre');
for (const mode of ['normal', 'adult']) {
  T.setGameMode(mode);
  T.startLevel(0); T.setRunning(true);
  // Bajo la plataforma de la casa [560,470,300,44]: no la atraviesa.
  T.player.x = 650; T.player.y = 540; T.player.vx = 0; T.player.vy = 0;
  T.toggleFloat();
  check(mode + ': se infla bajo la base', T.floatMode === true);
  run(2.5);
  check(mode + ': flotando NO atraviesa la base desde abajo',
    T.player.y >= 470 + 44 - 1, 'y=' + T.player.y.toFixed(1));
  // Por el lado: tampoco se cuela.
  T.startLevel(0); T.setRunning(true);
  T.player.x = 500; T.player.y = 430; T.player.vx = 0; T.player.vy = 0;
  T.toggleFloat();
  T.setHeld(false, true);
  run(2);
  T.setHeld(false, false);
  check(mode + ': flotando NO atraviesa la base por el lado',
    T.player.x + T.player.w <= 560 + 1 || T.player.y + T.player.h <= 470,
    'x=' + T.player.x.toFixed(1) + ' y=' + T.player.y.toFixed(1));
  // Aterrizaje sobre la base.
  T.startLevel(0); T.setRunning(true);
  T.player.x = 650; T.player.y = 360; T.player.vy = 200;
  run(1.5);
  check(mode + ': aterriza sobre la base', Math.abs(T.player.y - (470 - 52)) < 2 && T.player.ground,
    'y=' + T.player.y.toFixed(1));
}
T.setGameMode('kids');
T.startLevel(0); T.setRunning(true);
T.player.x = 650; T.player.y = 540;
T.pointAt(710, 300);
run(1.2);
T.releasePoint();
check('kids: el apuntado sigue libre y cruza la base',
  T.player.y < 470 || T.celebrating || T.state === 'levelComplete',
  'y=' + T.player.y.toFixed(1) + ' estado=' + T.state);

/* ---------- Compuerta solo con el botón presionado ---------- */
section('Compuerta con botón presionado (mismo color)');
T.setGameMode('normal');
T.startLevel(5); T.setRunning(true); // nivel 6: botón 700,632 y caja junto a él
check('la compuerta empieza cerrada', T.gateOpen === false);
check('botón y compuerta comparten color',
  T.world.button.color === T.world.gate.color);
const box = T.world.boxes[T.world.boxes.length - 1];
box.x = T.world.button.x + 6; box.y = T.world.button.y - 44; box.vy = 0;
T.player.x = 100; T.player.y = 580;
run(0.3);
check('con la caja encima, la compuerta se abre', T.gateOpen === true);
box.x = 850; box.y = 596; box.vy = 0;
run(0.3);
check('al quitar la caja, la compuerta se cierra', T.gateOpen === false);
T.player.x = T.world.button.x + 8; T.player.y = T.world.button.y - 52;
run(0.3);
check('Pou normal sobre el botón la abre', T.gateOpen === true);
T.player.x = 100; T.player.y = 580;
run(0.3);
check('al bajarse Pou, se cierra otra vez', T.gateOpen === false);
// El jabalí también presiona el botón (nivel 12).
T.startLevel(11); T.setRunning(true);
const boar = T.world.enemies[0];
boar.baseX = T.world.button.x + 6; boar.range = 0; boar.phase = 0;
boar.x = boar.baseX; boar.y = T.world.button.y - 40;
T.player.x = 850; T.player.y = 580;
run(0.3);
check('el jabalí sobre el botón abre la compuerta', T.gateOpen === true);

/* ---------- Los 24 niveles en los 3 modos ---------- */
section('24 niveles x 3 modos: geometría y peso para la compuerta');
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
let geometryOk = true, weightOk = true, colorOk = true;
for (const mode of ['normal', 'kids', 'adult']) {
  for (let n = 1; n <= 24; n++) {
    const lv = T.buildLevel(n, mode);
    const spawn = { x: lv.spawn.x, y: lv.spawn.y, w: 40, h: 52 };
    const door = T.doorRect(lv);
    for (const p of lv.plats) {
      const r = { x: p[0], y: p[1], w: p[2], h: p[3] };
      if (intersects(spawn, r)) { geometryOk = false; console.log('    spawn incrustado', mode, n); }
      // La puerta se apoya sobre su plataforma: no debe estar dentro de ninguna.
      if (intersects({ x: door.x, y: door.y, w: door.w, h: door.h - 2 }, r)) {
        geometryOk = false; console.log('    puerta incrustada', mode, n);
      }
    }
    if (lv.button) {
      const hasWeight = lv.boxes.some(b => !b.hanging) || lv.rocks.length > 0 || lv.enemies.length > 0;
      if (!hasWeight) { weightOk = false; console.log('    sin peso para el botón', mode, n); }
      if (!lv.gate || lv.button.color !== lv.gate.color) { colorOk = false; console.log('    color distinto', mode, n); }
    }
    if (mode === 'kids' && (lv.button || lv.gate || lv.spikes.length)) {
      geometryOk = false; console.log('    kids con peligros', n);
    }
  }
}
check('spawn y puerta libres en los 72 casos', geometryOk);
check('todo nivel con compuerta tiene peso disponible', weightOk);
check('botón y compuerta del mismo color siempre', colorOk);

/* Alcanzabilidad de la casa con bases sólidas (BFS simplificado):
   celdas de 10px, forma normal y globo, caminar/caer/flotar/saltar.
   Ignora peligros, enemigos y la compuerta (se asume abierta con el
   peso); comprueba que la geometría permite llegar a la puerta. */
section('Alcanzabilidad de la casa con bases sólidas (BFS)');
function reachable(n, mode) {
  const lv = T.buildLevel(n, mode);
  const solids = lv.plats.map(p => ({ x: p[0], y: p[1], w: p[2], h: p[3] }))
    .concat((lv.ceilings || []).map(c => ({ x: c[0], y: c[1], w: c[2], h: c[3] })))
    .concat((lv.planks || []).map(p => ({ x: p.x, y: p.y, w: p.w, h: p.h })));
  const sizes = mode === 'adult' ? [{ w: 40, h: 52 }, { w: 60, h: 76 }] : [{ w: 40, h: 52 }, { w: 54, h: 68 }];
  const free = (x, y, s) => x >= 24 && x + s.w <= 936 && y >= 24 && y + s.h <= 720 &&
    !solids.some(r => intersects({ x, y, w: s.w, h: s.h }, r));
  const supported = (x, y, s) => solids.some(r =>
    Math.abs(y + s.h - r.y) <= 12 && x + s.w > r.x && x < r.x + r.w);
  const door = T.doorTriggerRect(lv);
  const start = { x: Math.round(lv.spawn.x / 10) * 10, y: Math.round(lv.spawn.y / 10) * 10, f: 0 };
  const seen = new Set([start.x + ',' + start.y + ',0']);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    const s = sizes[cur.f];
    if (intersects({ x: cur.x, y: cur.y, w: s.w, h: s.h }, door)) return true;
    const next = [];
    next.push({ x: cur.x - 10, y: cur.y, f: cur.f }, { x: cur.x + 10, y: cur.y, f: cur.f });
    next.push({ x: cur.x, y: cur.y + 10, f: cur.f });                    // caer
    if (cur.f === 1) next.push({ x: cur.x, y: cur.y - 10, f: 1 });       // flotar subiendo
    next.push({ x: cur.x, y: cur.y + s.h - sizes[1 - cur.f].h, f: 1 - cur.f }); // cambiar de forma
    if (cur.f === 0 && supported(cur.x, cur.y, s)) {                      // salto
      for (const dy of [-110, -90, -70, -50, -30]) {
        for (const dx of [-60, -40, -20, 0, 20, 40, 60]) {
          next.push({ x: cur.x + dx, y: cur.y + dy, f: 0 });
        }
      }
    }
    for (const nx of next) {
      const key = nx.x + ',' + nx.y + ',' + nx.f;
      if (seen.has(key)) continue;
      if (!free(nx.x, nx.y, sizes[nx.f])) continue;
      seen.add(key);
      queue.push(nx);
    }
  }
  return false;
}
for (const mode of ['normal', 'adult']) {
  const bad = [];
  for (let n = 1; n <= 24; n++) if (!reachable(n, mode)) bad.push(n);
  check(mode + ': la casa es alcanzable en los 24 niveles', bad.length === 0,
    bad.length ? 'sin ruta: ' + bad.join(',') : '');
}

/* ---------- Estrellas por nivel guardadas ---------- */
section('Estrellas por nivel y guardados separados');
T.setGameMode('normal');
T.startLevel(0); T.setRunning(true);
const regresoBefore = storage.get('pou-progress') || '';
T.completeLevel();
check('completar guarda estrellitas del nivel', T.levelStarsByLevel[0] >= 1);
const saved = JSON.parse(storage.get('pou-progress'));
check('pou-progress lleva levelStars (compatible)', Array.isArray(saved.levelStars) && saved.levelStars[0] >= 1);
check('el guardado de Regreso no crea el de Venganza', !storage.has('pou-venganza-progress') || regresoBefore !== '');

/* ---------- La venganza de Pou ---------- */
section('La venganza de Pou: fases, victoria y captura');
const regresoSave = storage.get('pou-progress');
V.start(() => {});
check('Venganza abre en su menú', V.state.screen === 'menu' && V.state.active);
V.newGame();
check('nueva partida en fase 1', V.state.phase === 0 && V.state.screen === 'playing');
let guard = 0;
while (V.state.screen !== 'win' && guard++ < 60) {
  const tp = V.targetPos();
  if (!tp) break;
  V.teleport(tp.x, tp.y);
  const before = V.state.phase + ':' + V.state.step;
  V.interact();
  if (V.state.screen === 'note') V.closeNote();
  V.update(0.016);
  if (V.state.phase + ':' + V.state.step === before && V.state.screen === 'playing') {
    // Paso automático: ya se movió al objetivo y update lo completa.
    V.update(0.016);
  }
}
check('se completan las 3 fases hasta escapar', V.state.screen === 'win' && V.state.completed,
  JSON.stringify(V.state));
check('guardado propio de Venganza creado', storage.has('pou-venganza-progress'));
check('el progreso de Regreso no se tocó', storage.get('pou-progress') === regresoSave);
// Captura en fase 3 y reintento.
storage.set('pou-venganza-progress', JSON.stringify(
  { phase: 2, step: 0, carry: null, collected: [1, 2], completed: false, started: true }));
V.continueGame();
check('continuar retoma la fase 3', V.state.phase === 2 && V.state.screen === 'playing');
V.teleportGiant(V.state.player.x, V.state.player.y);
V.update(0.016);
check('Pou gigante atrapa y sale el susto', V.state.screen === 'caught');
V.retryPhase3();
check('reintentar reinicia solo la fase 3', V.state.screen === 'playing' && V.state.phase === 2 && V.state.step === 0);
check('los coleccionables se conservan', V.state.collected.length === 2);


/* ---------- Sensación de salto (skills platformer + input) ---------- */
section('Coyote, buffer, salto variable, aceleración y zona muerta');
T.setGameMode('normal');
function settle() {
  // Suelo firme lejos del resorte del spawn del nivel 1.
  T.startLevel(0); T.setRunning(true);
  T.player.x = 200; T.player.y = 588; T.player.vx = 0; T.player.vy = 0;
  run(0.1);
}
// Coyote: saltar un instante después de salir del borde.
settle();
check('Pou se apoya en el suelo al empezar', T.player.ground === true);
T.player.y -= 30; T.player.vy = 0;
run(0.05);
T.jump();
check('coyote time: salta tras salir del borde', T.player.vy < -400,
  'vy=' + T.player.vy.toFixed(0));
T.releaseJump();
// Buffer: pulsar justo antes de aterrizar salta al tocar el suelo.
settle();
T.player.x = 200; T.player.y = 480; T.player.vy = 300; T.player.ground = false;
run(0.15); // que caduque el coyote del suelo anterior
T.jump();
check('buffer: la pulsación en el aire se guarda', T.jumpBufferT > 0 && T.player.vy > 0);
run(0.35);
check('buffer: salta en cuanto aterriza', T.player.vy < 0,
  'vy=' + T.player.vy.toFixed(0) + ' y=' + T.player.y.toFixed(0));
T.releaseJump();
// Buffer caducado: pulsar muy pronto no salta al aterrizar después.
settle();
T.player.x = 200; T.player.y = 200; T.player.vy = 0; T.player.ground = false;
run(0.15);
T.jump();
run(1.2);
check('buffer caducado no salta al aterrizar', T.player.ground && T.player.vy === 0);
// Salto variable: mantener llega más alto que tocar y soltar.
function jumpHeight(tap) {
  settle();
  const y0 = T.player.y;
  let minY = y0;
  T.jump();
  for (let i = 0; i < 50; i++) {
    T.update(DT);
    if (tap && i === 3) T.releaseJump();
    minY = Math.min(minY, T.player.y);
  }
  T.releaseJump();
  return y0 - minY;
}
const fullH = jumpHeight(false), tapH = jumpHeight(true);
check('salto mantenido llega alto', fullH > 100, 'alto=' + fullH.toFixed(0));
check('salto corto al soltar pronto', tapH < fullH * 0.75,
  'corto=' + tapH.toFixed(0) + ' completo=' + fullH.toFixed(0));
// Aceleración y fricción.
settle();
T.setHeld(false, true);
run(1 / 60);
check('acelera en vez de salir a velocidad máxima',
  T.player.vx > 0 && T.player.vx < 199, 'vx=' + T.player.vx.toFixed(0));
run(0.3);
check('llega a la velocidad de caminar', Math.abs(T.player.vx - 200) < 2,
  'vx=' + T.player.vx.toFixed(0));
T.setHeld(false, false);
run(0.2);
check('la fricción lo frena al soltar', T.player.vx === 0);
// Zona muerta reescalada.
check('zona muerta: dentro no se mueve', T.applyDeadzone(0.1) === 0 && T.applyDeadzone(-0.12) === 0);
check('zona muerta: fuera reescala desde 0',
  Math.abs(T.applyDeadzone(0.56) - 0.5) < 0.001 && T.applyDeadzone(-1) === -1);
// Corrección de esquina: rozar el borde de una base al subir.
settle();
T.player.x = 528; T.player.y = 512; T.player.vx = 0; T.player.vy = -160;
T.player.ground = false;
T.update(DT);
check('corrección de esquina desliza y sigue subiendo',
  T.player.x <= 521 && T.player.vy < 0,
  'x=' + T.player.x.toFixed(0) + ' vy=' + T.player.vy.toFixed(0));

/* ---------- Paso fijo de simulación (skill physics-tuning) ---------- */
section('Paso fijo independiente de los Hz de pantalla');
settle();
check('medio paso no simula todavía', T.advance(1 / 120) === 0);
check('dos medios pasos = un paso de 1/60', T.advance(1 / 120) === 1);
check('un frame de 1/30 simula dos pasos', T.advance(1 / 30) === 2);
check('un frame larguísimo se topa a 4 pasos', T.advance(1) === 4);

/* ---------- Guardado versionado (skill save-systems) ---------- */
section('Guardado versionado con respaldo y migración');
storage.set('pou-progress', '{corrupto');
storage.set('pou-progress-bak', JSON.stringify(
  { unlocked: 7, totalScore: 123, best: 456, levelStars: [3, 2] }));
T.loadProgress();
check('si el principal está corrupto se lee el respaldo',
  T.unlocked === 7 && T.totalScore === 123);
T.saveProgress();
const savedV2 = JSON.parse(storage.get('pou-progress'));
check('al guardar se estampa la versión 2', savedV2.version === 2 && savedV2.unlocked === 7);
T.saveProgress();
const bakV2 = JSON.parse(storage.get('pou-progress-bak'));
check('antes de sobrescribir queda respaldo válido', bakV2.version === 2);
storage.set('pou-progress', JSON.stringify({ version: 99, unlocked: 24 }));
T.loadProgress();
check('un guardado de versión futura se detecta', T.progressFromNewer === true);
T.saveProgress();
check('y no se sobrescribe', JSON.parse(storage.get('pou-progress')).version === 99);
storage.set('pou-progress', JSON.stringify({ version: 2, unlocked: 7, totalScore: 123, best: 456, levelStars: [3, 2] }));
T.loadProgress();
check('volver a un guardado válido limpia la bandera', T.progressFromNewer === false);

/* ---------- Feedback: sacudida que decae (skill game-feel) ---------- */
section('Sacudida de pantalla suave');
settle();
T.addTrauma(0.5);
const trauma0 = T.trauma;
run(0.2);
check('la sacudida decae sola hasta cero', trauma0 > 0 && T.trauma < trauma0);
run(1);
check('y termina en reposo', T.trauma === 0);

/* ---------- Niveles: spawn sin peligros (skill level-design) ---------- */
section('Spawn libre de peligros en los 24 niveles');
let spawnSafe = true;
for (const mode of ['normal', 'adult']) {
  for (let n = 1; n <= 24; n++) {
    const lv = T.buildLevel(n, mode);
    const spawn = { x: lv.spawn.x, y: lv.spawn.y, w: 40, h: 52 };
    for (const sp of (lv.spikes || [])) if (intersects(spawn, sp)) spawnSafe = false;
    for (const hs of (lv.hazardStars || [])) {
      if (intersects(spawn, { x: hs.x - hs.r, y: hs.y - hs.r, w: hs.r * 2, h: hs.r * 2 })) spawnSafe = false;
    }
    for (const e of (lv.enemies || [])) {
      const patrol = { x: e.baseX - e.range, y: e.y, w: e.range * 2 + e.w, h: e.h };
      if (intersects(spawn, patrol)) { spawnSafe = false; console.log('    patrulla sobre spawn', mode, n); }
    }
  }
}
check('ningún peligro ni patrulla cae sobre el spawn', spawnSafe);

/* ---------- La venganza: buffer, guardado y paso fijo ---------- */
section('La venganza: buffer de interacción y guardado robusto');
V.newGame();
const tpFar = V.targetPos();
V.teleport(tpFar.x + 160, tpFar.y);
check('interactuar lejos no completa la tarea', V.interact() === false && V.interactBufferT > 0);
V.teleport(tpFar.x, tpFar.y);
V.update(0.016);
check('el buffer ejecuta al entrar en rango', V.state.step === 1,
  'paso=' + V.state.step);
// Guardado con paso imposible y coleccionables inválidos: se sanea.
storage.set('pou-venganza-progress', JSON.stringify(
  { phase: 1, step: 99, carry: 42, collected: [1, 99, 'x', 3], completed: false, started: true }));
V.continueGame();
check('paso imposible se ajusta al último válido', V.state.step === 7,
  'paso=' + V.state.step);
check('coleccionables inválidos se descartan',
  JSON.stringify(V.state.collected.sort()) === '[1,3]');
// Guardado corrupto con respaldo válido.
storage.set('pou-venganza-progress', '{roto');
storage.set('pou-venganza-progress-bak', JSON.stringify(
  { version: 2, phase: 2, step: 1, carry: '🚗', collected: [0], completed: false, started: true }));
V.continueGame();
check('respaldo de Venganza se lee si el principal está corrupto',
  V.state.phase === 2 && V.state.step === 1);
check('paso fijo de Venganza con tope', V.advance(1) === 4 && V.advance(1 / 30) === 2);

console.log('\n' + passed + ' pruebas en verde, ' + failed + ' en rojo');
process.exit(failed ? 1 : 0);
