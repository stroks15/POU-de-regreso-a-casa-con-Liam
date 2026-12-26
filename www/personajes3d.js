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
      rasgos: 'Durazno exacto de la referencia, ojos enormes pegados, boca en línea, sin accesorios.',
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
      [-1, 1].forEach(function (sx) {
        var oreja = mesh(cone, mat(spec.oscuro), 0.3, 0.82, sx * 0.34, 0.26, 0.55, 0.18);
        oreja.rotation.z = -0.35;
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
        mesh(cyl, mat(spec.oscuro), 0, -0.26, 0, 0.17, 0.55, 0.17, cadera);
        mesh(sphereLow, mat(0x5a3418), 0.04, -0.54, 0, 0.19, 0.1, 0.19, cadera);
        parts.legs.push(cadera);
      });
      var cola = mesh(geo(THREE, 'cola', function () { return new THREE.TorusGeometry(0.26, 0.08, 8, 16); }),
        mat(spec.oscuro), -1.08, 0.18, 0);
      cola.rotation.y = Math.PI / 2;
      parts.tail = cola;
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
    if (spec.mejillas) {
      [-1, 1].forEach(function (sx) {
        mesh(sphereLow, mat(0xf2a0a0, 0.85), sx * 0.64, -0.12, 0.72, 0.18, 0.11, 0.08);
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
      }
      parts.eyes.push({ group: ojo, white: blanco, pupil: pupila, glow: brilloRojo, baseX: 0, baseY: -0.01 });
    });
    /* Boca pequeña en línea + boca abierta para reacciones. */
    var bocaLinea = mesh(cyl, mat(0x4a2c1c, 0.6), 0, -0.28, 0.9, 0.026, 0.22, 0.022);
    bocaLinea.rotation.z = Math.PI / 2;
    parts.mouthLine = bocaLinea;
    var bocaAbierta = mesh(sphere, mat(0x6e2a1a, 0.55), 0, -0.3, 0.86, 0.14, 0.17, 0.07);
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
    /* Bracitos cortos con pivote en el hombro. */
    parts.arms = [];
    [-1, 1].forEach(function (sx) {
      var hombro = new THREE.Group();
      hombro.position.set(sx * 0.86, -0.18, 0.08);
      inner.add(hombro);
      var brazo = mesh(sphere, piel, sx * 0.1, -0.24, 0, 0.17, 0.32, 0.17, hombro);
      brazo.rotation.z = sx * 0.25;
      hombro.rotation.z = sx * 0.3;
      parts.arms.push({ group: hombro, sx: sx });
    });
    /* Piecitos cortos. */
    parts.feet = [];
    [-1, 1].forEach(function (sx) {
      var pie = mesh(sphere, piel, sx * 0.4, -1.0, 0.2, 0.27, 0.16, 0.36);
      parts.feet.push({ mesh: pie, sx: sx, baseY: -1.0 });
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
      var tallo = mesh(cyl, mat(0x2e8a4a, 0.7), 0, 1.04, 0, 0.03, 0.16, 0.03);
      tallo.rotation.z = 0.2;
      [-1, 1].forEach(function (sx) {
        var hoja = mesh(sphere, mat(0x3fae5a, 0.7), sx * 0.11, 1.14, 0, 0.13, 0.06, 0.05);
        hoja.rotation.z = sx * 0.6;
      });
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
     respiración, parpadeo, mirada, caminata en contramarcha,
     saltos, brazos alzados, araña y reacciones. */
  function animar(grupo, t, opts) {
    if (!grupo || !grupo.userData) return;
    opts = opts || {};
    var u = grupo.userData;
    var fase = opts.phase || 0;
    var quieto = !!opts.reducedMotion;
    var camina = opts.walk || 0; // 0 quieto, 1 caminando, 2 corriendo
    var ritmo = camina >= 2 ? 13 : 9;
    var paso = quieto ? 0 : Math.sin(t * ritmo + fase);
    var respira = quieto ? 0 : Math.sin(t * 3.1 + fase) * 0.018;
    if (u.body) {
      var squash = respira + (camina && !quieto ? Math.abs(Math.sin(t * ritmo + fase)) * 0.03 : 0)
        + (opts.squash || 0);
      u.body.scale.set(1 + squash, 1 - squash * 0.8, 0.9 + squash * 0.4);
      if (u.id === 'jabali') u.body.scale.set(1.05, 0.82 - squash, 0.74);
    }
    if (u.inner) {
      u.inner.rotation.z = quieto ? 0 : Math.sin(t * (camina ? ritmo : 2.2) + fase) * (camina ? 0.045 : 0.02);
      u.inner.position.y = (opts.origenCentro ? 0 : 1.08)
        + (camina && !quieto ? Math.abs(Math.sin(t * ritmo + fase)) * 0.07 : 0);
    }
    var parpadeo = (!quieto && ((t + fase) % 3.7) > 3.56 && !opts.scary) ? 0.1 : 1;
    (u.eyes || []).forEach(function (e) {
      e.group.scale.y = parpadeo;
      e.pupil.position.x = e.baseX + (opts.lookX || 0);
      e.pupil.position.y = e.baseY + (opts.lookY || 0);
      if (e.glow) e.glow.visible = !!(opts.scary || u.spec.ojosRojos);
    });
    (u.arms || []).forEach(function (a) {
      var balanceo = 0;
      if (opts.armsUp) balanceo = -2.4 + (quieto ? 0 : Math.sin(t * 10 + fase) * 0.25);
      else if (opts.float) balanceo = -0.9 + (quieto ? 0 : Math.sin(t * 5 + fase) * 0.4);
      else if (camina && !quieto) balanceo = paso * 0.65 * a.sx;
      else if (!quieto) balanceo = Math.sin(t * 2.6 + fase) * 0.12 * a.sx;
      a.group.rotation.x = balanceo * (opts.armsUp ? 1 : 1);
      a.group.rotation.z = a.sx * (opts.armsUp ? 0.9 : 0.3);
    });
    (u.feet || []).forEach(function (f) {
      var levanta = camina && !quieto ? Math.max(0, paso * f.sx) * 0.17 : 0;
      f.mesh.position.y = f.baseY + levanta;
      f.mesh.rotation.x = camina && !quieto ? -paso * f.sx * 0.35 : 0;
      f.mesh.visible = !opts.hideFeet;
    });
    if (u.bow) u.bow.rotation.z = quieto ? 0 : Math.sin(t * (camina ? ritmo : 3) + fase) * 0.14;
    if (u.mouthLine) u.mouthLine.visible = !opts.mouthOpen;
    if (u.mouthOpen) {
      u.mouthOpen.visible = !!opts.mouthOpen;
      if (opts.mouthOpen && !quieto) {
        var abre = 0.85 + Math.sin(t * 6 + fase) * 0.18;
        u.mouthOpen.scale.set(0.14 * abre, 0.17 * abre, 0.07);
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
    if (u.legs) { // jabalí: trote diagonal
      u.legs.forEach(function (leg, li) {
        leg.rotation.z = quieto || !camina ? 0 : Math.sin(t * 11 + fase + (li === 0 || li === 3 ? 0 : Math.PI)) * 0.5;
      });
    }
    if (u.tail) u.tail.rotation.x = quieto ? 0 : Math.sin(t * 6 + fase) * 0.4;
  }

  var api = { BIBLIA: BIBLIA, PALETA_POUCITOS: PALETA_POUCITOS, crear: crear, animar: animar };
  if (typeof window !== 'undefined') window.Personajes3D = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
