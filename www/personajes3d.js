/* ============================================================
   Personajes 3D — biblia visual compartida por ambos juegos.
   Identidad bloqueada por la referencia que compartió Edgar
   (Pou 3D): cuerpo gota/papa más ancho abajo, color durazno,
   ojos ENORMES redondos pegados con borde negro, pupilas
   negras grandes con brillos, boca pequeña en línea, bracitos
   y piecitos cortos del mismo color, acabado mate suave.
   Cada personaje deriva de ese estilo con diseño y color
   propio inconfundible (enfoque Liz Videos: identidad fija
   por personaje + movimiento real, aquí procedural en
   Three.js: caminar con balanceo de brazos/pies en
   contramarcha, parpadeo, respiración, mirada y reacciones).
   Sin luces dinámicas extra ni texturas: geometrías ligeras
   compartidas y materiales cacheados por color.
   ============================================================ */
(function () {
  'use strict';

  var BIBLIA = {
    pou: {
      nombre: 'Pou', color: 0xeb9f66, panza: null, mejillas: false,
      rasgos: 'Durazno exacto de la referencia, ojos enormes pegados, boca en línea y bracito levantado saludando; inflado (flotando) se redondea, abre la boca grande marrón rojiza en forma de D y levanta los brazos, como la imagen nueva de Edgar.',
      movimiento: 'Camina con brazos y pies en contramarcha, parpadea, respira, mira hacia donde va y abre la boca al apretarse.',
    },
    bou: {
      nombre: 'Bou', color: 0xd98e52, panza: 0xf7e3c2, mejillas: true, brote: true,
      rasgos: 'Caramelo más oscuro que Pou, panza crema, mejillas y un brotecito verde en la punta.',
      movimiento: 'Salta de contento de día; de noche muta: ojos rojos, dientes y patas de araña articuladas.',
    },
    poulina: {
      nombre: 'Poulina', color: 0xf0a4c0, panza: 0xfff0f4, mejillas: true, mono: true, pestanas: true,
      rasgos: 'Rosa pastel, moño magenta grande, pestañas y mejillas marcadas.',
      movimiento: 'Saltitos con balanceo del moño y parpadeo coqueto; araña en el final secreto.',
    },
    poucito: {
      nombre: 'Poucito de la Torre', color: 0x86627c, panza: null, ojosRojos: true, cejas: true,
      rasgos: 'Ciruela grisáceo (cada uno con su tono de la paleta de la Torre), ojos rojos brillantes y cejas enojadas.',
      movimiento: 'Persigue saltando con brazos alzados y mirada fija en el jugador.',
    },
    jefe: {
      nombre: 'Pou gigante (jefe)', color: 0x77482f, panza: 0xc9a17e, ojosRojos: true, cuernos: true, dientes: true,
      rasgos: 'Marrón oscuro enorme, cuernos cortos, dientes y ojos rojos brillantes.',
      movimiento: 'Avanza pesado con balanceo lento de brazos y respiración profunda.',
    },
    jabali: {
      nombre: 'Jabalí naranja', color: 0xe86f0e, oscuro: 0xc25408, manchas: 0xb34d08,
      rasgos: 'Naranja con hocico, colmillos blancos, orejas puntiagudas, manchas y cola rizada.',
      movimiento: 'Trota con las cuatro patas en diagonal y rebote del cuerpo.',
    },
    popo: {
      nombre: 'Popó secreta', color: 0x7a4a26,
      rasgos: 'Marrón en espiral de tres pisos con carita sonriente.',
      movimiento: 'Gira y flota suave para que se note que es coleccionable.',
    },
  };
  /* Paleta de los 8 Poucitos: cada uno con su tono propio. */
  var PALETA_POUCITOS = [0x9a7b8f, 0x7b8f9a, 0x8f9a7b, 0xa88a6a, 0x7b7ba8, 0xa87b7b, 0x6a9a8f, 0x9a8a5a];

  var geoCache = {};
  function geo(THREE, key, make) {
    if (!geoCache[key]) geoCache[key] = make();
    return geoCache[key];
  }

  function crear(THREE, id, opts) {
    opts = opts || {};
    var spec = BIBLIA[id] || BIBLIA.pou;
    var matCache = {};
    function mat(color, rough) {
      var key = color + ':' + (rough || 0.75);
      if (!matCache[key]) {
        matCache[key] = opts.mat
          ? opts.mat(color, rough)
          : new THREE.MeshStandardMaterial({ color: color, roughness: rough || 0.75 });
      }
      return matCache[key];
    }
    function mesh(g, material, x, y, z, sx, sy, sz, parent) {
      var m = new THREE.Mesh(g, material);
      m.position.set(x, y, z);
      if (sx !== undefined) m.scale.set(sx, sy, sz);
      m.castShadow = true;
      (parent || inner).add(m);
      return m;
    }
    var sphere = geo(THREE, 'esfera', function () { return new THREE.SphereGeometry(1, 22, 16); });
    var sphereLow = geo(THREE, 'esfera-baja', function () { return new THREE.SphereGeometry(1, 14, 10); });
    var cone = geo(THREE, 'cono', function () { return new THREE.ConeGeometry(1, 1, 12); });
    var cyl = geo(THREE, 'cilindro', function () { return new THREE.CylinderGeometry(1, 1, 1, 12); });

    var outer = new THREE.Group();
    var inner = new THREE.Group();
    outer.add(inner);
    if (opts.origen !== 'centro') inner.position.y = 1.08; // origen en la base
    var color = opts.color !== undefined ? opts.color : spec.color;
    var piel = mat(color, 0.72);
    var parts = { id: id, spec: spec };

    if (id === 'jabali') {
      var cuerpo = mesh(sphere, piel, 0, 0.05, 0, 1.05, 0.82, 0.74);
      parts.body = cuerpo;
      mesh(sphere, mat(0xffc9a0), 0.05, -0.32, 0.34, 0.74, 0.5, 0.46); // panza
      var hocico = mesh(cyl, mat(spec.oscuro), 0.98, -0.12, 0.12, 0.34, 0.46, 0.34);
      hocico.rotation.z = Math.PI / 2;
      [-0.15, 0.15].forEach(function (dz) {
        mesh(sphereLow, mat(0x1a1210, 0.4), 1.2, -0.12, 0.12 + dz, 0.085, 0.085, 0.085);
      });
      parts.eyes = [];
      parts.ears = [];
      [-1, 1].forEach(function (sx) {
        var orejaPivote = new THREE.Group();
        orejaPivote.position.set(0.3, 0.58, sx * 0.34);
        inner.add(orejaPivote);
        var oreja = mesh(cone, mat(spec.oscuro), 0, 0.24, 0, 0.26, 0.55, 0.18, orejaPivote);
        oreja.rotation.z = -0.35;
        parts.ears.push({ group: orejaPivote, sx: sx });
        var ojo = new THREE.Group(); ojo.position.set(0.66, 0.3, sx * 0.44); inner.add(ojo);
        var blanco = mesh(sphere, mat(0xffffff, 0.35), 0, 0, 0, 0.17, 0.2, 0.1, ojo);
        var pupila = mesh(sphereLow, mat(0x1a1210, 0.35), 0.08, 0.02, sx * 0.06, 0.085, 0.11, 0.05, ojo);
        mesh(sphereLow, mat(0xffffff, 0.3), 0.12, 0.08, sx * 0.1, 0.03, 0.03, 0.02, ojo);
        parts.eyes.push({ group: ojo, white: blanco, pupil: pupila, baseX: 0.08, baseY: 0.02 });
        var colmillo = mesh(cone, mat(0xfff6dd, 0.4), 0.86, -0.48, sx * 0.3, 0.11, 0.44, 0.11);
        colmillo.rotation.z = -0.45;
      });
      [[-0.55, 0.35], [0.05, 0.55], [-0.15, -0.2], [0.45, 0.2]].forEach(function (p) {
        mesh(sphereLow, mat(spec.manchas), p[0], 0.45 + p[1] * 0.4, 0.62, 0.2, 0.13, 0.07);
      });
      parts.legs = [];
      [[-0.58, 0.38], [0.58, 0.38], [-0.58, -0.38], [0.58, -0.38]].forEach(function (p) {
        var cadera = new THREE.Group();
        cadera.position.set(p[0], -0.55, p[1]);
        inner.add(cadera);
        mesh(cyl, mat(spec.oscuro), 0, -0.15, 0, 0.17, 0.32, 0.17, cadera); // muslo
        var rodilla = new THREE.Group();
        rodilla.position.set(0, -0.3, 0);
        cadera.add(rodilla);
        mesh(cyl, mat(spec.oscuro), 0, -0.13, 0, 0.13, 0.28, 0.13, rodilla); // espinilla
        mesh(sphereLow, mat(0x5a3418), 0.04, -0.27, 0, 0.19, 0.1, 0.19, rodilla); // pezuña
        parts.legs.push({ hip: cadera, knee: rodilla, front: p[0] > 0 });
      });
      var colaPivote = new THREE.Group();
      colaPivote.position.set(-1.02, 0.18, 0);
      inner.add(colaPivote);
      var cola = mesh(geo(THREE, 'cola', function () { return new THREE.TorusGeometry(0.26, 0.08, 8, 16); }),
        mat(spec.oscuro), -0.1, 0.05, 0, 1, 1, 1, colaPivote);
      cola.rotation.y = Math.PI / 2;
      parts.tail = colaPivote;
      parts.inner = inner;
      outer.userData = parts;
      return outer;
    }

    if (id === 'popo') {
      [[0.62, -0.72], [0.48, -0.32], [0.32, 0.04], [0.16, 0.34]].forEach(function (p) {
        mesh(sphere, piel, 0, p[1], 0, p[0], p[0] * 0.74, p[0]);
      });
      parts.eyes = [];
      [-1, 1].forEach(function (sx) {
        var ojo = new THREE.Group(); ojo.position.set(sx * 0.2, -0.28, 0.42); inner.add(ojo);
        var blanco = mesh(sphere, mat(0xffffff, 0.35), 0, 0, 0, 0.11, 0.13, 0.06, ojo);
        var pupila = mesh(sphereLow, mat(0x1a1210, 0.35), 0, 0, 0.05, 0.055, 0.07, 0.03, ojo);
        parts.eyes.push({ group: ojo, white: blanco, pupil: pupila, baseX: 0, baseY: 0 });
      });
      var sonrisa = mesh(geo(THREE, 'sonrisa', function () { return new THREE.TorusGeometry(0.16, 0.035, 8, 16, Math.PI); }),
        mat(0x3a2410), 0, -0.48, 0.46);
      sonrisa.rotation.z = Math.PI;
      parts.inner = inner;
      outer.userData = parts;
      return outer;
    }

    /* --- Familia Pou: cuerpo gota de la referencia --- */
    var bodyGeo = geo(THREE, 'cuerpo-gota', function () {
      var profile = [[0.01, -0.95], [0.52, -0.9], [0.84, -0.7], [0.98, -0.34], [0.95, 0.06],
        [0.8, 0.42], [0.56, 0.72], [0.28, 0.92], [0.01, 1]];
      var pts = profile.map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      return new THREE.LatheGeometry(pts, 26);
    });
    var body = mesh(bodyGeo, piel, 0, 0, 0, 1, 1, 0.9);
    parts.body = body;
    if (spec.panza) {
      parts.belly = mesh(sphere, mat(spec.panza, 0.8), 0, -0.44, 0.52, 0.56, 0.48, 0.4);
    }
    parts.cheeks = [];
    if (spec.mejillas) {
      [-1, 1].forEach(function (sx) {
        parts.cheeks.push(mesh(sphereLow, mat(0xf2a0a0, 0.85), sx * 0.64, -0.12, 0.72, 0.18, 0.11, 0.08));
      });
    }
    /* Ojos ENORMES pegados con borde negro, como la imagen. */
    parts.eyes = [];
    [-1, 1].forEach(function (sx) {
      var ojo = new THREE.Group();
      ojo.position.set(sx * 0.335, 0.44, 0.66);
      inner.add(ojo);
      mesh(sphere, mat(0x14100e, 0.5), 0, 0, -0.035, 0.365, 0.385, 0.2, ojo); // borde
      var blanco = mesh(sphere, mat(0xffffff, 0.32), 0, 0, 0, 0.335, 0.355, 0.2, ojo);
      var pupila = mesh(sphere, mat(0x14100e, 0.3), 0, -0.01, 0.13, 0.225, 0.24, 0.11, ojo);
      mesh(sphereLow, mat(0xffffff, 0.25), 0.085, 0.1, 0.22, 0.055, 0.055, 0.03, ojo);
      mesh(sphereLow, mat(0xffffff, 0.25), -0.07, -0.09, 0.23, 0.032, 0.032, 0.02, ojo);
      var brilloRojo = mesh(sphereLow, new THREE.MeshBasicMaterial({ color: 0xff2a2a }),
        0, -0.01, 0.2, 0.13, 0.14, 0.05, ojo);
      brilloRojo.castShadow = false;
      brilloRojo.visible = !!spec.ojosRojos;
      if (spec.pestanas) {
        for (var i = 0; i < 3; i++) {
          var pestana = mesh(cyl, mat(0x2a1a12, 0.6), sx * (0.12 + i * 0.13), 0.38, 0.08, 0.018, 0.15, 0.018, ojo);
          pestana.rotation.z = sx * (0.65 - i * 0.4);
        }
      }
      if (spec.cejas) {
        var ceja = mesh(cyl, mat(0x2a1a12, 0.6), sx * 0.05, 0.44, 0.1, 0.035, 0.42, 0.035, ojo);
        ceja.rotation.z = Math.PI / 2 + sx * 0.5;
        (parts.brows = parts.brows || []).push({ mesh: ceja, sx: sx });
      }
      parts.eyes.push({ group: ojo, white: blanco, pupil: pupila, glow: brilloRojo, baseX: 0, baseY: -0.01 });
    });
    /* Boca pequeña en línea + boca abierta para reacciones. */
    var bocaLinea = mesh(cyl, mat(0x4a2c1c, 0.6), 0, -0.28, 0.9, 0.026, 0.22, 0.022);
    bocaLinea.rotation.z = Math.PI / 2;
    parts.mouthLine = bocaLinea;
    var bocaAbierta = mesh(sphere, mat(0x5e150e, 0.55), 0, -0.3, 0.86, 0.14, 0.17, 0.07);
    bocaAbierta.visible = false;
    parts.mouthOpen = bocaAbierta;
    /* Dientes (mutación/jefe), ocultos hasta asustar. */
    var dientes = new THREE.Group();
    for (var d = 0; d < 6; d++) {
      var diente = mesh(cone, mat(0xfff6dd, 0.4), -0.13 + d * 0.052, -0.2, 0.92, 0.032, 0.13, 0.032, dientes);
      diente.rotation.x = Math.PI;
    }
    dientes.visible = !!spec.dientes;
    inner.add(dientes);
    parts.teeth = dientes;
    /* Bracitos cortos con pivote en el hombro y codo articulado:
       brazo + antebrazo con la misma longitud total de antes. */
    parts.arms = [];
    [-1, 1].forEach(function (sx) {
      var hombro = new THREE.Group();
      hombro.position.set(sx * 0.86, -0.18, 0.08);
      inner.add(hombro);
      var brazo = mesh(sphere, piel, sx * 0.05, -0.13, 0, 0.16, 0.22, 0.16, hombro);
      brazo.rotation.z = sx * 0.22;
      var codo = new THREE.Group();
      codo.position.set(sx * 0.1, -0.27, 0);
      hombro.add(codo);
      var antebrazo = mesh(sphere, piel, sx * 0.02, -0.13, 0, 0.14, 0.2, 0.14, codo);
      antebrazo.rotation.z = sx * 0.12;
      hombro.rotation.z = sx * 0.3;
      parts.arms.push({ group: hombro, elbow: codo, sx: sx });
    });
    /* Piecitos cortos con pivote de tobillo: la zancada mueve el
       pie adelante/atrás (eje z local = hacia donde mira) y lo
       levanta solo en la fase de balanceo; en apoyo queda plano
       empujando hacia atrás, sin deslizamiento aparente. */
    parts.feet = [];
    [-1, 1].forEach(function (sx) {
      var tobillo = new THREE.Group();
      tobillo.position.set(sx * 0.4, -0.88, 0.08);
      inner.add(tobillo);
      var pie = mesh(sphere, piel, 0, -0.12, 0.12, 0.27, 0.16, 0.36, tobillo);
      parts.feet.push({ group: tobillo, mesh: pie, sx: sx, baseY: -0.88, baseZ: 0.08 });
    });
    /* Accesorios con identidad propia. */
    if (spec.mono) {
      var mono = new THREE.Group();
      mono.position.set(0.34, 0.98, 0.12);
      inner.add(mono);
      [-1, 1].forEach(function (sx) {
        var ala = mesh(sphere, mat(0xf26aa0, 0.6), sx * 0.17, 0, 0, 0.2, 0.13, 0.08, mono);
        ala.rotation.z = sx * 0.45;
      });
      mesh(sphereLow, mat(0xd94f86, 0.6), 0, 0, 0.05, 0.09, 0.09, 0.07, mono);
      parts.bow = mono;
    }
    if (spec.brote) {
      var brote = new THREE.Group();
      brote.position.set(0, 0.97, 0);
      inner.add(brote);
      var tallo = mesh(cyl, mat(0x2e8a4a, 0.7), 0, 0.07, 0, 0.03, 0.16, 0.03, brote);
      tallo.rotation.z = 0.2;
      [-1, 1].forEach(function (sx) {
        var hoja = mesh(sphere, mat(0x3fae5a, 0.7), sx * 0.11, 0.17, 0, 0.13, 0.06, 0.05, brote);
        hoja.rotation.z = sx * 0.6;
      });
      parts.sprout = brote;
    }
    if (spec.cuernos) {
      [-1, 1].forEach(function (sx) {
        var cuerno = mesh(cone, mat(0xe8dcc8, 0.55), sx * 0.52, 0.86, 0, 0.13, 0.42, 0.13);
        cuerno.rotation.z = -sx * 0.5;
      });
    }
    /* Patas de araña articuladas (mutación de Bou/Poulina). */
    var patas = new THREE.Group();
    var articulaciones = [];
    [-1, 1].forEach(function (sx) {
      for (var i = 0; i < 4; i++) {
        var cadera = new THREE.Group();
        cadera.position.set(sx * 0.72, -0.05, -0.55 + i * 0.36);
        var muslo = mesh(cyl, mat(0x3a2418, 0.7), sx * 0.55, 0.3, 0, 0.07, 1.25, 0.07, cadera);
        muslo.rotation.z = sx * 1.12;
        var rodilla = new THREE.Group();
        rodilla.position.set(sx * 1.08, 0.58, 0);
        var espinilla = mesh(cyl, mat(0x2a1a10, 0.7), sx * 0.14, -0.68, 0, 0.045, 1.45, 0.045, rodilla);
        espinilla.rotation.z = sx * 0.2;
        cadera.add(rodilla);
        patas.add(cadera);
        articulaciones.push({ hip: cadera, knee: rodilla, sx: sx, i: i });
      }
    });
    patas.visible = false;
    inner.add(patas);
    parts.spiderLegs = patas;
    parts.legJoints = articulaciones;
    parts.inner = inner;
    outer.userData = parts;
    return outer;
  }

  /* Movimiento vivo procedural (Liz Videos adaptado a 3D):
     respiración, parpadeo irregular, mirada suavizada, caminata
     y carrera en contramarcha con fase de apoyo (el pie apoyado
     empuja hacia atrás plano y solo se levanta en el balanceo,
     sin deslizamiento aparente), codos que se doblan, idle vivo
     con microgestos, reacciones (opts.reaccion:
     'susto'|'alegria'|'enojo'), squash & stretch (opts.squash,
     opts.float) y movimiento secundario con resortes: moño de
     Poulina, brote de Bou, cola y orejas del jabalí.
     opts.gaitPhase (opcional): ángulo de zancada acumulado por
     el juego según la velocidad real; si no viene, se usa el
     tiempo como antes (compatibilidad total). */
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function smooth(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  /* Ciclo de un pie: apoyo 55% (atrás plano, talón->punta) y
     balanceo 45% (adelante con levantamiento). u en [0,1). */
  function cicloPie(u) {
    u = u - Math.floor(u);
    if (u < 0.55) {
      var a = u / 0.55;
      return { z: 1 - 2 * a, lift: 0, pitch: -0.28 + 0.78 * smooth(a) };
    }
    var v = (u - 0.55) / 0.45;
    return {
      z: -1 + 2 * smooth(v),
      lift: Math.pow(Math.sin(Math.PI * v), 0.8),
      pitch: 0.5 - 0.78 * smooth(v),
    };
  }
  function estado(u, t, fase) {
    if (!u._anim) {
      u._anim = {
        lastT: t, lookX: 0, lookY: 0, walkBlend: 0, reac: 0, reacTipo: null,
        seed: (Math.abs(Math.sin(fase * 12.9898 + (u.id || '').length * 78.233)) * 43758.5453) % 1,
        nextBlink: t + 1.1, blinkStart: -9, doubleBlink: false,
        inflado: 0, bow: { a: 0, v: 0 }, sprout: { a: 0, v: 0 }, sproutX: { a: 0, v: 0 },
        tail: { a: 0, v: 0 }, earL: { a: 0, v: 0 }, earR: { a: 0, v: 0 },
      };
    }
    return u._anim;
  }
  function azar(st) { // mulberry32: parpadeo irregular pero estable
    st.seed = (st.seed + 0.6180339887) % 1;
    var x = Math.sin(st.seed * 127.1) * 43758.5453;
    return x - Math.floor(x);
  }
  function resorte(sp, target, k, damp, dt) {
    // Resorte semi-implícito en 2 subpasos: rebote elástico sin
    // explotar si un frame llega tarde.
    var h = dt / 2;
    for (var i = 0; i < 2; i++) {
      sp.v += ((target - sp.a) * k - sp.v * damp) * h;
      sp.a += sp.v * h;
    }
    return sp.a;
  }

  function animar(grupo, t, opts) {
    if (!grupo || !grupo.userData) return;
    opts = opts || {};
    var u = grupo.userData;
    var fase = opts.phase || 0;
    var quieto = !!opts.reducedMotion;
    var camina = opts.walk || 0; // 0 quieto, 1 caminando, 2 corriendo
    var corre = camina >= 2;
    var st = estado(u, t, fase);
    var dt = t - st.lastT;
    if (!(dt > 0) || dt > 0.25) dt = 1 / 60;
    st.lastT = t;
    // Mezcla suave al arrancar/parar: los pies vuelven a neutro
    // en vez de congelarse a media zancada.
    st.walkBlend += ((camina && !quieto ? 1 : 0) - st.walkBlend) * (1 - Math.exp(-dt * 9));
    var wb = quieto ? 0 : st.walkBlend;
    var ritmo = corre ? 13.5 : 9;
    var angulo = opts.gaitPhase !== undefined ? opts.gaitPhase : t * ritmo + fase;
    var uCiclo = angulo / (Math.PI * 2);
    var pieDer = cicloPie(uCiclo);       // sx = 1
    var pieIzq = cicloPie(uCiclo + 0.5); // sx = -1, en contramarcha
    var respira = quieto ? 0 : Math.sin(t * 3.1 + fase) * 0.018;
    var bob = wb * Math.abs(Math.sin(angulo)) * (corre ? 0.1 : 0.055);

    /* Reacciones: se mezclan suave (opts.reaccionIntensidad 0..1). */
    if (opts.reaccion) st.reacTipo = opts.reaccion;
    var reacMeta = opts.reaccion ? clamp01(opts.reaccionIntensidad === undefined ? 1 : opts.reaccionIntensidad) : 0;
    st.reac += (reacMeta - st.reac) * (1 - Math.exp(-dt * 11));
    var reac = st.reac, tipo = st.reacTipo;
    var susto = tipo === 'susto' ? reac : 0;
    /* Versión INFLADA de la imagen nueva (flotar en Regreso):
       transición suave 0..1, cuerpo más redondo y grande, boca
       abierta grande en D, brazos arriba y pies colgando. */
    st.inflado += (clamp01(opts.inflado || 0) - st.inflado) * (1 - Math.exp(-dt * 5.5));
    var inflado = st.inflado;
    var alegria = tipo === 'alegria' ? reac : 0;
    var enojo = tipo === 'enojo' ? reac : 0;

    if (u.body) {
      var squash = respira + wb * Math.abs(Math.sin(angulo)) * 0.028
        + (opts.squash || 0) + (opts.float && !quieto ? Math.sin(t * 4.2 + fase) * 0.02 - 0.03 : 0)
        - susto * 0.11 + enojo * 0.05
        + (alegria && !quieto ? Math.sin(t * 10 + fase) * 0.045 * alegria : 0);
      u.body.scale.set((1 + squash) * (1 + inflado * 0.16), (1 - squash * 0.8) * (1 + inflado * 0.1), (0.9 + squash * 0.4) * (1 + inflado * 0.2));
      if (u.id === 'jabali') u.body.scale.set(1.05, 0.82 - squash, 0.74);
    }
    if (u.inner) {
      var idleSway = quieto ? 0 : Math.sin(t * 1.7 + fase) * 0.016 + Math.sin(t * 0.53 + fase * 2) * 0.012;
      u.inner.rotation.z = (quieto ? 0 : Math.sin(angulo) * 0.045 * wb) + idleSway * (1 - wb)
        + (enojo && !quieto ? Math.sin(t * 38 + fase) * 0.012 * enojo : 0);
      u.inner.rotation.x = wb * (corre ? 0.13 : 0.055) + enojo * 0.14 - susto * 0.08
        + (opts.float && !quieto ? Math.sin(t * 2.6 + fase) * 0.05 : 0);
      u.inner.rotation.y = quieto ? 0 : Math.sin(t * 0.41 + fase) * 0.07 * (1 - wb);
      u.inner.position.y = (opts.origenCentro ? 0 : 1.08) + bob
        + (quieto ? 0 : Math.sin(t * 3.1 + fase) * 0.012 * (1 - wb))
        + (alegria && !quieto ? Math.abs(Math.sin(t * 10 + fase)) * 0.09 * alegria : 0)
        + susto * 0.05;
      var esc = 1 + susto * 0.05;
      u.inner.scale.set(esc, 1 + susto * 0.07, esc);
    }
    /* Parpadeo irregular (a veces doble), nunca con susto/araña. */
    var parpadeo = 1;
    if (!quieto && !opts.scary && !susto) {
      if (t >= st.nextBlink) {
        st.blinkStart = t;
        if (!st.doubleBlink && azar(st) < 0.22) {
          st.doubleBlink = true;
          st.nextBlink = t + 0.34;
        } else {
          st.doubleBlink = false;
          st.nextBlink = t + 1.6 + azar(st) * 3.2;
        }
      }
      var bp = (t - st.blinkStart) / 0.18;
      if (bp >= 0 && bp < 1) parpadeo = 1 - 0.9 * Math.sin(Math.PI * bp);
    }
    /* Mirada suavizada: las pupilas persiguen el objetivo. */
    var lk = 1 - Math.exp(-dt * 10);
    st.lookX += ((opts.lookX || 0) - st.lookX) * lk;
    st.lookY += ((opts.lookY || 0) - st.lookY) * lk;
    (u.eyes || []).forEach(function (e) {
      var ojoY = parpadeo * (1 + susto * 0.16) * (1 - enojo * 0.3) * (1 - alegria * 0.42);
      e.group.scale.set(1 + susto * 0.1, Math.max(0.06, ojoY), 1);
      e.group.rotation.y = st.lookX * 2.2;
      var pup = 1 - susto * 0.28 + alegria * 0.08;
      e.pupil.scale.set(0.225 * pup, 0.24 * pup, 0.11);
      if (u.id === 'jabali') e.pupil.scale.set(0.085 * pup, 0.11 * pup, 0.05);
      if (u.id === 'popo') e.pupil.scale.set(0.055 * pup, 0.07 * pup, 0.03);
      e.pupil.position.x = e.baseX + st.lookX;
      e.pupil.position.y = e.baseY + st.lookY + alegria * 0.02 - enojo * 0.015;
      if (e.glow) e.glow.visible = !!(opts.scary || u.spec.ojosRojos);
    });
    (u.brows || []).forEach(function (b) {
      b.mesh.rotation.z = Math.PI / 2 + b.sx * (0.5 + enojo * 0.45 - susto * 0.3);
      b.mesh.position.y = 0.44 - enojo * 0.07 + susto * 0.08;
    });
    (u.cheeks || []).forEach(function (c) {
      var cs = 1 + alegria * 0.45;
      c.scale.set(0.18 * cs, 0.11 * cs, 0.08);
    });
    /* Brazos en contramarcha con codo: el brazo va opuesto al
       pie de su lado; el codo se dobla más al correr, al flotar
       (brazada) y en las reacciones. Idle vivo: balanceo suave
       desfasado y un microgesto ocasional de un brazo. */
    (u.arms || []).forEach(function (a) {
      var pie = a.sx > 0 ? pieDer : pieIzq;
      var gesto = (!quieto && !camina && a.sx > 0)
        ? Math.pow(Math.max(0, Math.sin(t * 0.37 + fase * 3)), 8) : 0;
      var balanceo, codo;
      if (inflado > 0.05) {
        // Como la imagen: un bracito levantado saludando y el
        // otro abierto; al inflarse del todo, ambos arriba.
        var saluda = a.sx > 0 ? inflado : inflado * inflado;
        balanceo = -2.7 * saluda + (quieto ? 0 : Math.sin(t * 6 + fase + a.sx * 2) * 0.22 * inflado);
        codo = -0.3 - saluda * 0.25;
      } else if (opts.armsUp || alegria > 0.4) {
        balanceo = -2.4 + (quieto ? 0 : Math.sin(t * 10 + fase + a.sx) * 0.28);
        codo = -0.35 + (quieto ? 0 : Math.sin(t * 10 + fase + a.sx * 2) * 0.3);
      } else if (susto > 0.3) {
        balanceo = -1.9 * susto;
        codo = -0.15;
      } else if (opts.float) {
        balanceo = -0.9 + (quieto ? 0 : Math.sin(t * 5 + fase + (a.sx > 0 ? 0 : Math.PI)) * 0.45);
        codo = -0.55 + (quieto ? 0 : Math.cos(t * 5 + fase + (a.sx > 0 ? 0 : Math.PI)) * 0.35);
      } else if (enojo > 0.3) {
        balanceo = 0.55 * enojo; // brazos atrás, puños apretados
        codo = -1.15 * enojo;
      } else {
        var idle = quieto ? 0 : Math.sin(t * 2.6 + fase + (a.sx > 0 ? 0 : 1.3)) * 0.11 - gesto * 1.5;
        balanceo = idle * (1 - wb) + pie.z * (corre ? 0.85 : 0.6) * wb;
        codo = (-0.18 - gesto * 0.9) * (1 - wb)
          + (-(corre ? 0.75 : 0.4) - Math.max(0, -pie.z) * 0.35) * wb;
      }
      a.group.rotation.x = balanceo;
      a.group.rotation.z = a.sx * (inflado > 0.05 ? 0.3 : (opts.armsUp || alegria > 0.4) ? 0.9 : 0.3 + susto * 0.55 - enojo * 0.12);
      if (a.elbow) a.elbow.rotation.x = codo;
    });
    /* Pies: zancada con apoyo/balanceo; flotando patalean suave
       hacia atrás; en susto se encogen, en alegría saltan. */
    (u.feet || []).forEach(function (f) {
      var pie = f.sx > 0 ? pieDer : pieIzq;
      var amp = corre ? 0.46 : 0.38;
      var z = pie.z * amp * wb;
      var lift = pie.lift * (corre ? 0.3 : 0.2) * wb;
      var pitch = pie.pitch * wb;
      if (inflado > 0.05) {
        z = 0.1 * inflado + (quieto ? 0 : Math.sin(t * 4.5 + fase + (f.sx > 0 ? 0 : Math.PI)) * 0.1 * inflado);
        lift = -0.06 * inflado;
        pitch = 0.35 * inflado;
      } else if (opts.float && !quieto) {
        z = -0.14 + Math.sin(t * 5 + fase + (f.sx > 0 ? 0 : Math.PI)) * 0.13;
        lift = 0.05 + Math.cos(t * 5 + fase + (f.sx > 0 ? 0 : Math.PI)) * 0.05;
        pitch = 0.55;
      }
      f.group.position.set(f.sx * 0.4, f.baseY + lift + susto * 0.07, f.baseZ + z - susto * 0.08);
      f.group.rotation.x = pitch;
      f.mesh.visible = !opts.hideFeet;
    });
    /* Movimiento secundario con resortes (persiguen al cuerpo
       con rebote elástico y un poco de retraso). */
    if (u.bow) {
      var bowTarget = quieto ? 0
        : Math.sin(angulo) * 0.16 * wb + Math.sin(t * 3 + fase) * 0.07 * (1 - wb)
          + susto * 0.35 + (alegria ? Math.sin(t * 10 + fase) * 0.22 * alegria : 0);
      u.bow.rotation.z = resorte(st.bow, bowTarget, 90, 7, dt);
      u.bow.rotation.x = Math.sin(t * 4.4 + fase) * 0.08 * (quieto ? 0 : 1);
    }
    if (u.sprout) {
      var sproutTarget = quieto ? 0
        : -Math.sin(angulo) * 0.2 * wb + Math.sin(t * 2.3 + fase) * 0.09 * (1 - wb)
          - susto * 0.4 + enojo * 0.25;
      u.sprout.rotation.z = resorte(st.sprout, sproutTarget, 70, 6, dt);
      u.sprout.rotation.x = resorte(st.sproutX,
        quieto ? 0 : Math.cos(angulo) * 0.14 * wb + (opts.float ? -0.25 : 0), 70, 6, dt);
    }
    var bocaAbierta = !!opts.mouthOpen || inflado > 0.25 || susto > 0.35 || alegria > 0.45;
    if (u.mouthLine) {
      u.mouthLine.visible = !bocaAbierta;
      u.mouthLine.scale.set(0.026, 0.22 * (1 + enojo * 0.5), 0.022);
      u.mouthLine.rotation.z = Math.PI / 2 + enojo * 0.18;
    }
    if (u.mouthOpen) {
      u.mouthOpen.visible = bocaAbierta;
      if (bocaAbierta) {
        var abre = quieto ? 1 : 0.85 + Math.sin(t * 6 + fase) * 0.18;
        var ancho = alegria > 0.45 ? 1.45 : susto > 0.35 ? 0.8 : 1;
        // Inflado: boca grande en forma de D marrón rojiza, como
        // la imagen (más ancha que alta, centrada bajo los ojos).
        u.mouthOpen.scale.set(0.14 * abre * ancho * (1 + inflado * 1.7),
          0.17 * abre * (susto > 0.35 ? 1.25 : 1) * (1 + inflado * 0.35), 0.07);
        u.mouthOpen.position.y = -0.3 - inflado * 0.04;
        u.mouthOpen.position.z = 0.86 + inflado * 0.26; // delante del cuerpo redondeado
      }
    }
    if (u.teeth) u.teeth.visible = !!(opts.scary || u.spec.dientes);
    if (u.spiderLegs) {
      u.spiderLegs.visible = !!opts.spider;
      if (opts.spider) {
        u.legJoints.forEach(function (j) {
          var swing = quieto ? 0 : Math.sin(t * 9 + j.i * 1.7 + (j.sx > 0 ? Math.PI : 0) + fase) * 0.32;
          j.hip.rotation.y = swing;
          j.knee.rotation.z = j.sx * (0.25 + (quieto ? 0 : Math.cos(t * 9 + j.i * 1.7 + fase) * 0.18));
        });
      }
    }
    if (u.legs) { // jabalí: trote diagonal con rodillas
      u.legs.forEach(function (leg, li) {
        var pie = (li === 0 || li === 3) ? pieDer : pieIzq;
        leg.hip.rotation.z = pie.z * 0.55 * wb + enojo * (leg.front ? -0.18 : 0.12);
        // Rodilla delantera dobla hacia atrás al levantar; el
        // corvejón trasero dobla al contrario.
        leg.knee.rotation.z = (leg.front ? -1 : 1) * pie.lift * 0.75 * wb
          + (leg.front ? 0.06 : -0.06);
      });
    }
    if (u.ears) {
      u.ears.forEach(function (e) {
        var sp = e.sx > 0 ? st.earR : st.earL;
        var target = quieto ? 0
          : Math.sin(angulo + (e.sx > 0 ? 0 : 0.7)) * 0.22 * wb
            + Math.sin(t * 2.1 + fase + e.sx) * 0.06 * (1 - wb)
            - enojo * 0.5 + susto * 0.3; // enojo: orejas atrás
        e.group.rotation.z = resorte(sp, target, 110, 8, dt);
        e.group.rotation.x = e.sx * (0.12 + enojo * 0.2);
      });
    }
    if (u.tail) {
      var tailTarget = quieto ? 0
        : Math.sin(t * (camina ? 11 : 6) + fase) * (camina ? 0.35 : 0.5) + enojo * 0.4;
      u.tail.rotation.x = resorte(st.tail, tailTarget, 80, 6.5, dt);
      u.tail.rotation.z = quieto ? 0 : Math.cos(t * 7 + fase) * 0.18;
    }
    if (u.id === 'popo' && u.inner && !quieto) {
      // Coleccionable: flota y se balancea para que se note.
      u.inner.rotation.y = Math.sin(t * 1.4 + fase) * 0.45;
      u.inner.position.y += Math.sin(t * 2.8 + fase) * 0.05;
    }
  }

  var api = { BIBLIA: BIBLIA, PALETA_POUCITOS: PALETA_POUCITOS, crear: crear, animar: animar };
  if (typeof window !== 'undefined') window.Personajes3D = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
