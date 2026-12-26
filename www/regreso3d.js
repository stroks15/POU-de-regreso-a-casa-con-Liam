/* ============================================================
   Pou de regreso a casa con Liam — render 3D real 2.5D (v1.6.0)
   ------------------------------------------------------------
   Capa de dibujo con Three.js (empaquetado local, sin red) que
   lee el estado del juego (mundo, Pou, partículas) y lo dibuja
   como la imagen aprobada por Edgar: plataformas flotantes de
   hierba y tierra con volumen, Pou globo apretándose bajo las
   bases, caja sobre el botón que mantiene la compuerta, jabalí
   naranja, pinchos, ventilador, estrellas doradas, bosque de
   pinos con profundidad y casita crema de tejado rojo.

   NO toca la jugabilidad: física, niveles, colisiones, modos,
   guardado y controles siguen en game.js tal cual. La silueta
   jugable manda: cada plataforma 3D ocupa exactamente su
   rectángulo del mundo (960x720) y la profundidad va hacia
   atrás, así Pou nunca parece atravesar una base al rozarla.

   Si WebGL no inicia (o el jugador apaga el 3D), render()
   devuelve false y game.js dibuja el Canvas 2D de siempre.
   ============================================================ */
(function () {
  'use strict';

  var W = 960, H = 720, GROUND_Y = 640;

  /* ---------- Descripción pura del nivel (para pruebas) ----------
     Cuenta qué objetos 3D genera cada nivel sin necesitar WebGL. */
  function describeLevel(world) {
    if (!world) return null;
    var n = function (a) { return (a || []).length; };
    return {
      plataformas: n(world.plats),
      techos: n(world.ceilings),
      moviles: n(world.moving),
      cajas: n(world.boxes),
      rocas: n(world.rocks),
      jabalies: n(world.enemies),
      ventiladores: n(world.fans),
      corrientesDescendentes: n(world.downdrafts),
      ruedas: n(world.wheels),
      pinchos: n(world.spikes),
      estrellas: n(world.stars),
      resortes: n(world.springs),
      checkpoints: n(world.checkpoints),
      rampas: n(world.slopes),
      tablones: n(world.planks),
      estrellasPeligro: n(world.hazardStars),
      boton: world.button ? 1 : 0,
      compuerta: world.gate ? 1 : 0,
      casa: world.house ? 1 : 0,
      tronco: world.trunk ? 1 : 0,
      pantallas: world.screenCount || 1,
      puentesMadera: n(world.wood),
    };
  }

  /* ---------- Estado del render ---------- */
  var enabled = true;
  try { enabled = localStorage.getItem('pou-regreso-3d') !== '0'; } catch (e) {}
  var failed = false;          // WebGL no disponible: respaldo 2D
  var renderer = null, scene = null, camera = null, wrap = null;
  var compiledScenes = 0;
  var builtFor = null;         // mundo para el que se construyó la escena
  var builtKey = '';
  var dyn = null;              // referencias a objetos que se mueven
  var lastW = 0, lastH = 0;

  function setEnabled(v) {
    enabled = !!v;
    try { localStorage.setItem('pou-regreso-3d', enabled ? '1' : '0'); } catch (e) {}
    if (!enabled) dispose();
  }
  function isEnabled() { return enabled && !failed; }

  /* Coordenadas del mundo (px, y hacia abajo) -> escena 3D. */
  function X(x) { return x - W / 2; }
  function Y(y) { return H / 2 - y; }

  /* ---------- Texturas procedurales (sin archivos) ---------- */
  function makeTexture(draw, size) {
    var c = document.createElement('canvas');
    c.width = c.height = size || 128;
    draw(c.getContext('2d'), c.width);
    var t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }
  // Pseudoaleatorio estable: la misma textura en cada carga.
  function rng(seed) {
    var s = seed;
    return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  }
  var TEX = null;
  function textures() {
    if (TEX) return TEX;
    var grass = makeTexture(function (g, s) {
      var r = rng(12345);
      g.fillStyle = '#4da33a'; g.fillRect(0, 0, s, s);
      for (var i = 0; i < 900; i++) {
        var x = r() * s, y = r() * s, h = 4 + r() * 7;
        g.strokeStyle = ['#67c24c', '#3d8f2e', '#7ed957', '#57b544'][i % 4];
        g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - h); g.stroke();
      }
      for (var j = 0; j < 26; j++) { // florecitas
        g.fillStyle = ['#fff', '#ffd93b', '#ff9ecb'][j % 3];
        g.beginPath(); g.arc(r() * s, r() * s, 1.6, 0, 7); g.fill();
      }
    });
    var dirt = makeTexture(function (g, s) {
      var r = rng(777);
      var grad = g.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, '#9a6636'); grad.addColorStop(0.5, '#7d4f27'); grad.addColorStop(1, '#5e3a1c');
      g.fillStyle = grad; g.fillRect(0, 0, s, s);
      for (var i = 0; i < 7; i++) { // estratos
        g.fillStyle = 'rgba(46,26,10,' + (0.16 + r() * 0.14) + ')';
        var y = (i / 7) * s + r() * 6;
        g.beginPath(); g.moveTo(0, y);
        for (var x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.09 + i) * 3);
        g.lineTo(s, y + 5); g.lineTo(0, y + 5); g.fill();
      }
      for (var k = 0; k < 46; k++) { // piedritas
        g.fillStyle = ['#b08a5e', '#8a6a48', '#c4a276'][k % 3];
        g.beginPath();
        g.ellipse(r() * s, r() * s, 2 + r() * 4, 1.6 + r() * 2.6, r() * 3, 0, 7);
        g.fill();
      }
      g.strokeStyle = 'rgba(70,44,20,0.8)'; g.lineWidth = 1.4; // raíces
      for (var m = 0; m < 12; m++) {
        var rx = r() * s;
        g.beginPath(); g.moveTo(rx, 0);
        g.quadraticCurveTo(rx + (r() - 0.5) * 14, s * 0.25, rx + (r() - 0.5) * 22, s * (0.3 + r() * 0.3));
        g.stroke();
      }
    });
    var wood = makeTexture(function (g, s) {
      var r = rng(4242);
      g.fillStyle = '#b57f47'; g.fillRect(0, 0, s, s);
      for (var i = 0; i < 26; i++) {
        g.strokeStyle = 'rgba(122,74,34,' + (0.25 + r() * 0.3) + ')';
        g.lineWidth = 1 + r() * 2;
        var y = r() * s;
        g.beginPath(); g.moveTo(0, y);
        g.bezierCurveTo(s * 0.3, y + (r() - 0.5) * 6, s * 0.7, y + (r() - 0.5) * 6, s, y);
        g.stroke();
      }
    });
    var crate = makeTexture(function (g, s) {
      g.fillStyle = '#c98d4e'; g.fillRect(0, 0, s, s);
      var r = rng(99);
      for (var i = 0; i < 20; i++) {
        g.strokeStyle = 'rgba(140,90,40,0.35)'; g.lineWidth = 1.4;
        var y = r() * s;
        g.beginPath(); g.moveTo(0, y); g.lineTo(s, y + (r() - 0.5) * 8); g.stroke();
      }
      g.strokeStyle = '#8a5a2b'; g.lineWidth = 10; g.strokeRect(5, 5, s - 10, s - 10);
      g.lineWidth = 8;
      g.beginPath(); g.moveTo(8, 8); g.lineTo(s - 8, s - 8); g.stroke();
      g.beginPath(); g.moveTo(s - 8, 8); g.lineTo(8, s - 8); g.stroke();
      g.fillStyle = '#5d6b76';
      [[10, 10], [s - 10, 10], [10, s - 10], [s - 10, s - 10]].forEach(function (p) {
        g.beginPath(); g.arc(p[0], p[1], 4, 0, 7); g.fill();
      });
    });
    var stone = makeTexture(function (g, s) {
      var r = rng(31337);
      g.fillStyle = '#8b98a3'; g.fillRect(0, 0, s, s);
      var bh = s / 4;
      for (var row = 0; row < 4; row++) {
        var off = row % 2 ? s / 4 : 0;
        for (var col = -1; col < 3; col++) {
          g.fillStyle = ['#9aa7b2', '#7e8b96', '#a7b4be'][(row + col + 3) % 3];
          g.fillRect(col * s / 2 + off + 2, row * bh + 2, s / 2 - 4, bh - 4);
        }
      }
      for (var i = 0; i < 300; i++) {
        g.fillStyle = 'rgba(60,72,82,' + r() * 0.25 + ')';
        g.fillRect(r() * s, r() * s, 2, 2);
      }
    });
    var roof = makeTexture(function (g, s) {
      g.fillStyle = '#d9541e'; g.fillRect(0, 0, s, s);
      var th = s / 5, tw = s / 4;
      for (var row = 0; row < 5; row++) {
        for (var col = 0; col < 4; col++) {
          var x = col * tw + (row % 2 ? tw / 2 : 0) - tw / 2;
          var grad = g.createLinearGradient(x, row * th, x, (row + 1) * th);
          grad.addColorStop(0, '#f07a35'); grad.addColorStop(1, '#c24314');
          g.fillStyle = grad;
          g.beginPath();
          g.moveTo(x, row * th); g.lineTo(x + tw, row * th);
          g.lineTo(x + tw, (row + 1) * th);
          g.quadraticCurveTo(x + tw / 2, (row + 1) * th + 6, x, (row + 1) * th);
          g.fill();
          g.strokeStyle = 'rgba(120,40,5,0.55)'; g.lineWidth = 1.6; g.stroke();
        }
      }
    });
    var path = makeTexture(function (g, s) {
      var r = rng(2024);
      g.fillStyle = '#c9a86a'; g.fillRect(0, 0, s, s);
      for (var i = 0; i < 260; i++) {
        g.fillStyle = ['#b8935a', '#dcbc82', '#a8844e'][i % 3];
        g.beginPath();
        g.ellipse(r() * s, r() * s, 2 + r() * 5, 1.6 + r() * 3, r() * 3, 0, 7);
        g.fill();
      }
    });
    var sky = makeTexture(function (g, s) {
      var grad = g.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0, '#0f7fd6'); grad.addColorStop(0.45, '#2aa9f2');
      grad.addColorStop(0.8, '#7ed0f7'); grad.addColorStop(1, '#d8f4ff');
      g.fillStyle = grad; g.fillRect(0, 0, s, s);
    }, 256);
    sky.wrapS = sky.wrapT = THREE.ClampToEdgeWrapping;
    var hazard = makeTexture(function (g, s) {
      g.fillStyle = '#f7c948'; g.fillRect(0, 0, s, s);
      g.fillStyle = '#1c1c22';
      for (var i = -2; i < 6; i++) {
        g.beginPath();
        g.moveTo(i * 32, s); g.lineTo(i * 32 + 32, 0);
        g.lineTo(i * 32 + 48, 0); g.lineTo(i * 32 + 16, s);
        g.fill();
      }
    });
    TEX = { grass: grass, dirt: dirt, wood: wood, crate: crate, stone: stone, roof: roof, path: path, sky: sky, hazard: hazard };
    return TEX;
  }

  /* ---------- Materiales y geometrías compartidas ---------- */
  var MAT = null, GEO = null;
  function materials() {
    if (MAT) return MAT;
    var t = textures();
    var std = function (opts) {
      if (opts.color !== undefined) opts.color = new THREE.Color(opts.color).convertSRGBToLinear();
      if (opts.emissive !== undefined) opts.emissive = new THREE.Color(opts.emissive).convertSRGBToLinear();
      return new THREE.MeshStandardMaterial(opts);
    };
    MAT = {
      grass: std({ map: t.grass, roughness: 0.95 }),
      dirt: std({ map: t.dirt, roughness: 1 }),
      dirtDark: std({ map: t.dirt, color: 0x9a7a5c, roughness: 1 }),
      wood: std({ map: t.wood, roughness: 0.85 }),
      crate: std({ map: t.crate, roughness: 0.85 }),
      stone: std({ map: t.stone, roughness: 0.95 }),
      roof: std({ map: t.roof, roughness: 0.8 }),
      path: std({ map: t.path, roughness: 1 }),
      cream: std({ color: 0xf3dfba, roughness: 0.9 }),
      creamSide: std({ color: 0xe8d3ae, roughness: 0.9 }),
      pou: std({ color: 0xdd9a52, roughness: 0.55 }),
      pouBelly: std({ color: 0xf7dcba, roughness: 0.6 }),
      cheek: std({ color: 0xf2a0a0, roughness: 0.7 }),
      white: std({ color: 0xffffff, roughness: 0.35 }),
      black: std({ color: 0x2a1c10, roughness: 0.4 }),
      mouth: std({ color: 0x7a2e1d, roughness: 0.6 }),
      boar: std({ color: 0xf5821f, roughness: 0.65 }),
      boarDark: std({ color: 0xd96a12, roughness: 0.7 }),
      boarSpot: std({ color: 0xb34d08, roughness: 0.7 }),
      metal: std({ color: 0xc7d3dc, roughness: 0.35, metalness: 0.75 }),
      metalBright: std({ color: 0xf2f8fc, roughness: 0.16, metalness: 0.9, emissive: 0x5a6a76, emissiveIntensity: 0.35 }),
      hazard: std({ map: t.hazard, roughness: 0.6 }),
      danger: std({ color: 0xe33d1e, roughness: 0.45, emissive: 0x8a1400, emissiveIntensity: 0.55 }),
      fanBlue: std({ color: 0x2aa9f2, roughness: 0.4, emissive: 0x14608f, emissiveIntensity: 0.5 }),
      metalDark: std({ color: 0x5d6b76, roughness: 0.45, metalness: 0.6 }),
      gold: std({ color: 0xffc928, roughness: 0.3, metalness: 0.55, emissive: 0x8a5a00, emissiveIntensity: 0.7 }),
      rock: std({ color: 0x8b98a3, roughness: 1, flatShading: true }),
      pine: std({ color: 0x1f6e38, roughness: 0.95, flatShading: true }),
      pineFar: std({ color: 0x3d9257, roughness: 0.95, flatShading: true }),
      hill: std({ color: 0x4da34e, roughness: 1, flatShading: true }),
      hillFar: std({ color: 0x74bd68, roughness: 1, flatShading: true }),
      trunk: std({ color: 0x7a4a22, roughness: 1 }),
      cloud: std({ color: 0xffffff, roughness: 1 }),
      leaf: std({ color: 0x4da33a, roughness: 0.95, flatShading: true }),
      red: std({ color: 0xe33d1e, roughness: 0.6 }),
      blue: std({ color: 0x2aa9f2, roughness: 0.5 }),
      doorBlue: std({ color: 0x2e7fc2, roughness: 0.65 }),
      springTop: std({ color: 0xe33d1e, roughness: 0.5 }),
      springBase: std({ color: 0x8a5a2b, roughness: 0.8 }),
    };
    GEO = {
      sphere: new THREE.SphereGeometry(1, 20, 16),
      sphereLow: new THREE.SphereGeometry(1, 12, 10),
      cone: new THREE.ConeGeometry(1, 1, 10),
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 14),
      box: new THREE.BoxGeometry(1, 1, 1),
    };
    return MAT;
  }
  function mesh(geo, mat, x, y, z, sx, sy, sz) {
    var m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    m.scale.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
    return m;
  }
  function shadowed(m) { m.castShadow = true; m.receiveShadow = true; return m; }

  /* Caja con textura repetida según su tamaño (clona la textura solo
     en la construcción del nivel, nunca por frame). */
  function texturedBox(w, h, d, mats) {
    var geo = new THREE.BoxGeometry(w, h, d);
    var m = new THREE.Mesh(geo, mats);
    m.castShadow = true; m.receiveShadow = true;
    return m;
  }
  var repeatCache = {};
  function repeatMat(base, rx, ry) {
    // Caché por material y repetición redondeada a medios pasos:
    // antes cada plataforma clonaba su textura (37 en memoria).
    var qx = Math.max(1, Math.round(rx * 2) / 2);
    var qy = Math.max(1, Math.round(ry * 2) / 2);
    var key = base.uuid + ':' + qx + 'x' + qy;
    if (!repeatCache[key]) {
      var m = base.clone();
      m.map = base.map.clone();
      m.map.needsUpdate = true;
      m.map.repeat.set(qx, qy);
      repeatCache[key] = m;
    }
    return repeatCache[key];
  }

  /* ---------- Piezas de la escena ---------- */
  function platformMesh(p, isWood) {
    var x = p[0], y = p[1], w = p[2], h = p[3];
    var ground = y >= GROUND_Y;
    var depth = ground ? 110 : 58;
    var g = new THREE.Group();
    var body;
    if (isWood) {
      body = texturedBox(w, h, 40, repeatMat(MAT.wood, w / 70, 1));
      body.position.set(X(x + w / 2), Y(y + h / 2), -20);
      g.add(body);
      for (var i = 0; i < Math.floor(w / 46); i++) { // tablones
        var plank = mesh(GEO.box, MAT.wood, X(x + 24 + i * 46), Y(y) + 2, -18, 40, 5, 44);
        plank.receiveShadow = true;
        g.add(plank);
      }
      return g;
    }
    // Un solo material: el arreglo de 6 caras costaba 6 draw calls
    // por plataforma (y 6 más en el pase de sombras).
    body = texturedBox(w, h, depth, repeatMat(MAT.dirt, w / 110, h / 110));
    // La cara frontal queda en z=0 y la profundidad va hacia atrás:
    // la silueta jugable es el rectángulo exacto del nivel.
    body.position.set(X(x + w / 2), Y(y + h / 2), -depth / 2);
    g.add(body);
    // Borde de hierba que cuelga un poco por el frente, como la imagen.
    // Losa de hierba sobre la cara superior + borde que cuelga al frente.
    var lip = mesh(GEO.box, repeatMat(MAT.grass, w / 80, depth / 80),
      X(x + w / 2), Y(y) - 3, -depth / 2 + 6, w, 9, depth + 12);
    lip.receiveShadow = true;
    g.add(lip);
    if (ground) { // sendero de tierra sobre el suelo
      var path = new THREE.Mesh(new THREE.PlaneGeometry(w, 64),
        repeatMat(MAT.path, w / 90, 1));
      path.rotation.x = -Math.PI / 2;
      path.position.set(X(x + w / 2), Y(y) + 1.2, -30);
      path.receiveShadow = true;
      g.add(path);
    }
    // Raíces y piedritas colgando bajo las plataformas flotantes.
    if (!ground && h >= 20) {
      var r = rng(x * 7 + y * 13 + w);
      var nRoots = Math.min(7, Math.floor(w / 55));
      if (nRoots > 0) {
        var roots = new THREE.InstancedMesh(GEO.cone, MAT.trunk, nRoots);
        var rm4 = new THREE.Matrix4(), rq = new THREE.Quaternion()
          .setFromEuler(new THREE.Euler(Math.PI, 0, 0)); // punta hacia abajo
        for (var k = 0; k < nRoots; k++) {
          rm4.compose(
            new THREE.Vector3(X(x + 14 + r() * (w - 28)), Y(y + h) - 7 - r() * 8, -8 - r() * 26),
            rq, new THREE.Vector3(3 + r() * 3, 16 + r() * 20, 3 + r() * 3));
          roots.setMatrixAt(k, rm4);
        }
        g.add(roots);
      }
    }
    return g;
  }

  function starMesh(r) {
    var shape = new THREE.Shape();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 ? r * 0.48 : r;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) shape.moveTo(px, py); else shape.lineTo(px, py);
    }
    shape.closePath();
    var geo = new THREE.ExtrudeGeometry(shape, { depth: r * 0.42, bevelEnabled: true, bevelSize: 1.6, bevelThickness: 1.6, bevelSegments: 1 });
    geo.center();
    var m = new THREE.Mesh(geo, MAT.gold);
    m.castShadow = true;
    var halo = new THREE.Mesh(new THREE.CircleGeometry(r * 1.55, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd93b, transparent: true, opacity: 0.22, depthWrite: false }));
    halo.position.z = -4;
    var g = new THREE.Group();
    g.add(halo); g.add(m);
    g.userData.star = m;
    return g;
  }

  // Tronco hueco multi-pantalla (v2.3.0): cilindro tumbado con
  // boca oscura y anillos, hojas que se mecen y letrero. Pou entra
  // por la boca y aparece en la siguiente pantalla (lógica en
  // game.js); aquí solo se dibuja.
  function trunkMesh(t) {
    var g = new THREE.Group();
    var cx = X(t.x + t.w / 2), baseY = Y(t.y + t.h);
    var body = mesh(new THREE.CylinderGeometry(t.h * 0.46, t.h * 0.5, t.w, 20),
      repeatMat(MAT.wood, 2, 1), cx, baseY + t.h * 0.46, -34);
    body.rotation.z = Math.PI / 2;
    body.castShadow = true; body.receiveShadow = true;
    g.add(body);
    // Boca oscura con anillos de madera clara.
    var mouth = mesh(new THREE.CircleGeometry(31, 24),
      new THREE.MeshBasicMaterial({ color: 0x140b04 }), cx, baseY + 40, 14);
    g.add(mouth);
    [34, 41].forEach(function (r, i) {
      var ring = mesh(new THREE.TorusGeometry(r, i ? 2.4 : 4, 8, 28),
        std2(i ? 0xa9743f : 0xc89a5a), cx, baseY + 40, 15);
      g.add(ring);
    });
    // Raíces y hojas encima (se mecen: movimiento secundario).
    [-44, 44].forEach(function (dx) {
      var root = mesh(GEO.cone, MAT.trunk, cx + dx, baseY + 8, -6, 13, 26, 13);
      root.rotation.z = dx < 0 ? 0.7 : -0.7;
      g.add(root);
    });
    var leaves = new THREE.Group();
    [[-36, 96, 20], [0, 108, 25], [36, 96, 20]].forEach(function (cfg) {
      var leaf = mesh(GEO.sphereLow, MAT.leaf, cfg[0], cfg[1], -18, cfg[2], cfg[2] * 0.8, cfg[2] * 0.85);
      leaf.castShadow = true;
      leaves.add(leaf);
    });
    leaves.position.set(cx, baseY, 0);
    g.add(leaves);
    // Letrero de madera con flecha hacia la siguiente pantalla.
    var sign = new THREE.Group();
    var board = texturedBox(112, 27, 6, MAT.wood);
    sign.add(board);
    var arrowShape = new THREE.Shape();
    arrowShape.moveTo(-26, -5); arrowShape.lineTo(8, -5); arrowShape.lineTo(8, -13);
    arrowShape.lineTo(30, 0); arrowShape.lineTo(8, 13); arrowShape.lineTo(8, 5);
    arrowShape.lineTo(-26, 5); arrowShape.closePath();
    var arrow = new THREE.Mesh(new THREE.ExtrudeGeometry(arrowShape, { depth: 3, bevelEnabled: false }), MAT.cream);
    arrow.position.z = 3;
    sign.add(arrow);
    sign.position.set(cx, baseY + t.h + 42, 6);
    g.add(sign);
    g.userData = { leaves: leaves, sign: sign, baseSignY: baseY + t.h + 42 };
    return g;
  }

  function houseMesh(house) {
    var hx = house.x, platY = house.platY;
    var g = new THREE.Group();
    var baseY = Y(platY);
    // Paredes crema con volumen (la puerta jugable sigue en su sitio).
    var walls = texturedBox(150, 104, 84, MAT.cream);
    walls.position.set(X(hx), baseY + 52, -46);
    g.add(walls);
    // Tejado rojo de tejas: dos faldones + frontón triangular.
    var roofL = texturedBox(118, 15, 108, repeatMat(MAT.roof, 2.6, 2.6));
    roofL.position.set(X(hx) - 46, baseY + 130, -46);
    roofL.rotation.z = 0.58;
    var roofR = texturedBox(118, 15, 108, repeatMat(MAT.roof, 2.6, 2.6));
    roofR.position.set(X(hx) + 46, baseY + 130, -46);
    roofR.rotation.z = -0.58;
    g.add(roofL); g.add(roofR);
    var gableShape = new THREE.Shape();
    gableShape.moveTo(-75, 0); gableShape.lineTo(75, 0); gableShape.lineTo(0, 52); gableShape.closePath();
    var gable = new THREE.Mesh(new THREE.ExtrudeGeometry(gableShape, { depth: 6, bevelEnabled: false }), MAT.cream);
    gable.position.set(X(hx), baseY + 104, -8);
    gable.castShadow = true;
    g.add(gable);
    var ridge = mesh(GEO.cylinder, MAT.roof, X(hx), baseY + 156, -46, 7, 104, 7);
    ridge.rotation.x = Math.PI / 2;
    g.add(ridge);
    // Chimenea con humo (las motas se animan en el bucle).
    var chimney = texturedBox(24, 52, 24, MAT.stone);
    chimney.position.set(X(hx) + 48, baseY + 148, -58);
    g.add(chimney);
    var smoke = new THREE.Group();
    for (var i = 0; i < 6; i++) {
      var puff = mesh(GEO.sphereLow,
        new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1 }),
        0, 0, 0, 8, 7, 8);
      puff.userData.phase = i / 6;
      smoke.add(puff);
    }
    smoke.position.set(X(hx) + 48, baseY + 178, -58);
    g.add(smoke);
    g.userData.smoke = smoke;
    // Ventanita redonda con cristal y cruz, como la imagen.
    var winRing = mesh(new THREE.TorusGeometry(17, 4.5, 10, 24), MAT.doorBlue, X(hx), baseY + 122, -2);
    var winGlass = mesh(new THREE.CircleGeometry(16, 24),
      new THREE.MeshStandardMaterial({ color: 0xbfeaff, roughness: 0.15, metalness: 0.3, emissive: 0x2a6a9a, emissiveIntensity: 0.35 }),
      X(hx), baseY + 122, -3);
    var crossV = mesh(GEO.box, MAT.cream, X(hx), baseY + 122, -1, 3.4, 31, 2);
    var crossH = mesh(GEO.box, MAT.cream, X(hx), baseY + 122, -1, 31, 3.4, 2);
    g.add(winRing); g.add(winGlass); g.add(crossV); g.add(crossH);
    // Puerta azul redondeada sobre la puerta jugable (30x42 en hx,platY).
    var door = new THREE.Group();
    var doorBody = texturedBox(46, 74, 7, MAT.doorBlue);
    doorBody.position.set(0, 37, 0);
    var doorTop = mesh(GEO.cylinder, MAT.doorBlue, 0, 74, 0, 23, 7, 23);
    doorTop.rotation.x = Math.PI / 2;
    var doorFrame = mesh(new THREE.TorusGeometry(25, 4, 8, 20, Math.PI), MAT.stone, 0, 74, 3);
    var knob = mesh(GEO.sphereLow, MAT.gold, 15, 38, 6, 4, 4, 4);
    door.add(doorBody); door.add(doorTop); door.add(doorFrame); door.add(knob);
    door.position.set(X(hx), baseY, -2);
    g.add(door);
    // Escalón, macetas con flores y cerca.
    var step = texturedBox(70, 9, 30, MAT.stone);
    step.position.set(X(hx), baseY + 4, 8);
    g.add(step);
    [-58, 58].forEach(function (dx) {
      var pot = mesh(GEO.cylinder, std2(0xb3542e), X(hx) + dx, baseY + 11, 4, 13, 22, 13);
      g.add(pot);
      var bush = mesh(GEO.sphereLow, MAT.leaf, X(hx) + dx, baseY + 30, 4, 17, 14, 15);
      g.add(bush);
      for (var f = 0; f < 5; f++) {
        var a = f * 1.7 + dx;
        g.add(mesh(GEO.sphereLow, [MAT.red, MAT.gold, std2(0xff9ecb)][f % 3],
          X(hx) + dx + Math.cos(a) * 13, baseY + 34 + Math.sin(a * 2) * 5, 14, 3.4, 3.4, 3.4));
      }
    });
    for (var p = 0; p < 4; p++) {
      var post = mesh(GEO.box, MAT.wood, X(hx) + 92 + p * 24, baseY + 20, -6, 7, 40, 7);
      g.add(post);
    }
    var rail = mesh(GEO.box, MAT.wood, X(hx) + 128, baseY + 30, -6, 86, 6, 5);
    g.add(rail);
    return g;
  }
  var stdCache = {};
  function std2(color) {
    if (!stdCache[color]) stdCache[color] = new THREE.MeshStandardMaterial({ color: new THREE.Color(color).convertSRGBToLinear(), roughness: 0.8 });
    return stdCache[color];
  }

  function pouMesh() {
    // Pou exacto de la referencia de Edgar (biblia en personajes3d.js).
    var g = window.Personajes3D.crear(THREE, 'pou', {
      origen: 'centro',
      mat: function (color) { return std2(color); },
    });
    var bubbles = new THREE.Group();
    var r = rng(555);
    for (var i = 0; i < 9; i++) {
      var b = mesh(GEO.sphereLow,
        new THREE.MeshStandardMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.5, roughness: 0.1 }),
        (r() - 0.5) * 2.2, -1.2 - r() * 0.9, 0.3 + r() * 0.5,
        0.07 + r() * 0.08, 0.07 + r() * 0.08, 0.07);
      b.userData.phase = r();
      bubbles.add(b);
    }
    bubbles.visible = false;
    g.add(bubbles);
    g.userData.bubbles = bubbles;
    return g;
  }

  function boarMesh() {
    // Jabalí naranja de la biblia compartida, a la escala del nivel.
    var g = window.Personajes3D.crear(THREE, 'jabali', {
      origen: 'centro',
      mat: function (color) { return std2(color); },
    });
    g.scale.setScalar(22);
    return g;
  }

  /* Enemigos nuevos estilo Red Ball 4 / Mario (v2.2.0), cada uno
     con diseño y color propio sobre la familia Pou 3D:
     saltador verde con resorte, volador morado con alas, pinchos
     gris metálico, perseguidor rojo con gorra y jefe marrón con
     cuernos a lo grande. */
  var ENEMY_STYLE = {
    saltador: { id: 'poucito', color: 0x58b368, scale: 20 },
    volador: { id: 'poucito', color: 0x8a5fc0, scale: 20 },
    pinchos: { id: 'poucito', color: 0x7d8b96, scale: 20 },
    perseguidor: { id: 'poucito', color: 0xd94f3d, scale: 21 },
    jefe: { id: 'jefe', color: 0x77482f, scale: 34 },
  };
  function enemyMesh(en) {
    var kind = (en && en.kind) || 'jabali';
    if (kind === 'jabali' || !ENEMY_STYLE[kind]) return boarMesh();
    var st = ENEMY_STYLE[kind];
    var g = window.Personajes3D.crear(THREE, st.id, {
      origen: 'centro', color: st.color,
      mat: function (color) { return std2(color); },
    });
    var inner = g.userData.inner;
    if (kind === 'saltador') {
      var coil = mesh(GEO.cylinder, std2(0xe33d1e), 0, -1.25, 0, 0.34, 0.4, 0.34);
      inner.add(coil);
      var pad = mesh(GEO.box, std2(0xffd23f), 0, -1.48, 0, 0.85, 0.12, 0.6);
      inner.add(pad);
    } else if (kind === 'volador') {
      g.userData.wings = [];
      [-1, 1].forEach(function (sx) {
        var pivot = new THREE.Group();
        pivot.position.set(sx * 0.72, 0.32, -0.1);
        var wing = mesh(GEO.sphereLow, std2(0xc9a8f2), sx * 0.55, 0.08, 0, 0.62, 0.16, 0.34, pivot);
        wing.rotation.z = sx * 0.35;
        inner.add(pivot);
        g.userData.wings.push({ pivot: pivot, sx: sx });
      });
    } else if (kind === 'pinchos') {
      for (var i = 0; i < 9; i++) {
        var a = (i / 9) * Math.PI * 2;
        var spike = mesh(GEO.cone, std2(0xd7e1e8), Math.cos(a) * 0.92, Math.sin(a) * 0.92, 0, 0.17, 0.5, 0.17);
        spike.rotation.z = a - Math.PI / 2;
        inner.add(spike);
      }
    } else if (kind === 'perseguidor') {
      var cap = mesh(GEO.sphereLow, std2(0x2a4d8f), 0, 0.86, 0.1, 0.52, 0.3, 0.52);
      inner.add(cap);
      var brim = mesh(GEO.box, std2(0x2a4d8f), 0, 0.74, 0.62, 0.7, 0.08, 0.42);
      inner.add(brim);
    }
    g.scale.setScalar(st.scale);
    g.userData.kind = kind;
    return g;
  }

  function fanMesh(f) {
    var g = new THREE.Group();
    var cx = X(f.x + f.w / 2), cy = Y(f.y + f.h / 2);
    var housing = texturedBox(f.w, f.h, 26, MAT.blue);
    housing.position.set(cx, cy, -16);
    g.add(housing);
    var ring = mesh(new THREE.TorusGeometry(f.w / 2 - 5, 4, 10, 28), MAT.metalDark, cx, cy, 0);
    g.add(ring);
    var blades = new THREE.Group();
    for (var i = 0; i < 4; i++) {
      var blade = mesh(GEO.sphereLow, std2(0x7ed0f7), 0, 13, 0, 6.5, 14, 2.2);
      var holder = new THREE.Group();
      holder.rotation.z = i * Math.PI / 2 + 0.4;
      blade.rotation.y = 0.6;
      holder.add(blade);
      blades.add(holder);
    }
    blades.position.set(cx, cy, -2);
    g.add(blades);
    var hub = mesh(GEO.sphereLow, MAT.metal, cx, cy, 2, 7, 7, 5);
    g.add(hub);
    // Marco de franjas de aviso + rejilla: se lee como máquina.
    [[0, f.h / 2 - 3, f.w, 6], [0, -f.h / 2 + 3, f.w, 6],
     [-f.w / 2 + 3, 0, 6, f.h], [f.w / 2 - 3, 0, 6, f.h]].forEach(function (b) {
      var strip = mesh(GEO.box, repeatMat(MAT.hazard, Math.max(1, b[2] / 30), 1),
        cx + b[0], cy + b[1], -1, b[2], b[3], 3);
      g.add(strip);
    });
    [-0.45, 0, 0.45].forEach(function (k) {
      var bar = mesh(GEO.cylinder, MAT.metalDark, cx, cy + k * f.h * 0.8, 3, 1.6, f.w - 14, 1.6);
      bar.rotation.z = Math.PI / 2;
      g.add(bar);
    });
    // Flechas translúcidas que suben por la columna de aire.
    var chevrons = new THREE.Group();
    for (var ci = 0; ci < 3; ci++) {
      var chev = mesh(GEO.cone,
        new THREE.MeshBasicMaterial({ color: 0xeaf7ff, transparent: true, opacity: 0.5, depthWrite: false }),
        0, 0, 0, 13, 16, 4);
      chev.userData.phase = ci / 3;
      chevrons.add(chev);
    }
    chevrons.position.set(cx, cy + f.h / 2, 4);
    g.add(chevrons);
    g.userData.chevrons = chevrons;
    // Columna de aire translúcida que eleva a Pou.
    var air = new THREE.Mesh(new THREE.CylinderGeometry(f.w * 0.42, f.w * 0.55, 200, 18, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }));
    air.position.set(cx, cy + 100 + f.h / 2, -8);
    g.add(air);
    g.userData.blades = blades;
    return g;
  }

  function gateMesh(gate) {
    var g = new THREE.Group();
    var color = new THREE.Color(gate.color.main).convertSRGBToLinear();
    var dark = new THREE.Color(gate.color.dark).convertSRGBToLinear();
    var matMain = new THREE.MeshStandardMaterial({ color: color, roughness: 0.45, metalness: 0.35 });
    var matDark = new THREE.MeshStandardMaterial({ color: dark, roughness: 0.55, metalness: 0.3 });
    var w = Math.max(gate.w + 26, 74), h = gate.h + 56;
    var cx = X(gate.x + gate.w / 2), baseY = Y(gate.y + gate.h);
    [-w / 2, w / 2].forEach(function (dx) {
      var post = texturedBox(13, h, 16, MAT.wood);
      post.position.set(cx + dx, baseY + h / 2, 6);
      g.add(post);
      var cap = mesh(GEO.sphereLow, matMain, cx + dx, baseY + h + 4, 6, 8, 7, 8);
      g.add(cap);
    });
    var bars = new THREE.Group();
    var top = texturedBox(w + 8, 13, 12, matMain);
    top.position.set(cx, baseY + h - 8, 6);
    var bottom = texturedBox(w + 8, 11, 12, matDark);
    bottom.position.set(cx, baseY + 8, 6);
    bars.add(top); bars.add(bottom);
    var nBars = 6;
    for (var i = 0; i < nBars; i++) {
      var bx = cx - w / 2 + 12 + (w - 24) * (i / (nBars - 1));
      var bar = mesh(GEO.cylinder, MAT.metal, bx, baseY + h / 2, 6, 3.2, h - 18, 3.2);
      bars.add(bar);
    }
    g.add(bars);
    g.userData.bars = bars;
    g.userData.baseY = baseY;
    return g;
  }

  function buttonMesh(button) {
    var g = new THREE.Group();
    var cx = X(button.x + button.w / 2), topY = Y(button.y + button.h);
    var base = mesh(GEO.cylinder, MAT.stone, cx, topY + 3, 2, 38, 8, 30);
    base.receiveShadow = true;
    g.add(base);
    var matMain = new THREE.MeshStandardMaterial({
      color: new THREE.Color(button.color.main).convertSRGBToLinear(), roughness: 0.35, metalness: 0.25,
      emissive: new THREE.Color(button.color.dark).convertSRGBToLinear(), emissiveIntensity: 0.35,
    });
    var dome = mesh(GEO.sphere, matMain, cx, topY + 7, 2, 30, 13, 24);
    dome.castShadow = true;
    g.add(dome);
    var shine = mesh(GEO.sphereLow, MAT.white, cx - 11, topY + 16, 16, 8, 3.4, 3);
    g.add(shine);
    g.userData.dome = dome;
    g.userData.domeY = topY + 7;
    return g;
  }

  /* ---------- Fondo: cielo, sol, colinas, pinos, nubes ---------- */
  function backgroundMesh() {
    var g = new THREE.Group();
    var sky = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1500),
      new THREE.MeshBasicMaterial({ map: textures().sky, fog: false }));
    sky.position.set(0, 90, -520);
    g.add(sky);
    // Sol con halo arriba a la derecha, como la imagen.
    var sun = new THREE.Group();
    var sunCore = mesh(GEO.sphereLow,
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, fog: false }), 0, 0, 0, 44, 44, 10);
    var halo = new THREE.Mesh(new THREE.CircleGeometry(105, 32),
      new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.16, depthWrite: false, fog: false }));
    halo.position.z = -6;
    sun.add(halo); sun.add(sunCore);
    sun.position.set(430, 300, -430);
    g.add(sun);
    // Colinas en capas con profundidad real.
    var hills = [
      [-520, -215, -380, 430, 300, MAT.hillFar], [60, -235, -400, 520, 340, MAT.hillFar],
      [560, -220, -370, 460, 310, MAT.hillFar], [-380, -255, -300, 400, 260, MAT.hill],
      [330, -265, -290, 440, 270, MAT.hill],
    ];
    hills.forEach(function (h) {
      var hill = mesh(GEO.cone, h[5], h[0], h[1] + h[4] / 2, h[2], h[3], h[4], 90);
      g.add(hill);
    });
    // Pinos instanciados en dos capas (tronco + 3 copas cónicas).
    var r = rng(20241224);
    var pines = [];
    for (var i = 0; i < 46; i++) {
      var layer = i % 2;
      pines.push({
        x: -640 + r() * 1280,
        z: layer ? -215 - r() * 45 : -140 - r() * 40,
        s: layer ? 0.75 + r() * 0.5 : 1.05 + r() * 0.65,
        far: !!layer,
      });
    }
    var trunkGeo = new THREE.CylinderGeometry(5, 7, 34, 7);
    var coneGeo = new THREE.ConeGeometry(34, 78, 9);
    var trunks = new THREE.InstancedMesh(trunkGeo, MAT.trunk, pines.length);
    var conesNear = new THREE.InstancedMesh(coneGeo, MAT.pine, pines.length * 3);
    var conesFar = new THREE.InstancedMesh(coneGeo, MAT.pineFar, pines.length * 3);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), scl = new THREE.Vector3();
    var nearIdx = 0, farIdx = 0;
    pines.forEach(function (p, idx) {
      var groundY = -330 + (p.z + 260) * 0.32;
      pos.set(p.x, groundY + 17 * p.s, p.z); scl.set(p.s, p.s, p.s);
      m4.compose(pos, q, scl);
      trunks.setMatrixAt(idx, m4);
      for (var layer2 = 0; layer2 < 3; layer2++) {
        var ls = p.s * (1 - layer2 * 0.24);
        pos.set(p.x, groundY + (58 + layer2 * 44) * p.s, p.z);
        scl.set(ls, ls, ls);
        m4.compose(pos, q, scl);
        if (p.far) conesFar.setMatrixAt(farIdx++, m4);
        else conesNear.setMatrixAt(nearIdx++, m4);
      }
    });
    conesNear.count = nearIdx; conesFar.count = farIdx;
    g.add(trunks); g.add(conesNear); g.add(conesFar);
    // Árboles redondos entre los pinos (instanciados: 2 draw calls).
    var treeTrunks = new THREE.InstancedMesh(GEO.cylinder, MAT.trunk, 7);
    var treeBlobs = new THREE.InstancedMesh(GEO.sphereLow, MAT.leaf, 28);
    var blobIdx = 0;
    for (var t = 0; t < 7; t++) {
      var tx = -560 + t * 185 + r() * 60, tz = -150 - r() * 50, ts = 0.8 + r() * 0.5;
      m4.compose(pos.set(tx, -300 + 26 * ts, tz), q, scl.set(7 * ts, 54 * ts, 7 * ts));
      treeTrunks.setMatrixAt(t, m4);
      for (var b = 0; b < 4; b++) {
        m4.compose(
          pos.set(tx + (r() - 0.5) * 52 * ts, -300 + (74 + r() * 30) * ts, tz + (r() - 0.5) * 18),
          q, scl.set((34 + r() * 16) * ts, (28 + r() * 12) * ts, 26 * ts));
        treeBlobs.setMatrixAt(blobIdx++, m4);
      }
    }
    g.add(treeTrunks); g.add(treeBlobs);
    // Nubes volumétricas instanciadas (1 draw call) que derivan en grupo.
    var clouds = new THREE.Group();
    var puffXf = [];
    for (var c = 0; c < 7; c++) {
      var cx2 = -620 + r() * 1240, cy2 = 215 + r() * 150, cz2 = -330 - r() * 90;
      var n = 4 + Math.floor(r() * 3);
      for (var k = 0; k < n; k++) {
        puffXf.push([cx2 + (k - n / 2) * 34 + r() * 14, cy2 + (r() - 0.5) * 16,
          cz2 + (r() - 0.5) * 22, 36 + r() * 26, 22 + r() * 13, 26 + r() * 12]);
      }
    }
    var puffs = new THREE.InstancedMesh(GEO.sphereLow, MAT.cloud, puffXf.length);
    puffXf.forEach(function (pf, idx) {
      m4.compose(pos.set(pf[0], pf[1], pf[2]), q, scl.set(pf[3], pf[4], pf[5]));
      puffs.setMatrixAt(idx, m4);
    });
    clouds.add(puffs);
    g.add(clouds);
    g.userData.clouds = clouds;
    // Polen dorado flotando (puntos, sin asignaciones por frame).
    var pollenGeo = new THREE.BufferGeometry();
    var count = 130, arr = new Float32Array(count * 3);
    for (var pi = 0; pi < count; pi++) {
      arr[pi * 3] = -540 + r() * 1080;
      arr[pi * 3 + 1] = -320 + r() * 620;
      arr[pi * 3 + 2] = -70 + r() * 130;
    }
    pollenGeo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    var pollen = new THREE.Points(pollenGeo,
      new THREE.PointsMaterial({ color: 0xffe9a0, size: 3.4, transparent: true, opacity: 0.75, depthWrite: false }));
    g.add(pollen);
    g.userData.pollen = pollen;
    // Mariposas: dos alas que aletean en rutas suaves.
    var butterflies = new THREE.Group();
    [[0x4db8f7, -260, 60], [0xff9ecb, 210, 130], [0xffb347, -60, -60]].forEach(function (cfg, bi) {
      var bf = new THREE.Group();
      var wingMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(cfg[0]).convertSRGBToLinear(), side: THREE.DoubleSide, roughness: 0.6 });
      var wl = new THREE.Mesh(new THREE.CircleGeometry(13, 10), wingMat);
      wl.position.x = -11; wl.scale.set(1, 0.72, 1);
      var wr = wl.clone(); wr.position.x = 11;
      var bodyB = mesh(GEO.cylinder, MAT.black, 0, 0, 0, 1.8, 15, 1.8);
      bodyB.rotation.z = Math.PI / 2;
      bf.add(wl); bf.add(wr); bf.add(bodyB);
      bf.position.set(cfg[1], cfg[2], 26);
      bf.userData = { wl: wl, wr: wr, cx: cfg[1], cy: cfg[2], phase: bi * 2.1 };
      butterflies.add(bf);
    });
    g.add(butterflies);
    g.userData.butterflies = butterflies;
    return g;
  }

  /* ---------- Construcción de la escena del nivel ---------- */
  function buildScene(snap) {
    var world = snap.world;
    disposeScene();
    materials();
    scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbfeaff, 1700, 3000);
    // Luz cálida direccional + ambiente y rebote del suelo.
    var sun = new THREE.DirectionalLight(0xfff1d6, 1.05);
    sun.position.set(420, 520, 420);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -620; sun.shadow.camera.right = 620;
    sun.shadow.camera.top = 520; sun.shadow.camera.bottom = -460;
    sun.shadow.camera.near = 60; sun.shadow.camera.far = 1600;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(new THREE.HemisphereLight(0xbfeaff, 0x6a9a4a, 0.5));
    var bounce = new THREE.DirectionalLight(0xffe0b0, 0.28);
    bounce.position.set(-300, -160, 380);
    scene.add(bounce);

    var bg = backgroundMesh();
    scene.add(bg);

    dyn = {
      bg: bg, boxes: [], rocks: [], enemies: [], moving: [], stars: [],
      springs: [], checkpoints: [], fans: [], wheels: [], hazardStars: [], downdrafts: [],
      gate: null, button: null, house: null, trunk: null, pou: null, particles: null,
    };

    var woodSet = world.wood || [];
    (world.plats || []).forEach(function (p) {
      scene.add(platformMesh(p, woodSet.indexOf(p) !== -1));
    });
    (world.ceilings || []).forEach(function (c) {
      var m = texturedBox(c[2], c[3], 52, repeatMat(MAT.stone, c[2] / 90, c[3] / 90));
      m.position.set(X(c[0] + c[2] / 2), Y(c[1] + c[3] / 2), -26);
      scene.add(m);
    });
    (world.slopes || []).forEach(function (s) {
      // Rampa de hierba/tierra: prisma triangular con la misma
      // superficie jugable que la rampa 2D.
      var shape = new THREE.Shape();
      if (s.dir === 1) { shape.moveTo(0, 0); shape.lineTo(s.w, 0); shape.lineTo(s.w, s.h); }
      else { shape.moveTo(0, 0); shape.lineTo(s.w, 0); shape.lineTo(0, s.h); }
      shape.closePath();
      var geo = new THREE.ExtrudeGeometry(shape, { depth: 52, bevelEnabled: false });
      var m = new THREE.Mesh(geo, [MAT.dirt, MAT.grass]);
      m.castShadow = true; m.receiveShadow = true;
      m.position.set(X(s.x), Y(s.y + s.h), -52);
      scene.add(m);
    });
    // Muros de piedra en los bordes (la caja cerrada del original).
    [-21, W + 21].forEach(function (wx) {
      var wall = texturedBox(24, H, 56, repeatMat(MAT.stone, 1, 7));
      wall.position.set(X(wx), 0, -44);
      scene.add(wall);
    });
    // Pinchos 3D: base metálica con franja de aviso amarilla/
    // negra, remaches y puntas brillantes. Conos y puntas van
    // instanciados (2 draw calls); los tamaños alternan pero la
    // punta queda a la misma altura de siempre: la colisión del
    // nivel no cambia, solo se lee mejor el peligro.
    var spikeXf = [], rivetXf = [];
    (world.spikes || []).forEach(function (s) {
      var baseY = Y(s.y + s.h);
      var plate = texturedBox(s.w + 6, 4, 40, MAT.metalDark);
      plate.position.set(X(s.x + s.w / 2), baseY + 1, -12);
      plate.receiveShadow = true;
      scene.add(plate);
      var base = texturedBox(s.w, 8, 36, MAT.metal);
      base.position.set(X(s.x + s.w / 2), baseY + 6, -12);
      base.receiveShadow = true;
      scene.add(base);
      var stripe = mesh(GEO.box, repeatMat(MAT.hazard, Math.max(1, s.w / 30), 1),
        X(s.x + s.w / 2), baseY + 6, 7, s.w, 7, 2.5);
      scene.add(stripe);
      var nRiv = Math.max(2, Math.round(s.w / 26));
      for (var ri = 0; ri < nRiv; ri++) {
        rivetXf.push([X(s.x + (ri + 0.5) * (s.w / nRiv)), baseY + 6, 9]);
      }
      var n = Math.max(2, Math.round(s.w / 17));
      var tipY = baseY + s.h * 1.12 + 3.5; // misma punta que antes
      for (var i = 0; i < n; i++) {
        for (var row = 0; row < 2; row++) {
          var alto = (s.h + 7) * ((i + row) % 2 ? 0.86 : 1); // alternos
          var ancho = (i + row) % 2 ? 6.4 : 8.2;
          var px = X(s.x + (i + 0.5 + (row ? 0.28 : 0)) * (s.w / n));
          if (px > X(s.x + s.w - 4)) px = X(s.x + s.w - 4);
          spikeXf.push([px, tipY - alto / 2, -20 + row * 17, alto, ancho]);
        }
      }
    });
    if (spikeXf.length) {
      var spikes = new THREE.InstancedMesh(GEO.cone, MAT.metal, spikeXf.length);
      var tips = new THREE.InstancedMesh(GEO.cone, MAT.metalBright, spikeXf.length);
      var sm4 = new THREE.Matrix4(), sq = new THREE.Quaternion();
      spikeXf.forEach(function (sf, idx) {
        sm4.compose(new THREE.Vector3(sf[0], sf[1], sf[2]), sq,
          new THREE.Vector3(sf[4], sf[3], sf[4]));
        spikes.setMatrixAt(idx, sm4);
        // Punta brillante: el tercio superior, un poco más fino.
        var tipH = sf[3] * 0.36;
        sm4.compose(new THREE.Vector3(sf[0], sf[1] + sf[3] / 2 - tipH / 2, sf[2]), sq,
          new THREE.Vector3(sf[4] * 0.42, tipH, sf[4] * 0.42));
        tips.setMatrixAt(idx, sm4);
      });
      spikes.castShadow = true;
      spikes.receiveShadow = true;
      scene.add(spikes);
      scene.add(tips);
    }
    if (rivetXf.length) {
      var rivets = new THREE.InstancedMesh(GEO.sphereLow, MAT.metalDark, rivetXf.length);
      var rm42 = new THREE.Matrix4(), rq2 = new THREE.Quaternion();
      rivetXf.forEach(function (rf, idx) {
        rm42.compose(new THREE.Vector3(rf[0], rf[1], rf[2]), rq2,
          new THREE.Vector3(2.2, 2.2, 1.6));
        rivets.setMatrixAt(idx, rm42);
      });
      scene.add(rivets);
    }
    (world.planks || []).forEach(function (p) {
      var m = texturedBox(p.w, p.h, 30, repeatMat(MAT.wood, 1, p.h / 80));
      m.position.set(X(p.x + p.w / 2), Y(p.y + p.h / 2), -15);
      scene.add(m);
    });
    // Objetos dinámicos (se reposicionan cada frame desde el estado).
    (world.boxes || []).forEach(function (b) {
      var m = texturedBox(b.w, b.h, Math.min(b.w, 44), MAT.crate);
      scene.add(m);
      dyn.boxes.push(m);
    });
    (world.rocks || []).forEach(function (r) {
      var m = mesh(new THREE.IcosahedronGeometry(r.r, 0), MAT.rock, 0, 0, 0);
      m.castShadow = true; m.receiveShadow = true;
      scene.add(m);
      dyn.rocks.push(m);
    });
    (world.enemies || []).forEach(function (en) {
      var m = enemyMesh(en);
      scene.add(m);
      dyn.enemies.push(m);
    });
    (world.moving || []).forEach(function (mv) {
      var colors = { yellow: 0xffb400, blue: 0x2aa9f2, orange: 0xff7f2a };
      var mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(colors[mv.color] || 0xffb400).convertSRGBToLinear(), roughness: 0.5 });
      var g = new THREE.Group();
      var deck = texturedBox(mv.w, mv.h, 48, mat);
      g.add(deck);
      var deckTop = mesh(GEO.box, MAT.grass, 0, mv.h / 2 + 2, 0, mv.w, 5, 50);
      deckTop.receiveShadow = true;
      g.add(deckTop);
      [-mv.w / 2 + 12, mv.w / 2 - 12].forEach(function (dx) {
        var wheel = mesh(GEO.cylinder, MAT.metalDark, dx, -mv.h / 2 - 5, 16, 8, 6, 8);
        wheel.rotation.x = Math.PI / 2;
        g.add(wheel);
      });
      scene.add(g);
      dyn.moving.push(g);
    });
    (world.fans || []).forEach(function (f) {
      var m = fanMesh(f);
      scene.add(m);
      dyn.fans.push(m);
    });
    // Corrientes descendentes anti-vuelo (v2.3.1, Adulto): columna
    // azul translúcida con flechas hacia abajo animadas y rejilla
    // en el techo; la colisión/física vive en game.js.
    (world.downdrafts || []).forEach(function (d) {
      var g = new THREE.Group();
      var col = new THREE.Mesh(GEO.box, new THREE.MeshStandardMaterial({
        color: new THREE.Color(0x2aa9f2).convertSRGBToLinear(),
        transparent: true, opacity: 0.16, roughness: 0.4, depthWrite: false,
      }));
      col.scale.set(d.w, d.h, 34);
      col.position.set(X(d.x + d.w / 2), Y(d.y + d.h / 2), -14);
      g.add(col);
      var rejilla = texturedBox(d.w, 16, 40, MAT.metalDark);
      rejilla.position.set(X(d.x + d.w / 2), Y(d.y + 8), -14);
      g.add(rejilla);
      var flechas = [];
      for (var fx = d.x + 28; fx < d.x + d.w; fx += 52) {
        for (var fi = 0; fi < 3; fi++) {
          var flecha = mesh(GEO.cone, MAT.fanBlue, X(fx), Y(d.y + 60), 8, 13, 20, 5);
          flecha.rotation.z = Math.PI; // punta hacia abajo
          flecha.userData = { x: fx, phase: fi / 3, d: d };
          g.add(flecha);
          flechas.push(flecha);
        }
      }
      g.userData.flechas = flechas;
      scene.add(g);
      dyn.downdrafts.push(g);
    });
    (world.wheels || []).forEach(function (w) {
      var g = new THREE.Group();
      var rim = mesh(new THREE.TorusGeometry(w.r, 7, 10, 36), MAT.wood, 0, 0, -16);
      rim.castShadow = true;
      g.add(rim);
      var rimMetal = mesh(new THREE.TorusGeometry(w.r + 6, 2.6, 8, 36), MAT.metalDark, 0, 0, -16);
      g.add(rimMetal);
      var rotor = new THREE.Group();
      for (var i = 0; i < 4; i++) {
        var spoke = mesh(GEO.box, MAT.wood, 0, 0, -16, w.r * 2 - 8, 7, 7);
        spoke.rotation.z = i * Math.PI / 4;
        rotor.add(spoke);
      }
      var plank = texturedBox(w.len, 13, 40, MAT.wood);
      plank.position.z = -6;
      rotor.add(plank);
      [-w.len / 2 + 9, w.len / 2 - 9].forEach(function (dx) {
        var cap = mesh(GEO.box, repeatMat(MAT.hazard, 1, 1), dx, 0, 15, 18, 13.5, 3);
        rotor.add(cap);
        var bolt = mesh(GEO.sphereLow, MAT.metalDark, dx, 0, 18, 3, 3, 2);
        rotor.add(bolt);
      });
      g.add(rotor);
      var hub = mesh(GEO.sphereLow, MAT.danger, 0, 0, -4, 10, 10, 8);
      g.add(hub);
      g.position.set(X(w.cx), Y(w.cy), 0);
      g.userData.rotor = rotor;
      scene.add(g);
      dyn.wheels.push(g);
    });
    (world.hazardStars || []).forEach(function (hs) {
      var g = new THREE.Group();
      var core = mesh(GEO.sphere, hs.color === 'white' ? MAT.white : std2(0x9c6a33), 0, 0, 0, hs.r, hs.r, hs.r * 0.8);
      core.castShadow = true;
      g.add(core);
      var ring = mesh(new THREE.TorusGeometry(hs.r * 0.92, 2.6, 8, 28), MAT.danger, 0, 0, hs.r * 0.55);
      g.add(ring);
      var eye = mesh(GEO.sphereLow, MAT.danger, 0, 0, hs.r * 0.72, hs.r * 0.34, hs.r * 0.34, hs.r * 0.2);
      g.add(eye);
      g.userData.ring = ring;
      for (var i = 0; i < 10; i++) {
        var a = i * Math.PI / 5;
        var largo = i % 2 ? 11 : 15;
        var spike = mesh(GEO.cone, hs.color === 'white' ? MAT.metal : std2(0x6b4423),
          Math.cos(a) * (hs.r + largo / 2 - 2), Math.sin(a) * (hs.r + largo / 2 - 2), 0, 5, largo, 5);
        spike.rotation.z = a - Math.PI / 2;
        spike.castShadow = true;
        g.add(spike);
        var tip = mesh(GEO.cone, MAT.metalBright,
          Math.cos(a) * (hs.r + largo - 4), Math.sin(a) * (hs.r + largo - 4), 0, 2.1, 6, 2.1);
        tip.rotation.z = a - Math.PI / 2;
        g.add(tip);
      }
      g.position.set(X(hs.x), Y(hs.y), 6);
      scene.add(g);
      dyn.hazardStars.push(g);
    });
    (world.springs || []).forEach(function (sp) {
      var g = new THREE.Group();
      var base = texturedBox(sp.w, 7, 34, MAT.springBase);
      base.position.y = 3;
      g.add(base);
      var coil = new THREE.Group();
      for (var i = 0; i < 3; i++) {
        var ring = mesh(new THREE.TorusGeometry(sp.w * 0.3, 3, 8, 20), MAT.metal, 0, 8 + i * 5, 0);
        ring.rotation.x = Math.PI / 2;
        coil.add(ring);
      }
      g.add(coil);
      var top = texturedBox(sp.w, 7, 36, MAT.springTop);
      top.position.y = sp.h - 2;
      g.add(top);
      g.position.set(X(sp.x + sp.w / 2), Y(sp.y + sp.h), -8);
      g.userData = { coil: coil, top: top, h: sp.h };
      scene.add(g);
      dyn.springs.push(g);
    });
    (world.stars || []).forEach(function () {
      var m = starMesh(17);
      scene.add(m);
      dyn.stars.push(m);
    });
    (world.checkpoints || []).forEach(function (cp) {
      var g = new THREE.Group();
      var pole = mesh(GEO.cylinder, MAT.wood, 0, cp.h / 2, 0, 3, cp.h, 3);
      pole.castShadow = true;
      g.add(pole);
      var flagMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0xb9c4cc).convertSRGBToLinear(), side: THREE.DoubleSide, roughness: 0.7 });
      var flagShape = new THREE.Shape();
      flagShape.moveTo(0, 0); flagShape.lineTo(30, -8); flagShape.lineTo(0, -17); flagShape.closePath();
      var flag = new THREE.Mesh(new THREE.ExtrudeGeometry(flagShape, { depth: 2, bevelEnabled: false }), flagMat);
      flag.position.set(2, cp.h - 2, 0);
      g.add(flag);
      g.position.set(X(cp.x + cp.w / 2), Y(cp.baseY || (cp.y + cp.h)), -4);
      g.userData.flagMat = flagMat;
      g.userData.flag = flag;
      scene.add(g);
      dyn.checkpoints.push(g);
    });
    if (world.button) {
      dyn.button = buttonMesh(world.button);
      scene.add(dyn.button);
    }
    if (world.trunk) {
      dyn.trunk = trunkMesh(world.trunk);
      scene.add(dyn.trunk);
    }
    if (world.house) {
      dyn.house = houseMesh(world.house);
      scene.add(dyn.house);
    }
    if (world.gate) {
      dyn.gate = gateMesh(world.gate);
      scene.add(dyn.gate);
    }
    // Hierba en primer plano (instanciada, esquinas inferiores).
    var bladeGeo = new THREE.ConeGeometry(4.5, 46, 6);
    var blades = new THREE.InstancedMesh(bladeGeo, MAT.leaf, 90);
    var r2 = rng(60606);
    var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (var bi = 0; bi < 90; bi++) {
      var side = bi % 2 ? 1 : -1;
      var bx = side * (430 + r2() * 95);
      e.set((r2() - 0.5) * 0.35, 0, (r2() - 0.5) * 0.5);
      q.setFromEuler(e);
      m4.compose(new THREE.Vector3(bx, -352 + r2() * 26, 58 + r2() * 30), q,
        new THREE.Vector3(1, 0.7 + r2() * 0.9, 1));
      blades.setMatrixAt(bi, m4);
    }
    scene.add(blades);
    // Partículas del juego (polvo/burbujas) como puntos reutilizados.
    var pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(90 * 3), 3));
    var points = new THREE.Points(pGeo,
      new THREE.PointsMaterial({ color: 0xe8f7ff, size: 6, transparent: true, opacity: 0.85, depthWrite: false }));
    points.frustumCulled = false;
    scene.add(points);
    dyn.particles = points;
    dyn.pou = pouMesh();
    scene.add(dyn.pou);
    builtFor = world;
    builtKey = snap.level + ':' + snap.mode + ':' + (snap.screen || 0);
  }

  function disposeScene() {
    if (!scene) return;
    scene.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        (Array.isArray(o.material) ? o.material : [o.material]).forEach(function (m) {
          if (m.map && TEX && Object.keys(TEX).every(function (k) { return TEX[k] !== m.map; })) m.map.dispose();
          m.dispose();
        });
      }
    });
    scene = null;
    dyn = null;
    builtFor = null;
    builtKey = '';
  }

  function dispose() {
    disposeScene();
    if (renderer) {
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
      renderer = null;
    }
    if (wrap) wrap.classList.add('hidden');
    lastW = lastH = 0;
  }

  function initRenderer() {
    wrap = document.getElementById('regreso3d-wrap');
    if (!wrap || typeof THREE === 'undefined') return false;
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    wrap.appendChild(renderer.domElement);
    camera = new THREE.PerspectiveCamera(38, 16 / 9, 10, 2400);
    return true;
  }

  function resize() {
    var w = wrap.clientWidth || window.innerWidth;
    var h = wrap.clientHeight || window.innerHeight;
    if (w === lastW && h === lastH) return;
    lastW = w; lastH = h;
    renderer.setSize(w, h);
    var aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    // Encuadre: se ve todo el mundo 960x720 con un poco de aire y
    // fondo a los lados en pantallas anchas (sin franjas negras).
    var needH = 758, needW = 1010;
    var visH = Math.max(needH, needW / aspect);
    var dist = visH / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    camera.position.set(0, 96, dist);
    camera.lookAt(0, -6, 0);
    camera.userData.dist = dist;
    camera.updateProjectionMatrix();
  }

  /* ---------- Sincronización por frame (sin asignaciones) ---------- */
  var tmpV = null;
  function sync(snap) {
    var world = snap.world, player = snap.player, t = snap.elapsed;
    var reduced = snap.reducedMotion;
    var dt = dyn.lastSyncT === undefined ? 1 / 60 : t - dyn.lastSyncT;
    if (!(dt > 0) || dt > 0.25) dt = 1 / 60;
    dyn.lastSyncT = t;
    (world.boxes || []).forEach(function (b, i) {
      var m = dyn.boxes[i];
      if (m) m.position.set(X(b.x + b.w / 2), Y(b.y + b.h / 2), -4);
    });
    (world.rocks || []).forEach(function (r, i) {
      var m = dyn.rocks[i];
      if (m) {
        m.position.set(X(r.x), Y(r.y), -2);
        m.rotation.z = -r.x / Math.max(1, r.r);
        m.rotation.x = 0.4;
      }
    });
    (world.enemies || []).forEach(function (en, i) {
      var m = dyn.enemies[i];
      if (!m) return;
      // Escala 22: las pezuñas (y local -1,22) quedan justo en la
      // base de su hitbox de 40px de alto.
      m.position.set(X(en.x + en.w / 2), Y(en.y + en.h / 2) + (en.kind === 'jefe' ? 2 : 7), 2);
      var dir = en.face ? (en.face >= 0 ? 1 : -1)
        : (Math.cos(t * en.speed + (en.phase || 0)) >= 0 ? 1 : -1);
      m.rotation.y = dir > 0 ? 0 : Math.PI;
      var mu = m.userData;
      if (mu._prevX === undefined) { mu._prevX = en.x; mu._gait = en.phase || 0; }
      mu._gait += Math.abs(en.x - mu._prevX) * 0.11;
      mu._prevX = en.x;
      var cerca = player && Math.abs((player.x + player.w / 2) - (en.x + en.w / 2)) < 170
        && Math.abs((player.y + player.h / 2) - (en.y + en.h / 2)) < 90;
      if (mu.wings) mu.wings.forEach(function (w) {
        w.pivot.rotation.z = w.sx * (reduced ? 0.3 : Math.sin(t * 18 + (en.phase || 0)) * 0.65);
      });
      if (en.kind === 'pinchos' && mu.inner) mu.inner.rotation.z = reduced ? 0 : -en.x / 26;
      window.Personajes3D.animar(m, t, {
        walk: en.kind === 'volador' ? 0 : 1, phase: en.phase || 0, gaitPhase: mu._gait,
        armsUp: en.kind === 'saltador', scary: en.kind === 'jefe' || en.kind === 'perseguidor',
        reducedMotion: reduced, origenCentro: true,
        reaccion: cerca ? 'enojo' : null,
        lookX: cerca && player ? ((player.x > en.x) === (dir > 0) ? 0.035 : -0.035) : 0,
      });
    });
    (world.moving || []).forEach(function (mv, i) {
      var m = dyn.moving[i];
      if (m) m.position.set(X(mv.x + mv.w / 2), Y(mv.y + mv.h / 2), -24);
    });
    (world.stars || []).forEach(function (st, i) {
      var m = dyn.stars[i];
      if (!m) return;
      m.visible = !st.taken;
      m.position.set(X(st.x + 12), Y(st.y + 12) + (reduced ? 0 : Math.sin(t * 2.4 + i * 2) * 4), 10);
      m.userData.star.rotation.y = reduced ? 0.4 : t * 2.2 + i;
    });
    (world.springs || []).forEach(function (sp, i) {
      var m = dyn.springs[i];
      if (!m) return;
      var squash = 1 - Math.min(0.55, Math.abs(sp.anim || 0) * 0.55);
      m.userData.coil.scale.y = squash;
      m.userData.top.position.y = (m.userData.h - 2) * squash + 3;
    });
    (world.checkpoints || []).forEach(function (cp, i) {
      var m = dyn.checkpoints[i];
      if (!m) return;
      m.userData.flagMat.color.set(cp.active ? 0x3d9e4d : 0xb9c4cc).convertSRGBToLinear();
      // La bandera ondea (secundario) y más fuerte si está activa.
      if (m.userData.flag) {
        m.userData.flag.rotation.y = reduced ? 0
          : Math.sin(t * (cp.active ? 7 : 4) + i * 1.9) * (cp.active ? 0.42 : 0.26);
      }
    });
    if (dyn.trunk) {
      // Hojas del tronco meciéndose y letrero balanceándose.
      dyn.trunk.userData.leaves.rotation.z = reduced ? 0 : Math.sin(t * 1.9) * 0.045;
      dyn.trunk.userData.sign.position.y = dyn.trunk.userData.baseSignY +
        (reduced ? 0 : Math.sin(t * 2.3) * 2.4);
      dyn.trunk.userData.sign.rotation.z = reduced ? 0 : Math.sin(t * 1.7) * 0.03;
    }
    dyn.downdrafts.forEach(function (g) {
      g.userData.flechas.forEach(function (flecha) {
        var d = flecha.userData.d;
        var ph = reduced ? flecha.userData.phase
          : (t * 0.5 + flecha.userData.phase) % 1;
        flecha.position.y = Y(d.y + 36 + ph * Math.max(40, d.h - 70));
        flecha.material = MAT.fanBlue;
      });
    });
    dyn.fans.forEach(function (f) {
      f.userData.blades.rotation.z = reduced ? 0.6 : -t * 9;
      if (f.userData.chevrons) {
        f.userData.chevrons.children.forEach(function (chev) {
          var ph = reduced ? chev.userData.phase : (t * 0.55 + chev.userData.phase) % 1;
          chev.position.y = 12 + ph * 175;
          chev.material.opacity = 0.55 * (1 - ph);
          var cs = 0.75 + ph * 0.6;
          chev.scale.set(13 * cs, 16, 4);
        });
      }
    });
    (world.wheels || []).forEach(function (w, i) {
      var m = dyn.wheels[i];
      if (m) m.userData.rotor.rotation.z = -w.angle;
    });
    dyn.hazardStars.forEach(function (hs, i) {
      hs.rotation.z = reduced ? 0 : t * 0.9 + i * 1.7;
      var pulso = reduced ? 1 : 1 + Math.sin(t * 4.2 + i * 1.7) * 0.045;
      hs.scale.setScalar(pulso);
    });
    if (dyn.button && world.button) {
      var pressed = world.button.pressed;
      dyn.button.userData.dome.scale.y = pressed ? 6.5 : 13;
      dyn.button.userData.dome.position.y = dyn.button.userData.domeY - (pressed ? 4 : 0);
    }
    if (dyn.gate && world.gate) {
      // La compuerta sube según openT (la lógica sigue en game.js).
      dyn.gate.userData.bars.position.y = (world.gate.openT || 0) * 62;
    }
    if (dyn.house && dyn.house.userData.smoke) {
      dyn.house.userData.smoke.children.forEach(function (puff) {
        var ph = reduced ? puff.userData.phase : (t * 0.16 + puff.userData.phase) % 1;
        puff.position.set(Math.sin(ph * 9) * 7 + ph * 16, ph * 62, 0);
        var s = 7 + ph * 15;
        puff.scale.set(s, s * 0.82, s);
        puff.material.opacity = 0.55 * (1 - ph);
      });
    }
    // Fondo vivo: nubes, polen y mariposas.
    var bg = dyn.bg;
    if (bg) {
      if (!reduced) {
        bg.userData.clouds.position.x = ((t * 3.2) % 240) - 120;
      }
      bg.userData.pollen.position.y = reduced ? 0 : Math.sin(t * 0.5) * 9;
      bg.userData.pollen.position.x = reduced ? 0 : Math.sin(t * 0.23) * 14;
      bg.userData.butterflies.children.forEach(function (bf) {
        var u = bf.userData;
        var flap = reduced ? 0.5 : Math.sin(t * 16 + u.phase) * 0.95;
        u.wl.rotation.y = flap; u.wr.rotation.y = -flap;
        if (!reduced) {
          bf.position.x = u.cx + Math.sin(t * 0.42 + u.phase) * 72;
          bf.position.y = u.cy + Math.sin(t * 1.15 + u.phase * 2) * 26;
          bf.rotation.z = Math.cos(t * 0.42 + u.phase) * 0.35;
        }
      });
    }
    // Partículas del juego.
    if (dyn.particles) {
      var attr = dyn.particles.geometry.getAttribute('position');
      var arr = attr.array;
      var list = snap.particles || [];
      for (var i = 0; i < 90; i++) {
        var q = list[i];
        if (q && q.life > 0) {
          arr[i * 3] = X(q.x); arr[i * 3 + 1] = Y(q.y); arr[i * 3 + 2] = 22;
        } else {
          arr[i * 3] = 0; arr[i * 3 + 1] = -2000; arr[i * 3 + 2] = 0;
        }
      }
      attr.needsUpdate = true;
    }
    // Pou: posición exacta de su hitbox, squash & stretch visual.
    var pou = dyn.pou;
    if (pou && player) {
      var cx = player.x + player.w / 2, cy = player.y + player.h / 2;
      pou.position.set(X(cx), Y(cy), 16);
      var squash = snap.squashT || 0;
      var walking = player.ground && Math.abs(player.vx) > 24 && !snap.floatMode;
      var stretch = 0;
      if (!player.ground && !snap.floatMode) {
        stretch = Math.max(-0.16, Math.min(0.2, -player.vy / 3200));
      }
      var deflate = snap.deflateT > 0 ? Math.min(1, snap.deflateT / 0.35) : 0;
      var breathe = reduced ? 0 : Math.sin(t * 3.1) * 0.012;
      // Proporciones de la referencia: la escala anterior (20x26)
      // estrechaba a Pou y enterraba los pies 4px bajo el suelo.
      // Ahora es más ancho (ojos enormes pegados se leen igual que
      // la imagen), la altura total sigue siendo la del hitbox y
      // los pies quedan apoyados justo en su base; el desborde
      // lateral es ~2px por lado, sin mentir la colisión.
      var sx = (player.w / 2) * 1.1 * (1 + squash * 0.22 - stretch * 0.55 + deflate * 0.55 + breathe);
      var sy = (player.h / 2) * 0.926 * (1 - squash * 0.26 + stretch - deflate * 0.72 - breathe);
      pou.scale.set(Math.max(6, sx), Math.max(5, sy), Math.min(player.w, player.h) * 0.5);
      // Ancla: pies (y local -1,16) en la base; flotando manda el
      // cuerpo (-0,98). Se suaviza para que inflarse no dé un salto.
      var anchorMeta = snap.floatMode ? 0.98 : 1.16;
      if (dyn.pouAnchor === undefined) dyn.pouAnchor = anchorMeta;
      dyn.pouAnchor += (anchorMeta - dyn.pouAnchor) * (1 - Math.exp(-dt * 8));
      pou.position.y += dyn.pouAnchor * sy - player.h / 2;
      pou.rotation.z = snap.celebrating
        ? Math.sin(t * 9) * 0.35
        : Math.max(-0.14, Math.min(0.14, player.vx / 2400)) * (snap.floatMode ? 1.6 : 1);
      // Giro suave hacia donde camina: se ve la zancada y los
      // brazos en contramarcha sin perder los ojos de la referencia.
      var rotMeta = (player.face || 1) * (walking ? 0.62 : snap.floatMode ? 0.3 : 0.18);
      if (dyn.pouRotY === undefined) dyn.pouRotY = rotMeta;
      dyn.pouRotY += (rotMeta - dyn.pouRotY) * (1 - Math.exp(-dt * 7));
      pou.rotation.y = dyn.pouRotY;
      if (walking && !reduced) {
        if (dyn.gaitPhase === undefined) dyn.gaitPhase = snap.walkPhase || 0;
        dyn.gaitPhase += dt * (5 + Math.abs(player.vx) * 0.03);
      }
      var u = pou.userData;
      // Movimiento vivo de la biblia: brazos/pies en contramarcha,
      // parpadeo, respiración, mirada y boca al apretarse.
      window.Personajes3D.animar(pou, t, {
        walk: walking ? (Math.abs(player.vx) > 260 ? 2 : 1) : 0,
        phase: 0,
        gaitPhase: dyn.gaitPhase || 0,
        reducedMotion: reduced,
        origenCentro: true,
        float: !!snap.floatMode,
        hideFeet: false, // inflado: piecitos colgando como la imagen
        inflado: snap.floatMode ? 1 : 0,
        squash: squash * 0.06 + deflate * 0.1 - stretch * 0.35,
        reaccion: snap.celebrating ? 'alegria'
          : (snap.trauma || 0) > 0.45 || deflate > 0.55 ? 'susto' : null,
        mouthOpen: !!snap.floatMode || snap.celebrating, // boca en D al inflarse
        lookX: Math.max(-0.07, Math.min(0.07, player.vx / 2600)),
        lookY: Math.max(-0.06, Math.min(0.06, -player.vy / 5200)),
      });
      u.bubbles.visible = !!snap.floatMode;
      if (snap.floatMode && !reduced) {
        u.bubbles.children.forEach(function (b) {
          b.position.y = -1.15 - ((t * 0.55 + b.userData.phase) % 1) * 0.85;
        });
      }
    }
    // Sacudida de pantalla por trauma (solo cámara, nunca colisión).
    if (camera && camera.userData.dist) {
      var trauma = snap.trauma || 0;
      var sh = trauma * trauma * 13;
      camera.position.x = sh ? Math.sin(t * 47) * sh : 0;
      camera.position.y = 96 + (sh ? Math.cos(t * 39) * sh * 0.7 : 0);
      // Parallax suave según la posición de Pou (sin mareo).
      if (player && !reduced) {
        camera.position.x += (player.x + player.w / 2 - W / 2) * 0.018;
      }
      if (!tmpV) tmpV = new THREE.Vector3();
      tmpV.set(camera.position.x * 0.55, -6, 0);
      camera.lookAt(tmpV);
    }
  }

  /* ---------- Entrada principal ---------- */
  function render(snap) {
    if (!enabled || failed || !snap || !snap.world || !snap.player) return false;
    if (typeof THREE === 'undefined') { failed = true; return false; }
    try {
      if (!renderer && !initRenderer()) { failed = true; return false; }
      wrap.classList.remove('hidden');
      resize();
      if (builtFor !== snap.world || builtKey !== snap.level + ':' + snap.mode + ':' + (snap.screen || 0)) {
        buildScene(snap);
        // Precompila shaders/materiales al entrar al nivel (r128:
        // renderer.compile; compileAsync llegó en r158) para que el
        // primer frame jugable no dé un tirón.
        if (renderer.compile) { renderer.compile(scene, camera); compiledScenes++; }
      }
      sync(snap);
      renderer.render(scene, camera);
      return true;
    } catch (err) {
      // Cualquier fallo de WebGL cae al Canvas 2D de siempre.
      failed = true;
      dispose();
      return false;
    }
  }

  function diagnostics() {
    if (!renderer || !renderer.info) return null;
    var info = renderer.info;
    return {
      calls: info.render.calls, triangles: info.render.triangles,
      points: info.render.points, lines: info.render.lines,
      geometries: info.memory.geometries, textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      pixelRatio: renderer.getPixelRatio ? renderer.getPixelRatio() : null,
      compiled: compiledScenes,
    };
  }

  window.Regreso3D = {
    render: render,
    dispose: dispose,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    describeLevel: describeLevel,
    diagnostics: diagnostics,
    get active() { return !!renderer && !failed; },
    get builtLevel() { return builtKey; },
  };
  // Hooks para pruebas (no afectan al juego).
  window.REGRESO3D_TEST = {
    describeLevel: describeLevel,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    render: render,
    dispose: dispose,
    diagnostics: diagnostics,
    get failed() { return failed; },
    get active() { return !!renderer && !failed; },
  };
})();
