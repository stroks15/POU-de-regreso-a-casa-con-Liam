# Arquitectura unificada — Una sola APK con dos juegos (v1.8.0)

Documento de arquitectura de la app **«Pou de regreso a casa con Liam»**: una sola
APK Android con menú selector principal y dos juegos completos y separados:

1. **La venganza de Pou** — terror psicológico y supervivencia en primera
   persona 3D (estilo *Bou's Revenge* / *BOU: Trapped Within*).
2. **Pou de regreso a casa con Liam · Aventura Globo** — plataformas y puzles
   2.5D con Modo Globo, como la imagen aprobada por Edgar.

## Tecnología honesta: WebView/Capacitor + Three.js, no Unity/Godot

La app **no** está hecha en Unity ni en Godot. Está hecha con
**HTML5 + JavaScript + Three.js** empaquetado con **Capacitor 7** en una APK
Android (WebView). Esta ruta se eligió y se mantiene porque:

- **Una sola APK real** con ambos juegos, sin pagar licencias ni cuota: todo
  el arte es procedural por código y Three.js r128 (MIT) va empaquetado
  localmente en `www/vendor/three.min.js`, así que la APK funciona **offline**.
- El código ya existía y está probado (24 niveles, guardados, controles
  táctiles, giroscopio, editor de botones); reescribir en Unity/Godot
  implicaría rehacer física, niveles y guardados y arriesgar lo aprobado.
- Compila gratis en GitHub Actions y el mismo `www/` sirve para probar en
  navegador y para la APK.
- Límites honestos: el rendimiento depende del WebView/GPU del teléfono
  (sombras y pixelRatio van con tope) y no hay editor visual de escenas;
  cada escena se construye por código.

## Módulos y escenas

| Módulo | Archivo | Responsabilidad |
|---|---|---|
| Selector unificado | `www/index.html` + `www/game.js` (`showSelector`, `chooseVenganza`) | Al abrir siempre pregunta «¿Qué quieres jugar?» con dos tarjetas claras (título, subtítulo de género y descripción). Al cambiar de juego libera la escena 3D del otro. |
| Regreso: lógica | `www/game.js` | Física y reglas aprobadas: 24 niveles, bases sólidas en Normal/Adulto, Kids libre, compuerta solo con botón presionado, modos, controles, guardado y Supabase opcional. Paso fijo de 60 Hz. |
| Regreso: render 3D | `www/regreso3d.js` | Capa Three.js 2.5D que **solo dibuja** el estado de `game.js`. Si WebGL falla, `render()` devuelve `false` y se dibuja el Canvas 2D de siempre. `dispose()` libera la escena. |
| La venganza 3D | `www/venganza3d.js` | Primera persona 3D completa: casa procedural, días 1–3, necesidades, celos, sigilo/correr/agacharse, carrito, 9 popós, 4 finales, selector de días, contrarreloj y audio WebAudio. |
| La venganza 2D (respaldo) | `www/venganza.js` | Versión Canvas 2D anterior, conservada si WebGL no inicia y elegible en el menú («VERSIÓN 2D CLÁSICA»). |
| Motor 3D | `www/vendor/three.min.js` | Three.js r128 local (MIT, ~590 KB), sin CDN. Lo comparten ambos juegos; nunca hay dos escenas vivas a la vez. |
| Interfaz | `www/index.html`, `www/style.css` | Pantallas, HUD en español, controles táctiles, tarjetas del selector y paneles de cada juego. |
| Nativo | `capacitor.config.json`, `assets/` | Capacitor (`appId com.pou.regresoacasa`, `webDir www`), icono/splash y bloqueo horizontal. La carpeta `android/` se genera al compilar, no se versiona. |
| Pruebas | `tests/run-tests.js` | Pruebas Node sin dependencias con stubs de DOM/canvas/localStorage (`npm test`). |

Orden de carga en `index.html`: Three.js local → `venganza.js` →
`venganza3d.js` → `regreso3d.js` → `game.js`.

## Escena, cámara, interfaz táctil y memoria

- **Cada juego gestiona lo suyo:** escena Three.js propia, cámara propia
  (2.5D inclinada en Regreso; primera persona con joystick + arrastre en La
  venganza), HUD y controles propios, y guardado propio. No comparten estado.
- **Liberación al volver al menú:** al salir al selector o cambiar de juego se
  cancela el `requestAnimationFrame`, se para el audio ambiental y se llama
  `dispose()`/`disposeScene()`, que recorre la escena liberando geometrías y
  materiales, limpia la caché de materiales y dispone el renderer WebGL.
  Así no quedan doble bucle, audio huérfano ni dos contextos WebGL vivos,
  que es lo que suele cerrar apps WebView en Android.
- **Rendimiento móvil:** geometrías/materiales reutilizados, instancing donde
  aplica, sombras 1024, `pixelRatio` con tope 1.5, paso fijo de simulación
  a 60 Hz con tope de pasos y sin asignaciones por frame en caminos calientes.
- **Respaldo sin WebGL:** ambos juegos caen a su Canvas 2D con mensaje claro
  en español; el juego sigue jugable.

## Guardados (compatibles, sin perder progreso)

- Regreso: `pou-progress` (niveles, estrellitas, total), `pou-best`,
  `pou-mode`, `pou-btn-layout`, `pou-regreso-3d` y ajustes; Supabase opcional.
- La venganza: `pou-venganza-progress` v3 con respaldo `-bak`, migración
  desde el guardado 2D (día/paso y coleccionables se conservan) y campos
  nuevos compatibles: `unlockedDay` (selector de días) y `bestEscapeTime`
  (récord del contrarreloj). Un guardado de versión futura no se sobrescribe.

## La venganza de Pou (v1.7.0)

Casa cerrada low-poly que se corrompe por días: cálida y acogedora el día 1,
luces parpadeantes y manchas el día 2, oscuridad con linterna inestable,
telarañas y Bou araña gigante el día 3. Controles: joystick izquierdo,
arrastrar a la derecha para mirar, **INTERACTUAR** contextual, **CORRER**
(mantener: más rápido, gasta la barra de Energía y hace ruido que atrae a
Bou de noche) y **AGACHARSE** (cámara baja, lento y sigiloso, recupera
energía). Teclado: WASD/flechas + E, Shift correr, C agacharse, Esc/P pausa.

- **Día 1 · La rutina:** recoger comida y **lanzarla a la boca** de Bou
  (proyectil en arco y reacción de masticar), recoger jabón, **frotar con la
  esponja con burbujas** en la tina y enjuagar en la regadera, medicina,
  pelota y dormir apagando la luz.
- **Día 2 · La llegada y los celos:** caja con Poulina, alimentar a ambos,
  sala de juegos, compras, teléfono roto sin el número 9 y nota de Poulina.
- **Día 3 · Supervivencia y escape:** sigilo o carrera, distraer a Bou con
  la pelota o mandándolo a dormir, llave del inodoro → caña del armario,
  batería + ruedas → reparar el carrito y escapar. Jugador lento hasta
  tener el carrito.
- **Finales:** bueno (escape), malo («ahora eres su mascota», sin gore),
  secreto de Poulina araña (paleta + pizza + caña, curar a Bou) y secreto
  de las **9 popós**.
- **Modos extra:** **selector de días** (Día 1/2/3 según desbloqueo guardado,
  con candado si aún no) y **contrarreloj del escape** (cronómetro visible y
  mejor tiempo guardado).
- **Audio WebAudio sin archivos:** masticar, burbujas y pelota de día;
  respiración, pasos, golpes en puertas, latido y ambiente tenso de noche.

## Aventura Globo / Regreso a casa (2.5D)

Plataformas laterales con profundidad real como la imagen aprobada:
plataformas flotantes de hierba/tierra con sombra, bosque de pinos en capas,
casita crema de tejado rojo como meta, Pou que se infla en **MODO GLOBO** y
se aprieta bajo las bases sin atravesarlas (Normal/Adulto), cajas empujables
sobre botones de presión del mismo color que la compuerta, ventiladores,
jabalí naranja que patrulla, pinchos, 3 estrellas por nivel y HUD en español
(NIVEL, PUNTOS, MODO GLOBO, SALTAR, INFLARSE). Son **24 niveles** (el 7 con
la disposición de la imagen: pinchos, jabalí, estrella, caja sobre botón,
ventilador, plataforma superior, compuerta y casita), modos Normal/Kids/
Adulto, controles táctiles/joystick/giroscopio/editor de botones.

## Compilación de la APK (pasos exactos)

### Opción A: GitHub Actions (la usada en producción)

Los workflows reales del repo (`.github/workflows/android.yml` y
`compile-apk.yml`) corren en push a `main`/`master` o manualmente
(`workflow_dispatch`) con Node 20 y **Java 21 (Temurin)**:

1. Fusionar el PR a `main` (o lanzar el workflow a mano en Actions).
2. El workflow ejecuta: `npm install` → `npx cap add android` →
   `npx @capacitor/assets generate --android` (icono/splash desde `assets/`)
   → `npx cap sync android` → `./gradlew assembleDebug`.
3. Descargar el artefacto `Pou-Regreso-A-Casa-Debug.apk` de la corrida
   (retención 14 días) e instalarlo en el teléfono.

### Opción B: local con Android Studio

Requisitos: Node 20, **Java 21** (Capacitor 7 no compila con Java 17) y
Android SDK (Android Studio).

```bash
npm install
npm test                      # pruebas de lógica, deben ir en verde
npx cap add android           # solo la primera vez
npx @capacitor/assets generate --android
npx cap sync android
cd android && ./gradlew assembleDebug
# APK en android/app/build/outputs/apk/debug/app-debug.apk
```

O abrir la carpeta `android/` en Android Studio y pulsar Run. Para probar
solo en navegador: `npm start` y abrir la URL que imprime `serve`.

## Descartado con razón

- **Explosivos como ruta de escape:** rompe el tono de terror suave sin gore
  y el escape en carrito ya cumple esa función; no se implementa.
- **Tienda/exterior y pesca jugable:** la caña es objeto del final secreto y
  las compras son tarea dentro de la casa; un exterior jugable sería otro
  mapa completo sin aportar a la historia cerrada original.
- **Actuación viral/karaoke largo:** Edgar lo rechazó en la v1.4.0
  («No lo subas no me gusto»); en La venganza solo hay diálogos cortos.
- **Unity/Godot:** ver la sección de tecnología; la ruta WebView cumple una
  sola APK gratis y offline conservando lo ya aprobado.


## Fase 3 (v1.8.0): auditoría game-forge y rendimiento medido

Se auditó `efeislekel/game-forge-claude-skill` (commit `881af0b`, 14 módulos)
leyendo solo su Markdown, sin ejecutar su código ni scripts. Inventario:

| Módulo | ¿Sirve aquí? | Uso / motivo de omisión |
|---|---|---|
| `performance-optimization` | Sí | Medir antes de optimizar, presupuesto de frame, pooling, bajar draw calls y asignaciones. |
| `threejs-debug-profiler` | Sí | `renderer.info` (llamadas, triángulos, geometrías, texturas, programas) y objeto de diagnóstico en los hooks de prueba. |
| `threejs-aaa-graphics-builder` | Parcial | Instancing/LOD y materiales; se omite su andamiaje Vite/TypeScript y los generadores de assets de pago. |
| `game-feel` | Sí | Feedback por capas ya aplicado (squash, trauma, partículas); se suma feedback táctil CSS. |
| `threejs-qa-release` | Sí | Playtest headless con capturas y comparación antes/después. |
| `camera-systems`, `game-ui-ux`, `threejs-game-ui-designer` | Parcial | Ya cubiertos por las skills gamedev instaladas; solo se tomaron transiciones y zonas seguras. |
| `game-ai`, `level-design`, `procedural-gen`, `save-systems` | No ahora | La IA de Bou, los 24 niveles y el guardado versionado ya están aprobados; cambiarlos arriesga lo que funciona. |
| `threejs-game-director`, `threejs-gameplay-systems` | No | Su scaffold Vite/TypeScript y scripts no encajan en la APK Capacitor offline actual; no se ejecutó nada suyo. |

### Medición antes/después (playtest headless WebGL, 844×390)

Mismo escenario antes y después, con `renderer.info` tras entrar a cada
juego. Los FPS headless con SwiftShader (CPU, sin GPU) salieron ~2 en ambos
casos y **no** representan el teléfono; sirven solo como salvedad, no como
meta. Lo comparable son llamadas, memoria y pixelRatio.

| Escenario | Draw calls | Triángulos | Geometrías | Texturas | pixelRatio |
|---|---|---|---|---|---|
| Regreso nivel 7, antes | 278 | 35 948 | 58 | 37 | 1.75 |
| Regreso nivel 7, después | **140** | 35 312 | 58 | **20** | **1.5** |
| Venganza día 1, antes | 69 | 10 816 | 254 | 1 | 1.75 |
| Venganza día 1, después | **51** | 11 260 | **100** | 1 | **1.5** |
| Venganza noche, antes | 75 | 10 864 | 313 | 1 | 1.75 |
| Venganza noche, después | **57** | 11 308 | **100** | 1 | **1.5** |

Optimizaciones aplicadas donde la medición lo justificó:

- **Regreso:** plataforma con un solo material + losa de hierba (antes el
  arreglo de 6 caras costaba 6 llamadas por plataforma y 6 en sombras);
  pinchos, nubes, árboles redondos y raíces con `InstancedMesh`; caché de
  materiales/texturas repetidas por tamaño redondeado (37→20 texturas);
  sombras fuera de piezas pequeñas (macetas, flores, cerca, barras, tablones).
- **La venganza:** caché de geometrías por dimensiones en `box`/`cyl`/`sph`
  (254→100 geometrías); líneas de baldosa instanciadas por cuarto; manchas
  y dientes con geometría/material compartidos; vector temporal reutilizado
  en `syncScene` (cero asignaciones nuevas por frame).
- **Ambos:** `pixelRatio` móvil con tope 1.5 (antes 1.75: ~27 % menos
  píxeles) y **precompilación de la escena al entrar**
  (`renderer.compile(scene, camera)`; `compileAsync` no existe en el
  Three.js r128 empaquetado, llegó en r158) para evitar el tirón del primer
  frame con cada material. La cámara de sombra de Regreso ya cubría justo el
  mundo 960×720 y la de La venganza la casa; se conservan con mapa 1024.
- **Pulido:** transiciones suaves de pantalla/canvas y feedback táctil
  visual al tocar botones, respetando `prefers-reduced-motion`. Sin cambios
  de reglas, niveles, guardados ni audio (el dinámico día/noche ya existía).
- **Descartado con razón:** fusión de estáticos de la casita/muebles (rompe
  piezas animadas y el ahorro ya es grande), quitar antialias o sombras
  (se pierde la imagen aprobada; el tope de pixelRatio ataca el coste de
  fragmentos sin tocar el aspecto) y subir Three.js de versión (riesgo de
  regresión en toda la escena por una función de precompilación asíncrona).
