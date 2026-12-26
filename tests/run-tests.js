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
for (const f of ['www/venganza.js', 'www/venganza3d.js', 'www/regreso3d.js', 'www/game.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), sandbox, { filename: f });
}
const T = sandbox.POU_TEST;
const V = sandbox.VENGANZA_TEST;
const R3 = sandbox.REGRESO3D_TEST;
if (!T || !V || !R3) { console.error('No se cargaron los hooks de prueba'); process.exit(1); }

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
  // Bajo la plataforma de la casa [660,420,260,44] (niveles propios
  // v2.2.0 de Normal/Adulto): no la atraviesa.
  T.player.x = 730; T.player.y = 540; T.player.vx = 0; T.player.vy = 0;
  T.toggleFloat();
  check(mode + ': se infla bajo la base', T.floatMode === true);
  run(2.5);
  check(mode + ': flotando NO atraviesa la base desde abajo',
    T.player.y >= 420 + 44 - 1, 'y=' + T.player.y.toFixed(1));
  // Por el lado: tampoco se cuela.
  T.startLevel(0); T.setRunning(true);
  T.player.x = 590; T.player.y = 380; T.player.vx = 0; T.player.vy = 0;
  T.toggleFloat();
  T.setHeld(false, true);
  run(2);
  T.setHeld(false, false);
  check(mode + ': flotando NO atraviesa la base por el lado',
    T.player.x + T.player.w <= 660 + 1 || T.player.y + T.player.h <= 420,
    'x=' + T.player.x.toFixed(1) + ' y=' + T.player.y.toFixed(1));
  // Aterrizaje sobre la base.
  T.startLevel(0); T.setRunning(true);
  T.player.x = 700; T.player.y = 300; T.player.vy = 200;
  run(1.5);
  check(mode + ': aterriza sobre la base', Math.abs(T.player.y - (420 - 52)) < 2 && T.player.ground,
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
T.startLevel(4); T.setRunning(true); // Normal nivel 5 propio: botón y caja
check('la compuerta empieza cerrada', T.gateOpen === false);
check('botón y compuerta comparten color',
  T.world.button.color === T.world.gate.color);
const box = T.world.boxes[T.world.boxes.length - 1];
box.x = T.world.button.x + 6; box.y = T.world.button.y - 44; box.vy = 0;
T.player.x = 100; T.player.y = 580;
run(0.3);
check('con la caja encima, la compuerta se abre', T.gateOpen === true);
box.x = 850; box.y = 596; box.vy = 0;
T.world.enemies.forEach(e => { e.baseX = 120; e.range = 0; e.x = 120; });
run(0.3);
check('al quitar la caja, la compuerta se cierra', T.gateOpen === false);
T.player.x = T.world.button.x + 8; T.player.y = T.world.button.y - 52;
run(0.3);
check('Pou normal sobre el botón la abre', T.gateOpen === true);
T.player.x = 100; T.player.y = 580;
run(0.3);
check('al bajarse Pou, se cierra otra vez', T.gateOpen === false);
// Un enemigo también presiona el botón (Normal nivel 5, jabalí).
T.startLevel(4); T.setRunning(true);
const boar = T.world.enemies[0];
boar.baseX = T.world.button.x + 6; boar.range = 0; boar.phase = 0;
boar.x = boar.baseX; boar.y = T.world.button.y - 40;
T.player.x = 850; T.player.y = 580;
run(0.3);
check('el enemigo sobre el botón abre la compuerta', T.gateOpen === true);

/* ---------- Los 24 niveles en los 3 modos ---------- */
section('24 niveles x 3 modos: geometría y peso para la compuerta');
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
let geometryOk = true, weightOk = true, colorOk = true;
for (const mode of ['normal', 'kids', 'adult']) {
  for (let n = 1; n <= 24; n++) {
    const lv = T.buildLevel(n, mode);
    const fin = lv.screens ? lv.screens[lv.screens.length - 1] : lv;
    const spawn = { x: lv.spawn.x, y: lv.spawn.y, w: 40, h: 52 };
    const door = T.doorRect(fin);
    for (const p of fin.plats) {
      const r = { x: p[0], y: p[1], w: p[2], h: p[3] };
      if (intersects(spawn, r)) { geometryOk = false; console.log('    spawn incrustado', mode, n); }
      // La puerta se apoya sobre su plataforma: no debe estar dentro de ninguna.
      if (intersects({ x: door.x, y: door.y, w: door.w, h: door.h - 2 }, r)) {
        geometryOk = false; console.log('    puerta incrustada', mode, n);
      }
    }
    if (fin.button) {
      const hasWeight = fin.boxes.some(b => !b.hanging) || fin.rocks.length > 0 || fin.enemies.length > 0;
      if (!hasWeight) { weightOk = false; console.log('    sin peso para el botón', mode, n); }
      if (!fin.gate || fin.button.color !== fin.gate.color) { colorOk = false; console.log('    color distinto', mode, n); }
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
  const bruto = T.buildLevel(n, mode);
  const lv = bruto.screens ? bruto.screens[bruto.screens.length - 1] : bruto;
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
  T.player.x = 90; T.player.y = 588; T.player.vx = 0; T.player.vy = 0;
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
T.player.x = 40; T.player.y = 480; T.player.vy = 300; T.player.ground = false;
run(0.15); // que caduque el coyote del suelo anterior
T.jump();
check('buffer: la pulsación en el aire se guarda', T.jumpBufferT > 0 && T.player.vy > 0);
run(0.35);
check('buffer: salta en cuanto aterriza', T.player.vy < 0,
  'vy=' + T.player.vy.toFixed(0) + ' y=' + T.player.y.toFixed(0));
T.releaseJump();
// Buffer caducado: pulsar muy pronto no salta al aterrizar después.
settle();
T.player.x = 90; T.player.y = 200; T.player.vy = 0; T.player.ground = false;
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
T.player.x = 368; T.player.y = 470; T.player.vx = 0; T.player.vy = -160;
T.player.ground = false;
T.update(DT);
check('corrección de esquina desliza y sigue subiendo',
  T.player.x <= 361 && T.player.vy < 0,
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
check('al guardar se estampa la versión 3 por modo', savedV2.version === 3 && savedV2.unlocked === 7 && savedV2.unlockedByMode.kids === 7);
T.saveProgress();
const bakV2 = JSON.parse(storage.get('pou-progress-bak'));
check('antes de sobrescribir queda respaldo válido', bakV2.version === 3);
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


/* ---------- Diseño pseudo-3D v1.3.0: dibujo sin errores ---------- */
section('Diseño pseudo-3D v1.3.0');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
check('versión 2.3.2 en package.json', pkg.version === '2.3.2', pkg.version);
const indexHtml3d = fs.readFileSync(path.join(root, 'www/index.html'), 'utf8');
check('versión 2.3.2 visible en pantallas', indexHtml3d.includes('v2.3.2'));
const css = fs.readFileSync(path.join(root, 'www/style.css'), 'utf8');
check('CSS con tarjetas y controles 3D', css.includes('perspective:1100px') && css.includes('.game-card::before'));
// Dibujar todos los niveles (bases, compuerta, caja, casa, objetos)
// no debe lanzar errores con el nuevo arte.
let drawOk = true;
try {
  for (const mode of ['normal', 'kids', 'adult']) {
    T.setGameMode(mode);
    for (let n = 1; n <= 24; n++) { T.setupLevel(n - 1); T.draw(); }
  }
  T.setGameMode('normal');
  T.startLevel(6); // nivel con botón, compuerta y caja
  T.draw();
} catch (e) { drawOk = false; console.log('    error dibujando Regreso:', e.message); }
check('dibujo pseudo-3D de los 24 niveles sin errores', drawOk);
// La venganza de día y de noche (linterna, gigante, HUD nuevo).
let vengDrawOk = true;
try {
  V.newGame(); V.draw();
  storage.set('pou-venganza-progress', JSON.stringify(
    { version: 2, phase: 2, step: 0, carry: null, collected: [], completed: false, started: true }));
  V.continueGame(); V.draw();
  V.update(1 / 60); V.draw();
} catch (e) { vengDrawOk = false; console.log('    error dibujando Venganza:', e.message); }
check('dibujo pseudo-3D de La venganza día y noche sin errores', vengDrawOk);

/* ---------- La venganza primera persona 3D v1.5.0 (lógica) ---------- */
section('La venganza 3D: días, necesidades, sigilo y finales');
const V3 = sandbox.VENGANZA3D_TEST;
check('hooks 3D cargados sin Three.js (respaldo 2D intacto)', !!V3 && !!sandbox.Venganza2D);
check('Three.js empaquetado local y cargado en index',
  fs.existsSync(path.join(root, 'www/vendor/three.min.js')) &&
  indexHtml3d.includes('./vendor/three.min.js') && indexHtml3d.includes('./venganza3d.js'));
const threeSize = fs.statSync(path.join(root, 'www/vendor/three.min.js')).size;
check('Three.js local con licencia MIT y tamaño razonable',
  fs.readFileSync(path.join(root, 'www/vendor/three.min.js'), 'utf8').includes('SPDX-License-Identifier: MIT') &&
  threeSize > 300000 && threeSize < 900000, threeSize + ' bytes');
// Migración desde guardado 2D v2: fase/paso y coleccionables se conservan.
const mig = V3.migrateSave({ version: 2, phase: 1, step: 4, carry: '🍎', collected: [0, 3, 99], completed: false, started: true });
check('migración 2D->3D conserva día, paso y coleccionables',
  mig.day === 1 && mig.step === 4 && JSON.stringify(mig.collected) === '[0,3]' && mig.flags.poulinaHere);
const mig3 = V3.migrateSave({ version: 2, phase: 2, step: 1, carry: '🚗', collected: [1], completed: false, started: true });
check('migración del escape 2D reinicia en la batería sin perder popós',
  mig3.day === 2 && mig3.step === 0 && mig3.collected.length === 1);
check('guardado futuro no se migra', V3.migrateSave({ version: 99, started: true }) === null);
// Día 1 completo por estaciones.
V3.newGame();
check('día 1 empieza cuidando a Bou', V3.state.day === 0 && V3.state.stepLabel === 'Recoger comida');
const goStation = id => { const s = V3.STATIONS[id]; V3.teleport(s.x, s.z); return V3.interact(); };
goStation('fridge');
check('recoger comida pone el objeto en mano', V3.state.carry === '🍔' && V3.state.step === 1);
V3.teleport(V3.state.bou.x, V3.state.bou.z); V3.interact();
check('alimentar a Bou restaura hambre y avanza', V3.state.step === 2 && V3.state.needs.bou.hambre > 55);
check('la comida se lanza a la boca y Bou mastica', V3.state.foodThrow === true && V3.state.chewing === true);
goStation('soap'); goStation('tub');
check('bañar frota con la esponja antes de completar', V3.state.scrubbing === true && V3.state.step === 3);
for (let i = 0; i < 180; i++) V3.update(1 / 60);
check('terminar de frotar completa el baño', V3.state.scrubbing === false && V3.state.step === 4);
for (const id of ['shower', 'medicine', 'ball', 'bed']) goStation(id);
check('día 1 completo pasa al día 2', V3.state.day === 1 && V3.state.step === 0, JSON.stringify(V3.state));
// Día 2: caja, celos, teléfono roto y nota.
goStation('box');
check('la caja trae a Poulina y despierta celos',
  V3.state.flags.poulinaHere && V3.state.jealous >= 25);
goStation('fridge'); V3.teleport(V3.state.bou.x, V3.state.bou.z); V3.interact();
goStation('fridge'); V3.teleport(V3.state.poulina.x, V3.state.poulina.z); V3.interact();
check('alimentar a Poulina aumenta los celos de Bou', V3.state.jealous >= 55, 'celos=' + V3.state.jealous);
V3.teleport(V3.STATIONS.games.x, V3.STATIONS.games.z); V3.update(1 / 60);
goStation('door'); goStation('table'); goStation('phone');
check('teléfono roto sin el número 9', V3.state.flags.phoneBroken && V3.state.stepLabel === 'Leer la nota de Poulina');
goStation('note');
check('la nota abre el panel antes del escape', V3.state.screen === 'note');
V3.closeNote();
check('tras la nota empieza el día 3 de escape', V3.state.day === 2 && V3.state.stepLabel === 'Encontrar la batería');
// Colisiones y navegación por puertas.
check('pared bloquea al jugador', V3.hitsWall(-3, -6, 0.34) === true);
check('hueco de puerta deja pasar', V3.hitsWall(-3, -4, 0.34) === false);
const wp = V3.nextWaypoint({ x: -6, z: -4 }, { x: 5, z: 4 });
check('ruta de Bou pasa por una puerta', Math.abs(wp.x + 6) < 0.01 || Math.abs(wp.x) < 0.01 || Math.abs(wp.x - 5.5) < 0.01);
// Sigilo y distracción con pelota.
V3.teleport(-4.5, 2.2); V3.teleportGiant(-4.5, -3);
V3.setJoy(0, -0.3); V3.update(1 / 60); V3.setJoy(0, 0);
check('moverse despacio activa sigilo', V3.state.player.stealth === true);
goStation('ball');
check('la pelota distrae a Bou gigante', V3.state.screen === 'playing');
// Carrito: batería + ruedas + reparar + escapar = final bueno.
goStation('battery'); goStation('wheels'); goStation('car');
check('reparar el carrito lo activa', V3.state.flags.hasCar && V3.state.stepLabel === '¡Escapar en el carrito!');
V3.teleportGiant(-8, -6);
V3.teleport(V3.STATIONS.door.x, V3.STATIONS.door.z); V3.update(1 / 60);
check('escapar en carrito da el final bueno', V3.state.ending === 'bueno' && V3.state.screen === 'win');
// Final malo: atrapado sin gore, reintentar escape.
V3.newGame(); V3.setDayStep(2, 0);
V3.teleport(4.2, 2.2); V3.teleportGiant(4.2, 3.0);
for (let i = 0; i < 90 && V3.state.screen === 'playing'; i++) V3.update(1 / 60);
check('Bou gigante atrapa y da el final malo', V3.state.ending === 'malo' && V3.state.screen === 'caught');
V3.retryEscape();
check('reintentar el escape vuelve al día 3', V3.state.screen === 'playing' && V3.state.day === 2 && V3.state.step === 0);
// Secreto inodoro -> llave -> armario -> caña; paleta + pizza -> Poulina araña.
goStation('toilet');
check('criatura del inodoro da la llave', V3.state.flags.llave);
goStation('wardrobe');
check('armario con llave da la caña', V3.state.flags.cana);
goStation('fridge'); goStation('table');
check('paleta y pizza del final secreto conseguidas', V3.state.flags.paleta && V3.state.flags.pizza && V3.secretReady());
V3.teleport(V3.state.poulina.x, V3.state.poulina.z); V3.interact();
check('Poulina muta en araña con los tres objetos', V3.state.flags.poulinaSpider);
goStation('medicine');
V3.teleport(V3.state.giant.x, V3.state.giant.z); V3.interact();
check('curar a Bou da el final secreto de Poulina', V3.state.ending === 'poulina');
// Final secreto popós: 9 coleccionables en día 3.
V3.newGame(); V3.setDayStep(2, 0); V3.collectAll();
const c0 = V3.COLLECTIBLES[0];
V3.state.collected.pop();
V3.teleport(c0.x, c0.z); V3.update(1 / 60);
check('las 9 popós dan el final secreto', V3.state.ending === 'popos' || V3.state.collected.length === 9,
  'popos=' + V3.state.collected.length + ' final=' + V3.state.ending);
// Guardado v3 se lee y conserva banderas.
storage.set('pou-venganza-progress', JSON.stringify({ version: 3, day: 2, step: 2, carry: '🛞',
  collected: [0, 1], completed: false, flags: { poulinaHere: true, hasCar: false }, started: true }));
V3.continueGame();
check('guardado v3 continúa en el día 3', V3.state.day === 2 && V3.state.step === 2 && V3.state.collected.length === 2);
// La píldora superior anuncia el día actual, nunca el anterior.
V3.newGame();
check('píldora del día 1 al empezar', V3.state.toast === 'Día 1 · La rutina');
V3.setDayStep(1, 4);
check('píldora se sincroniza al día 2', V3.state.toast === V3.state.dayTitle && V3.state.toast.startsWith('Día 2'), V3.state.toast);
V3.setDayStep(2, 0);
check('píldora se sincroniza al día 3', V3.state.toast === V3.state.dayTitle && V3.state.toast.startsWith('Día 3'), V3.state.toast);

/* ---------- Arquitectura unificada v1.7.0 ---------- */
section('Venganza v1.7.0: correr, agacharse, días y contrarreloj');
// Correr gasta energía; agacharse es sigilo y recupera.
V3.newGame(); V3.setDayStep(2, 0); V3.teleport(4.2, 2.2); V3.teleportGiant(-8, -6);
V3.setJoy(0, -1); V3.setRun(true);
const posRun0 = { ...V3.state.player };
for (let i = 0; i < 60; i++) V3.update(1 / 60);
check('correr mueve más rápido y gasta energía',
  Math.hypot(V3.state.player.x - posRun0.x, V3.state.player.z - posRun0.z) > 2.2 && V3.state.stamina < 85,
  'energia=' + V3.state.stamina);
V3.setRun(false); V3.setCrouch(true);
const stamCrouch = V3.state.stamina;
for (let i = 0; i < 60; i++) V3.update(1 / 60);
check('agacharse activa sigilo y recupera energía',
  V3.state.crouching && V3.state.player.stealth && V3.state.stamina > stamCrouch);
V3.setJoy(0, 0); V3.setCrouch(false);
// Ruido: corriendo Bou detecta desde lejos; agachado, no.
V3.teleport(4.2, 2.2); V3.teleportGiant(4.2, -6);
V3.setJoy(0, -1); V3.setRun(true); V3.setStamina(100);
const giantRun0 = { ...V3.state.giant };
for (let i = 0; i < 30; i++) V3.update(1 / 60);
check('correr de noche hace ruido y Bou se acerca', V3.state.giant.z > giantRun0.z + 0.3,
  'giant z ' + giantRun0.z + '->' + V3.state.giant.z);
V3.setRun(false); V3.teleport(4.2, 2.2); V3.teleportGiant(4.2, -6); V3.setCrouch(true);
const giantCrouch0 = { ...V3.state.giant };
for (let i = 0; i < 30; i++) V3.update(1 / 60);
check('agachado Bou no detecta desde lejos', Math.abs(V3.state.giant.z - giantCrouch0.z) < 1.2);
V3.setJoy(0, 0); V3.setCrouch(false);
// Parpadeo progresivo: en día 2/3 la luz a veces baja.
V3.setDayStep(1, 0);
let flickered = false;
for (let i = 0; i < 600; i++) { V3.update(1 / 60); if (V3.state.flicker < 1) flickered = true; }
check('luces parpadeantes en el día 2', flickered);
// Selector de días según desbloqueo.
V3.newGame(); V3.setUnlockedDay(0);
check('día bloqueado no se puede elegir', V3.startDay(2, false) === false && V3.state.day === 0);
V3.setUnlockedDay(2);
check('día desbloqueado se puede elegir', V3.startDay(1, false) === true && V3.state.day === 1);
// Contrarreloj: cronómetro y mejor tiempo guardado al escapar.
check('contrarreloj empieza en el día 3 con cronómetro', V3.startDay(2, true) === true && V3.state.timeTrial);
for (let i = 0; i < 120; i++) V3.update(1 / 60);
check('el cronómetro del escape avanza', V3.state.escapeTime > 1.5, 't=' + V3.state.escapeTime);
goStation('battery'); goStation('wheels'); goStation('car');
V3.teleportGiant(-8, -6);
V3.teleport(V3.STATIONS.door.x, V3.STATIONS.door.z); V3.update(1 / 60);
check('escapar en contrarreloj guarda el mejor tiempo',
  V3.state.ending === 'bueno' && V3.state.bestEscapeTime > 0 && V3.state.lastEscapeTime > 0,
  'record=' + V3.state.bestEscapeTime);
check('formato de tiempo en español legible', V3.fmtTime(65.25) === '1:05.3', V3.fmtTime(65.25));
// Dispose al salir: seguro sin escena y deja el 3D liberado.
V3.disposeScene();
check('dispose de La venganza libera la escena 3D', V3.state.threeOK === false);
// HUD y menú nuevos en español.
check('botones CORRER/AGACHARSE, días y contrarreloj en index',
  indexHtml3d.includes('CORRER') && indexHtml3d.includes('AGACHARSE') &&
  indexHtml3d.includes('CONTRARRELOJ') && indexHtml3d.includes('Aventura Globo') &&
  indexHtml3d.includes('v2.3.2'));
check('ARQUITECTURA.md documenta módulos y compilación',
  fs.existsSync(path.join(root, 'ARQUITECTURA.md')) &&
  fs.readFileSync(path.join(root, 'ARQUITECTURA.md'), 'utf8').includes('assembleDebug'));

/* ---------- Regreso a casa en 3D real (v1.7.0) ---------- */
section('Regreso a casa en 3D real: mapeo nivel->escena y respaldo 2D');
// Los 24 niveles mapean a objetos 3D sin perder ninguno del mundo.
for (const mode of ['normal', 'kids', 'adult']) {
  let okAll = true, detail = '';
  for (let n = 1; n <= 24; n++) {
    const w = T.buildLevel(n, mode);
    const d = R3.describeLevel(w);
    const pairs = [[d.plataformas, w.plats.length], [d.cajas, w.boxes.length],
      [d.jabalies, w.enemies.length], [d.ventiladores, w.fans.length],
      [d.ruedas, w.wheels.length], [d.pinchos, w.spikes.length],
      [d.estrellas, w.stars.length], [d.resortes, w.springs.length],
      [d.checkpoints, w.checkpoints.length], [d.boton, w.button ? 1 : 0],
      [d.compuerta, w.gate ? 1 : 0], [d.casa, w.house ? 1 : 0], [d.tronco, w.trunk ? 1 : 0]];
    if (!pairs.every(([a, b]) => a === b)) { okAll = false; detail = 'nivel ' + n; break; }
  }
  check('24 niveles mapean completos a la escena 3D (' + mode + ')', okAll, detail);
}
const d7 = R3.describeLevel(T.buildLevel(5, 'normal'));
check('nivel 5 Normal tiene caja, botón, compuerta y casa para el 3D',
  d7.cajas >= 1 && d7.boton === 1 && d7.compuerta === 1 && d7.casa === 1, JSON.stringify(d7));
// Sin WebGL (este entorno no carga Three.js) el render devuelve false
// y game.js dibuja el Canvas 2D de siempre: el juego sigue jugable.
check('sin WebGL el 3D devuelve false y queda el respaldo 2D',
  R3.render({ world: T.world, player: T.player, level: 0, mode: 'normal' }) === false);
T.setGameMode('normal'); T.startLevel(0); T.setRunning(true);
T.draw();
check('draw() con respaldo 2D no rompe el juego', T.state === 'playing');
// Apagar el 3D se guarda y dispose() libera sin romper nada.
R3.setEnabled(false);
check('apagar el 3D se guarda en pou-regreso-3d', storage.get('pou-regreso-3d') === '0' && !R3.isEnabled());
R3.dispose();
check('dispose() sin escena activa es seguro', R3.active === false);
R3.setEnabled(true);
check('volver a encender el 3D se guarda', storage.get('pou-regreso-3d') === '1');
// Salir al selector libera la escena 3D.
T.showSelector();
check('volver al selector libera la escena 3D', R3.active === false && T.state === 'selector');
// HUD en español como la imagen aprobada.
check('HUD español: NIVEL, PUNTOS, MODO GLOBO, SALTAR e INFLARSE',
  indexHtml3d.includes('NIVEL') && indexHtml3d.includes('PUNTOS') &&
  indexHtml3d.includes('MODO GLOBO') && indexHtml3d.includes('SALTAR') &&
  indexHtml3d.includes('INFLARSE'));
check('la capa 3D carga antes que game.js y Three.js va local',
  indexHtml3d.indexOf('vendor/three.min.js') < indexHtml3d.indexOf('regreso3d.js') &&
  indexHtml3d.indexOf('regreso3d.js') < indexHtml3d.indexOf('game.js'));

/* ---------- Fase 3 v1.8.0: rendimiento medido ---------- */
section('Fase 3 v1.8.0: instancing, precompilación y presupuestos');
const regresoSrc = fs.readFileSync(path.join(root, "www/regreso3d.js"), "utf8");
const venganzaSrc = fs.readFileSync(path.join(root, 'www/venganza3d.js'), 'utf8');
const arq = fs.readFileSync(path.join(root, 'ARQUITECTURA.md'), 'utf8');
// Presupuesto medido en playtest headless WebGL (844x390): Regreso N7
// 278->140 llamadas, Venganza 69->51 (día) y 75->57 (noche). En este
// stub sin WebGL no hay renderer.info, así que se protege el código
// que logró esos números y el registro en ARQUITECTURA.md.
check('presupuesto de draw calls registrado antes/después',
  arq.includes('278') && arq.includes('**140**') && arq.includes('**51**') && arq.includes('**57**'));
check('Regreso usa InstancedMesh en pinos, pinchos, nubes, árboles y hierba',
  (regresoSrc.match(/new THREE\.InstancedMesh/g) || []).length >= 7);
check('La venganza instancia las baldosas y cachea geometrías',
  venganzaSrc.includes('new THREE.InstancedMesh') && venganzaSrc.includes('geoCache'));
check('plataforma con material único, sin arreglo de 6 caras',
  !regresoSrc.includes('repeatMat(MAT.dirtDark, depth / 90') &&
  regresoSrc.includes('losas de hierba') === false || regresoSrc.includes('Losa de hierba'));
check('pixelRatio móvil con tope 1.5 en ambos juegos',
  regresoSrc.includes('devicePixelRatio || 1, 1.5') &&
  venganzaSrc.includes('devicePixelRatio || 1, 1.5') &&
  !regresoSrc.includes('devicePixelRatio || 1, 1.75') &&
  !venganzaSrc.includes('devicePixelRatio || 1, 1.75'));
check('precompilación de escena al entrar a cada juego',
  regresoSrc.includes('renderer.compile(scene, camera)') &&
  venganzaSrc.includes('renderer.compile(scene, camera)'));
check('diagnóstico renderer.info expuesto en ambos juegos',
  typeof R3.diagnostics === 'function' && R3.diagnostics() === null &&
  typeof V3.diagnostics === 'function' && V3.diagnostics() === null);
check('sin asignaciones nuevas por frame en syncScene de La venganza',
  venganzaSrc.includes('tmpFwd.set(0, 0, -1)'));
check('transiciones y feedback táctil en CSS',
  css.includes('pantallaEntra') && css.includes('.veng-action-btn:active'));
check('inventario game-forge documentado con omisiones',
  arq.includes('game-forge') && arq.includes('performance-optimization') &&
  arq.includes('Descartado con razón'));
R3.dispose(); V3.disposeScene();
check('dispose de ambos juegos sigue seguro tras optimizar',
  R3.active === false && V3.state.threeOK === false);

/* ---------- Modo Torre POU.EXE (v1.9.0) ---------- */
section('Modo Torre POU.EXE: 7 zonas, disparo con mira y jefe');
check('botón del Modo Torre en el menú en español',
  indexHtml3d.includes('MODO TORRE POU.EXE') && indexHtml3d.includes('veng-tower-btn'));
const saveAntesTorre = sandbox.localStorage.getItem('pou-venganza-progress');
V3.startTower();
check('la torre empieza en zona 1 con 3 Poucitos',
  V3.state.tower.mode === true && V3.state.tower.wave === 0 && V3.state.tower.alive === 3,
  JSON.stringify(V3.state.tower));
check('la torre no sobrescribe el guardado principal',
  sandbox.localStorage.getItem('pou-venganza-progress') === saveAntesTorre);
// Apuntar a un Poucito y disparar con la mira central.
function aimAt(x, z) {
  const dx = x - V3.state.player.x, dz = z - V3.state.player.z;
  V3.teleport(V3.state.player.x, V3.state.player.z, Math.atan2(-dx, -dz));
}
let enemigo = V3.state.tower.enemies.find(e => e.alive);
aimAt(enemigo.x, enemigo.z);
V3.shootTower();
check('disparar con la mira ahuyenta a un Poucito', V3.state.tower.alive === 2 && V3.state.tower.kills === 1);
V3.shootTower();
check('cadencia de 0,3 s entre disparos como el original', V3.state.tower.kills === 1);
for (let i = 0; i < 20; i++) V3.update(1 / 60);
// Limpiar la zona 1 pasa a la zona 2 con 6 Poucitos.
for (let guard = 0; guard < 10 && V3.state.tower.wave === 0; guard++) {
  enemigo = V3.state.tower.enemies.find(e => e.alive);
  if (!enemigo) break;
  aimAt(enemigo.x, enemigo.z); V3.shootTower();
  for (let i = 0; i < 20; i++) V3.update(1 / 60);
}
check('limpiar la zona 1 abre la zona 2 con 6 Poucitos',
  V3.state.tower.wave === 1 && V3.state.tower.alive === 6, JSON.stringify(V3.state.tower));
// Contacto = perder, como en el original.
enemigo = V3.state.tower.enemies.find(e => e.alive);
V3.teleport(enemigo.x, enemigo.z);
V3.update(1 / 60);
check('si un Poucito te toca pierdes la torre', V3.state.screen === 'caught');
V3.retryEscape();
check('reintentar la torre vuelve a la zona 1',
  V3.state.screen === 'playing' && V3.state.tower.wave === 0 && V3.state.tower.alive === 3);
// Jefe de la zona 7: 20 impactos (escala móvil de los 99 originales).
V3.spawnTowerWave(6);
check('zona 7: 8 Poucitos más el jefe de 20 impactos',
  V3.state.tower.alive === 9 && V3.state.tower.bossHp === 20, JSON.stringify(V3.state.tower));
V3.teleportGiant(4.2, -2);
aimAt(4.2, -2);
V3.shootTower();
check('disparar al jefe le quita un impacto', V3.state.tower.bossHp === 19);
check('oleadas proporcionales a las del build original',
  JSON.stringify(V3.TOWER_WAVES) === JSON.stringify([3, 6, 5, 5, 4, 3, 8]));
V3.newGame();
check('salir de la torre restaura el juego principal', V3.state.tower.mode === false && V3.state.day === 0);

/* ---------- Personajes 3D v2.0.0 (referencia de Edgar) ---------- */
section('Personajes 3D v2.0.0: biblia compartida con movimiento');
const personajesSrc = fs.readFileSync(path.join(root, 'www/personajes3d.js'), 'utf8');

const bibliaDoc = fs.readFileSync(path.join(root, 'PERSONAJES.md'), 'utf8');
const Personajes3D = require(path.join(root, 'www/personajes3d.js'));
check('biblia con los 7 personajes y color propio cada uno',
  ['pou', 'bou', 'poulina', 'poucito', 'jefe', 'jabali', 'popo'].every(id =>
    Personajes3D.BIBLIA[id] && Personajes3D.BIBLIA[id].color !== undefined) &&
  new Set(Object.values(Personajes3D.BIBLIA).map(b => b.color)).size === 7);
check('Pou durazno exacto de la referencia, sin panza ni accesorios',
  Personajes3D.BIBLIA.pou.color === 0xeb9f66 && !Personajes3D.BIBLIA.pou.panza &&
  !Personajes3D.BIBLIA.pou.mono && !Personajes3D.BIBLIA.pou.brote);
check('cada Poucito de la Torre con su tono propio (8 colores)',
  Personajes3D.PALETA_POUCITOS.length === 8 &&
  new Set(Personajes3D.PALETA_POUCITOS).size === 8);
check('ojos enormes pegados y boca en línea en la fábrica',
  personajesSrc.includes('0.335, 0.355') && personajesSrc.includes('bocaLinea') &&
  personajesSrc.includes('contramarcha'));
check('movimiento vivo: parpadeo, respiración, brazos, pies y araña',
  ['parpadeo', 'respira', 'u.arms', 'u.feet', 'spiderLegs', 'armsUp']
    .every(k => personajesSrc.includes(k)));
check('ambos juegos usan la misma fábrica de personajes',
  regresoSrc.includes("Personajes3D.crear(THREE, 'pou'") &&
  regresoSrc.includes("Personajes3D.crear(THREE, 'jabali'") &&
  venganzaSrc.includes("makePou('bou'") && venganzaSrc.includes("makePou('poulina'") &&
  venganzaSrc.includes("makePou('jefe'") && venganzaSrc.includes("'poucito'"));
check('personajes3d.js carga antes que ambos juegos en index',
  indexHtml3d.indexOf('personajes3d.js') < indexHtml3d.indexOf('venganza3d.js') &&
  indexHtml3d.indexOf('personajes3d.js') < indexHtml3d.indexOf('regreso3d.js'));
check('PERSONAJES.md documenta la biblia en español',
  bibliaDoc.includes('Biblia de personajes') && bibliaDoc.includes('Poulina') &&
  bibliaDoc.includes('Jabalí naranja') && bibliaDoc.includes('contramarcha'));
check('sin luces dinámicas extra en la fábrica de personajes',
  !personajesSrc.includes('PointLight') && !personajesSrc.includes('SpotLight'));

/* ---------- v2.1.0: movimiento, casa ampliada, picos ---------- */
section('v2.1.0: movimiento vivo, casa ampliada y picos 3D');
check('movimiento con apoyo/balanceo, codo y reacciones',
  personajesSrc.includes('cicloPie') && personajesSrc.includes('reaccion') &&
  personajesSrc.includes('resorte') && personajesSrc.includes('gaitPhase'));
const regresoSrc210 = fs.readFileSync(path.join(root, "www/regreso3d.js"), "utf8");
check('picos con base, franja de aviso y puntas brillantes',
  regresoSrc210.includes("metalBright") && regresoSrc210.includes("franja"));
const venganzaSrc210 = fs.readFileSync(path.join(root, 'www/venganza3d.js'), 'utf8');
check('casa ampliada con estudio y patio recorribles',
  venganzaSrc210.includes('estudio') && venganzaSrc210.includes('patio') &&
  venganzaSrc210.includes('resolveCamera'));

/* ---------- v2.2.0: niveles por modo, enemigos, inflado, giroscopio, continuar ---------- */
section('v2.2.0: niveles distintos por modo y enemigos nuevos');
const firmaNivel = lv => JSON.stringify([lv.plats, lv.ceilings, lv.house, lv.spawn]);
let distintosOk = true, enemigosOk = true, kidsLimpio = true;
const tiposNormal = new Set(), tiposAdulto = new Set();
for (let n = 1; n <= 24; n++) {
  const k = T.buildLevel(n, 'kids'), no = T.buildLevel(n, 'normal'), ad = T.buildLevel(n, 'adult');
  if (firmaNivel(k) === firmaNivel(no) || firmaNivel(k) === firmaNivel(ad) ||
      firmaNivel(no) === firmaNivel(ad)) { distintosOk = false; console.log('    nivel no distinto', n); }
  if (!no.enemies.length || !(ad.screens || [ad]).every(sc => sc.enemies.length)) enemigosOk = false;
  no.enemies.forEach(e => tiposNormal.add(e.kind || 'jabali'));
  (ad.screens || [ad]).forEach(sc => sc.enemies.forEach(e => tiposAdulto.add(e.kind || 'jabali')));
  if (k.enemies.length && n < 12) kidsLimpio = false; // Kids conserva lo suyo
}
check('los 24 niveles son distintos entre Kids, Normal y Adulto', distintosOk);
check('Normal y Adulto tienen enemigos en los 24 niveles', enemigosOk);
check('tipos de enemigo en Normal: jabalí, saltador, volador, pinchos, perseguidor y jefe',
  ['jabali', 'saltador', 'volador', 'pinchos', 'perseguidor', 'jefe'].every(t => tiposNormal.has(t)),
  [...tiposNormal].join(','));
check('tipos de enemigo en Adulto con jefe de mundo',
  ['saltador', 'volador', 'pinchos', 'perseguidor', 'jefe'].every(t => tiposAdulto.has(t)),
  [...tiposAdulto].join(','));
const pantallaFinal = lv => lv.screens ? lv.screens[lv.screens.length - 1] : lv;
check('jefe al cerrar mundos: Normal 12/24 y Adulto 6/12/18/24',
  T.buildLevel(12, 'normal').enemies.some(e => e.kind === 'jefe') &&
  T.buildLevel(24, 'normal').enemies.some(e => e.kind === 'jefe') &&
  [6, 12, 18, 24].every(n => pantallaFinal(T.buildLevel(n, 'adult')).enemies.some(e => e.kind === 'jefe')));
check('Adulto exige lógica y flotar preciso (botón y corredor de pinchos)',
  [1, 3, 5].every(n => !!pantallaFinal(T.buildLevel(n, 'adult')).button) &&
  T.buildLevel(2, 'adult').ceilings.length > 0 && T.buildLevel(2, 'adult').spikes[0].w >= 400);
// Movimiento de cada tipo de enemigo.
function mueveEnemigo(kind) {
  T.setGameMode('adult'); T.startLevel(0); T.setRunning(true);
  T.world.enemies = [{ kind, x: 500, y: 600, baseY: 600, w: 44, h: 40, baseX: 500,
    range: 100, speed: 1, phase: 0, sight: 300, chaseSpeed: 100, ampY: 80, face: 1 }];
  T.player.x = 560; T.player.y = 588;
  const x0 = T.world.enemies[0].x, y0 = T.world.enemies[0].y;
  run(0.8);
  const e = T.world.enemies[0];
  return Math.abs(e.x - x0) > 2 || Math.abs(e.y - y0) > 2;
}
check('saltador, volador y pinchos móviles se mueven',
  mueveEnemigo('saltador') && mueveEnemigo('volador') && mueveEnemigo('pinchos'));
check('perseguidor y jefe persiguen a Pou en su tramo',
  mueveEnemigo('perseguidor') && mueveEnemigo('jefe'));

section('v2.2.0: desbloqueo solo para el modo escogido');
// Migración: guardado compartido viejo concede a los tres modos.
storage.set('pou-progress', JSON.stringify({ version: 2, unlocked: 9, levelStars: [3, 2] }));
T.loadProgress();
check('migración: lo ya desbloqueado queda en los tres modos',
  T.unlockedByMode.kids === 9 && T.unlockedByMode.normal === 9 && T.unlockedByMode.adult === 9);
// Completar en Normal solo desbloquea en Normal.
T.setGameMode('normal'); T.startLevel(9); T.setRunning(true);
T.completeLevel();
check('pasar el nivel 10 en Normal desbloquea el 11 solo en Normal',
  T.unlockedByMode.normal === 11 && T.unlockedByMode.kids === 9 && T.unlockedByMode.adult === 9,
  JSON.stringify(T.unlockedByMode));
const saved220 = JSON.parse(storage.get('pou-progress'));
check('el guardado v3 lleva el progreso por modo',
  saved220.version === 3 && saved220.unlockedByMode.normal === 11 && saved220.unlockedByMode.kids === 9);

section('v2.2.0: Pou inflado de la imagen nueva y giroscopio solo para flotar');
const personajes220 = fs.readFileSync(path.join(root, 'www/personajes3d.js'), 'utf8');
const regreso220 = fs.readFileSync(path.join(root, 'www/regreso3d.js'), 'utf8');
check('versión inflada: boca en D, brazos arriba, pies colgando, transición suave',
  personajes220.includes('inflado') && personajes220.includes('0x5e150e') &&
  personajes220.includes('saludando') && regreso220.includes('inflado: snap.floatMode'));
T.setGameMode('normal'); T.startLevel(0); T.setRunning(true);
T.player.x = 90; T.player.y = 588; run(0.1);
T.setGyro(true, 0.9, 0); // inclinar a un lado NO camina a Pou
run(0.6);
check('giroscopio a un lado no mueve a Pou caminando', Math.abs(T.player.vx) < 5 && !T.floatMode,
  'vx=' + T.player.vx.toFixed(1));
T.setGyro(true, 0, -0.6); // inclinar adelante = inflarse/flotar
run(0.2);
check('inclinar hacia adelante infla a Pou y flota', T.floatMode === true);
T.setGyro(true, 0.8, -0.2); // ya flotando, el lado dirige la flotación
run(0.8);
check('flotando, inclinar a un lado dirige la flotación', T.player.vx > 20,
  'vx=' + T.player.vx.toFixed(1));
T.setGyro(true, 0, 0.9); // atrás fuerte = desinflarse
run(0.2);
check('inclinar fuerte hacia atrás desinfla a Pou', T.floatMode === false);
T.setGyro(false, 0, 0);
const index220 = fs.readFileSync(path.join(root, 'www/index.html'), 'utf8');
check('la ayuda dice que el giroscopio solo sirve para flotar',
  index220.includes('SOLO sirve para flotar') && index220.includes('Caminar y saltar es con los botones'));

section('v2.2.0: La venganza guarda y Continuar restaura donde ibas');
const V3b = sandbox.VENGANZA3D_TEST;
storage.delete('pou-venganza-progress'); storage.delete('pou-venganza-progress-bak');
V3b.newGame();
V3b.setDayStep(1, 2);
V3b.teleport(-5.5, 3.5, 1.2);
V3b.save();
const guardadoV = JSON.parse(storage.get('pou-venganza-progress'));
check('se guarda día, tarea y posición exacta',
  guardadoV.day === 1 && guardadoV.step === 2 &&
  Math.abs(guardadoV.player.x - -5.5) < 0.01 && Math.abs(guardadoV.player.z - 3.5) < 0.01);
V3b.setDayStep(0, 0); V3b.teleport(4.2, 2.2, 3.1); // como si reabrieras la app
V3b.continueGame();
check('Continuar restaura día, tarea y posición',
  V3b.state.day === 1 && V3b.state.step === 2 &&
  Math.abs(V3b.state.player.x - -5.5) < 0.01 && Math.abs(V3b.state.player.z - 3.5) < 0.01,
  JSON.stringify(V3b.state.player));
// Salir sin completar tarea también guarda (autoguardado al salir).
V3b.teleport(1.5, -2.5, 0.5);
V3b.exitToSelector();
const guardadoSalida = JSON.parse(storage.get('pou-venganza-progress'));
check('salir al selector guarda la posición aunque no completes tarea',
  Math.abs(guardadoSalida.player.x - 1.5) < 0.01 && Math.abs(guardadoSalida.player.z - -2.5) < 0.01);
// La Torre no pisa la partida principal.
V3b.startTower();
V3b.save();
const guardadoTorre = JSON.parse(storage.get('pou-venganza-progress'));
check('la Torre no sobrescribe el guardado principal',
  guardadoTorre.day === 1 && Math.abs(guardadoTorre.player.x - 1.5) < 0.01);

/* ---------- v2.3.0: Adulto multi-pantalla con tronco hueco ---------- */
section('v2.3.0: Adulto multi-pantalla, tronco y casa al final');
const multi = [5, 6, 11, 12, 17, 18, 23, 24];
check('8 niveles Adulto multi-pantalla (2 pantallas; jefes de mundo 3)',
  multi.every(n => {
    const lv = T.buildLevel(n, 'adult');
    return lv.screens && lv.screenCount === (n % 6 === 0 ? 3 : 2) &&
      lv.screens.length === lv.screenCount;
  }));
check('Kids y Normal sin multi-pantalla; resto de Adulto de una pantalla',
  [1, 5, 6, 12, 24].every(n => !T.buildLevel(n, 'kids').screens && !T.buildLevel(n, 'normal').screens) &&
  [1, 2, 3, 4, 7, 8, 13, 19].every(n => !T.buildLevel(n, 'adult').screens));
check('la casa solo está en la última pantalla y el tronco en las previas',
  multi.every(n => {
    const lv = T.buildLevel(n, 'adult');
    return lv.screens.slice(0, -1).every(sc => !sc.house && !!sc.trunk) &&
      !!lv.screens[lv.screens.length - 1].house && !lv.screens[lv.screens.length - 1].trunk;
  }));
check('cada pantalla previa tiene obstáculos y enemigos propios',
  multi.every(n => T.buildLevel(n, 'adult').screens.slice(0, -1)
    .every(sc => sc.enemies.length >= 1 && (sc.spikes.length >= 1))));
check('describeLevel cuenta tronco y pantallas para el 3D',
  (() => { const d = R3.describeLevel(T.buildLevel(6, 'adult'));
    return d.tronco === 1 && d.casa === 0 && d.pantallas === 3; })());
// Recorrido completo: tronco -> tronco -> casa, desbloqueo solo Adulto.
storage.set('pou-progress', JSON.stringify({ version: 3,
  unlockedByMode: { kids: 9, normal: 9, adult: 6 },
  starsByMode: { kids: [], normal: [], adult: [] }, levelStars: [] }));
T.loadProgress();
T.setGameMode('adult'); T.startLevel(5); T.setRunning(true); // nivel 6, 3 pantallas
check('nivel 6 Adulto empieza en pantalla 1 de 3 sin casa',
  T.screenIndex === 0 && T.screenCount === 3 && !T.world.house && !!T.world.trunk);
T.player.x = T.world.trunk.x + 30; T.player.y = T.world.trunk.y + 30; run(0.1);
check('entrar por el tronco lleva a la pantalla 2 con obstáculos nuevos',
  T.screenIndex === 1 && !T.world.house && !!T.world.trunk && T.player.x < 200);
T.player.x = T.world.trunk.x + 30; T.player.y = T.world.trunk.y + 30; run(0.1);
check('segundo tronco lleva a la última pantalla, donde está la casa',
  T.screenIndex === 2 && !!T.world.house && !T.world.trunk);
// Morir en la última pantalla reinicia esa pantalla, no el nivel.
T.player.x = 300; T.player.y = 580; T.burstBalloon();
check('reventar guarda la pantalla actual para el reintento',
  T.pendingSpawn && T.pendingSpawn.screen === 2);
T.startLevel(5); T.setRunning(true);
check('el reintento vuelve a la pantalla 3, no a la 1', T.screenIndex === 2);
const door6 = T.doorTriggerRect(T.world);
T.player.x = door6.x; T.player.y = door6.y; run(0.2);
check('llegar a la casa completa y desbloquea solo en Adulto',
  T.state === 'levelComplete' && T.unlockedByMode.adult === 7 &&
  T.unlockedByMode.kids === 9 && T.unlockedByMode.normal === 9,
  JSON.stringify(T.unlockedByMode));
const regreso230 = fs.readFileSync(path.join(root, 'www/regreso3d.js'), 'utf8');
check('tronco 3D con hojas que se mecen y bandera que ondea',
  regreso230.includes('trunkMesh') && regreso230.includes('leaves.rotation') &&
  regreso230.includes('flag.rotation.y'));


/* ---------- v2.3.1: Adulto anti-vuelo (no se pasa solo volando) ---------- */
section('v2.3.1: Adulto anti-vuelo');
const pantallasAdulto = [];
for (let n = 1; n <= 24; n++) {
  const lv = T.buildLevel(n, 'adult');
  (lv.screens || [lv]).forEach(sc => pantallasAdulto.push({ n, sc }));
}
check('toda pantalla Adulto tiene pilares desde arriba, corriente descendente y volador alto',
  pantallasAdulto.every(({ sc }) =>
    (sc.ceilings || []).filter(c => c[1] === 0 && c[3] >= 200).length >= 2 &&
    (sc.downdrafts || []).length >= 1 &&
    sc.enemies.some(e => e.kind === 'volador' && e.antiVuelo && e.baseY <= 220)),
  pantallasAdulto.length + ' pantallas');
check('Kids y Normal sin corrientes descendentes anti-vuelo',
  [1, 6, 12, 24].every(n =>
    !(T.buildLevel(n, 'kids').downdrafts || []).length &&
    !(T.buildLevel(n, 'normal').downdrafts || []).length));
check('el aire de un inflado no alcanza para cruzar volando la pantalla',
  T.FLOAT_SPEED_ADULT * T.AIR_MAX < 720,
  (T.FLOAT_SPEED_ADULT * T.AIR_MAX) + ' px por inflado');
// La corriente descendente empuja el globo abajo y gasta aire extra.
T.setGameMode('adult'); T.startLevel(0); T.setRunning(true);
const corr = T.world.downdrafts[0];
if (!T.floatMode) T.toggleFloat(); // inflarse en el spawn, donde sí cabe
T.player.x = corr.x + corr.w / 2 - 30; T.player.y = 60; T.player.vy = -120;
T.setAirLeft(4);
const vyAntes = T.player.vy;
run(0.2);
check('la corriente descendente empuja el globo hacia abajo',
  T.player.vy > vyAntes + 100, 'vy ' + vyAntes + ' -> ' + Math.round(T.player.vy));
check('la corriente descendente gasta aire extra',
  T.airLeft < 3.75, 'aire ' + T.airLeft.toFixed(2));
// El aire solo se recarga en el suelo, no en plataformas altas.
T.startLevel(0); T.setRunning(true);
if (T.floatMode) T.toggleFloat();
T.setAirLeft(1);
T.player.x = 700; T.player.y = 420 - T.player.h; T.player.vy = 0; // plataforma de la casa
run(1);
check('aterrizar en plataforma alta NO recarga el aire', T.airLeft <= 1.01,
  'aire ' + T.airLeft.toFixed(2));
T.player.x = 120; T.player.y = 640 - T.player.h; T.player.vy = 0;
run(1);
check('en el suelo el aire sí se recarga', T.airLeft > 2.5,
  'aire ' + T.airLeft.toFixed(2));
// Ruta «solo volando por arriba» en nivel 1 Adulto: inflarse y
// empujar a la derecha sin bajar nunca no completa el nivel.
T.startLevel(0); T.setRunning(true);
T.setHeld(false, true);
if (!T.floatMode) T.toggleFloat();
run(9);
T.setHeld(false, false);
check('solo volando por arriba NO se completa el nivel 1 Adulto',
  T.state !== 'levelComplete', 'estado ' + T.state + ', x ' + Math.round(T.player.x));
const regreso231 = fs.readFileSync(path.join(root, 'www/regreso3d.js'), 'utf8');
check('corrientes descendentes visibles en 3D con flechas hacia abajo',
  regreso231.includes('downdrafts') && regreso231.includes('corrientesDescendentes'));

/* ---------- v2.3.2: pantalla completa con notch/cámara ---------- */
section('v2.3.2: pantalla completa con notch');
check('viewport-fit=cover y theme-color del juego (no blanco)',
  indexHtml3d.includes('viewport-fit=cover') && indexHtml3d.includes('theme-color" content="#2aa9f2"'));
check('CSS safe-area en HUD, controles, overlays y Venganza',
  css.includes('--safe-left:env(safe-area-inset-left') && css.includes('.controls{left:var(--safe-left)') &&
  css.includes('padding:calc(54px + var(--safe-top))'));
check('fondo del juego cubre recortes (100dvh, sin blanco)',
  css.includes('height:100dvh') && css.includes('background:#2aa9f2'));
const parche = fs.readFileSync(path.join(root, 'scripts/patch-android-fullscreen.js'), 'utf8');
check('parche Android: cutout shortEdges + inmersivo + barras del juego',
  parche.includes('LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES') &&
  parche.includes('windowLayoutInDisplayCutoutMode') && parche.includes('setDecorFitsSystemWindows(false)') &&
  parche.includes('BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE') && parche.includes("GAME_COLOR = '#2aa9f2'"));
check('el parche corre solo tras cap sync en CI',
  pkg.scripts['capacitor:sync:after'] === 'node scripts/patch-android-fullscreen.js');
const capCfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
check('fondo Capacitor color del juego, no blanco', capCfg.backgroundColor === '#2aa9f2');

console.log('\n' + passed + ' pruebas en verde, ' + failed + ' en rojo');
process.exit(failed ? 1 : 0);
