# Pou de regreso a casa con Liam

Reconstrucción HTML5 Canvas del juego Flash original **«POU BACK HOME» v1.0**: plataformas lateral fiel al original, con controles táctiles para Android. Todo el arte se dibuja por código (Canvas propio); no se usa ningún asset del SWF original. El logo de la pantalla de título es la imagen `www/logo.webp` (Liam + Pou, «Pou de regreso a casa con Liam»); si la imagen no carga, se muestra el logo de texto «POU BACK HOME». El icono de la app instalada (launcher) y la pantalla de inicio (splash) salen de `assets/icon.png`, `assets/icon-foreground.png`, `assets/icon-background.png` y `assets/splash.png`, generados a partir de ese mismo logo (1024×1024 y 2732×2732). Ojo: `npx cap add android` NO copia esos archivos; el icono se genera con `npx @capacitor/assets generate --android` (devDependency `@capacitor/assets`), paso que corre en los workflows entre `cap add` y `cap sync`.

## El juego
- **Pantalla de título** con el logo (imagen), Pou grande, botón de play y la línea **«MODO: NORMAL/KIDS/ADULTO»** con el modo actual, seguida de la **selección de modo** (Normal, Kids o Adulto, en una sola fila compacta que cabe en horizontal sin desplazar), la **historia** en inglés del original y un **selector de 24 niveles** (4 filas × 6 columnas; solo el nivel 1 desbloqueado al inicio, el resto con candado).
- **Mecánica del original:** camina con las flechas, salta con flecha arriba, pulsa **Z** para transformarte en bola y **flotar subiendo de forma continua** (izquierda/derecha te desplazan mientras flotas); pulsa Z de nuevo para volver a la forma normal y caer. La puerta de la casa se completa al cruzar su parte baja (en modo normal puede estar tapada por una compuerta; ver «Límites del globo»).
- **Score:** cada nivel empieza en **3000 puntos** y baja ~25 por segundo (40/s en modo Adulto). Al completar el nivel, el score restante se suma al total. Estrellas por score restante: ≥2000 → 3, ≥1000 → 2, si no 1. La pantalla de fin de nivel conserva el texto del original: «LEVEL COPLETE».
- **Caer no pierde el nivel:** si Pou cae fuera del mundo, reaparece en el último **punto de control** tocado (o en el inicio del nivel si no tocó ninguno) con −100 puntos. En modo globo reventado también se vuelve al último punto de control.
- **Niveles 1 y 2** reproducen lo observado en el original (nivel 1: casa en plataforma flotante a la derecha; nivel 2: plataforma larga con pilar central y caja de madera en el extremo izquierdo). En Normal y Adulto cada uno tiene 1 estrella coleccionable y 1 resorte opcional. Los niveles 3–24 son diseños propios con dificultad creciente (plataformas más altas y separadas, más cajas, plataformas móviles desde el nivel 6, túneles bajos desde el nivel 3 en Normal y desde el 2 en Adulto, pinchos desde el nivel 4 en Normal y desde el 3 en Adulto —con un pincho extra— y botón pesado + compuerta desde el nivel 6, todo esto solo en los modos Normal y Adulto); todos se pueden completar.
- **Niveles estilo Red Ball 4 (Normal y Adulto, v1.1.4):** las plataformas se ven como colinas verdes con el borde superior redondeado y tierra marrón con motas, y los niveles traen elementos nuevos con dificultad creciente: **rampas/colinas con pendiente** (Pou sube y baja por ellas caminando; el globo las sobrevuela), **plataformas móviles horizontales** además de las verticales (desde el nivel 5, dos desde el 12), **resortes** que impulsan a Pou hacia arriba (desde el nivel 4, un segundo desde el 9), **3 estrellas coleccionables por nivel** (+150 puntos cada una, con contador ★ n/3 en el HUD; no confundir con las estrellas de fin de nivel, que dependen del score y se quedan igual), **puntos de control** con bandera (desde el nivel 3, un segundo desde el 8; al tocar una, el reaparecer pasa a ser ahí) y **puentes de madera** (el escalón más largo se dibuja como tablones). En Kids el mundo se queda limpio: sin rampas, resortes, estrellas, checkpoints ni puentes, con los mismos niveles, controles y dificultad de siempre.
- **Animación estilo Red Ball 4 en Kids (v1.1.4):** solo cambia la animación, no los niveles ni los controles: squash & stretch marcado al caminar (aplastarse y estirarse con cada paso), estirarse al flotar hacia arriba, aplastarse al aterrizar, inclinación leve hacia el lado al moverse, parpadeo de ojos cada pocos segundos y rebote alegre al llegar a casa (salto con giro de celebración al cruzar la puerta, ~1 s, antes de la pantalla de nivel completado). En globo el cuerpo redondo también se estira y respira suavemente.
- **Modo Kids:** el mismo juego y los mismos niveles, pero sin pinchos, túneles ni compuertas, y con control por apuntado (ver abajo). El modo se guarda en `localStorage` (`pou-mode`) y se muestra como insignia «KIDS» en el HUD y en la línea de modo del título. En el menú de pausa hay un botón **MODO** para cambiar de modo.
- **Modo Adulto:** el más difícil. Flotar gasta una **barra de aire** de ~4 s (se recarga en el suelo; al agotarse Pou se desinfla y cae, con aviso «¡Sin aire!»), hay **ráfagas de viento** horizontales que cambian cada 3–6 s y empujan a Pou solo cuando flota (flechas en el HUD indican dirección y fuerza), más pinchos y túneles desde antes, globo aún mayor (60×76) y aire más lento (130 px/s), pero la subida flotando es más rápida para que el aire sí alcance a llegar a la casa. Los límites del globo de Normal aplican también aquí. Se muestra como insignia «ADULTO» en el HUD y la barra de aire + viento solo aparece en este modo.
- **Progreso:** niveles desbloqueados, score total y récord se guardan en `localStorage` (`pou-progress`, `pou-best`). Opcionalmente se sincroniza con Supabase (tabla `user_progress`, solo con sesión iniciada); sin Supabase el juego funciona igual.
- **Música:** melodía sencilla generada por WebAudio (sin archivos de audio), con interruptor en el menú de pausa.
- **Siempre horizontal, aunque la rotación automática esté apagada:** el juego intenta el bloqueo nativo a paisaje al cargar, en cada gesto (primer toque/tecla), al volver a primer plano y al empezar cada nivel (plugin de Capacitor ScreenOrientation en la APK; si no, la API web `screen.orientation`). Si el bloqueo falla y el teléfono sigue en vertical, todo el juego se gira 90° con CSS (`#game-shell.rotated`) para que se vea en horizontal al girar el teléfono físicamente: el táctil (apuntado Kids, joystick, arrastre de botones) convierte las coordenadas al sistema girado y el aviso «Gira el teléfono» queda oculto. Mientras el giro CSS está activo, el giroscopio se desactiva (sus ejes no corresponden al juego) y se usan los botones; la preferencia guardada no cambia y el giro vuelve solo si el bloqueo nativo llega a funcionar.
- **Pantalla completa:** el juego ocupa todo el viewport; el HUD (pausa, nombre, LEVELS y SCORE, en pequeño) y los controles van superpuestos dentro del juego. El cielo, los árboles y el suelo se dibujan a lo ancho de toda la pantalla, sin franjas negras. Los menús (título, historia, niveles, pausa, fin de nivel) caben siempre en el área visible y la barra de instrucciones nunca los tapa.

## Modos de juego

Antes de jugar (Título → **Modo** → Historia → Niveles) se elige entre tres tarjetas en una sola fila, compactas para que se vean las tres sin desplazar en un teléfono en horizontal. La pantalla de título muestra el modo actual («MODO: NORMAL/KIDS/ADULTO»):

### MODO NORMAL
El juego actual, con flechas/joystick/giroscopio y **todos los límites del globo** (ver abajo).

### MODO KIDS (por apuntado)
El mismo juego y niveles, pensado para niños: **toca la pantalla y Pou va hacia donde apuntes**. Si apuntas a una parte alta, Pou flota automáticamente y se desplaza hacia allá; si apuntas a una parte baja (el suelo), camina sin flotar; al soltar el dedo, Pou deja de flotar y de moverse. En Kids las flechas y el joystick quedan ocultos (el apuntado los sustituye), pero SALTAR y FLOTAR siguen visibles y el teclado sigue funcionando. **En Kids no aplican los límites del globo**: no hay pinchos, túneles ni compuertas, la hitbox del globo es la normal y el control es directo, sin inercia.

### MODO ADULTO (🔥 el más difícil)
Para quien ya domina el juego: flotar gasta **aire** (~4 s seguidos, se recarga en el suelo), el **viento** empuja a Pou solo cuando flota, hay más pinchos y túneles desde antes, el globo es aún más grande (60×76) y el aire más lento (130 px/s). El score baja a 40/s. Los límites del globo de Normal aplican también aquí. La barra de aire y la dirección del viento se ven en el HUD.

## Límites del modo globo (modos NORMAL y ADULTO)

- **Tamaño y espacios estrechos.** Al inflarse como globo, Pou crece (hitbox de 40×52 a 54×68 en Normal y a 60×76 en Adulto). No cabe por los túneles bajos (hueco libre de 56 px: pasa andando en forma normal, pero el globo no); si intentas inflarte debajo de una losa, no se infla y avisa «¡No cabe el globo aquí!». El globo puede volar por encima de la losa.
- **Vulnerabilidad a obstáculos.** Los pinchos revientan el globo: aparece «¡POU SE REVENTÓ!» y hay que reintentar el nivel (score a 3000). En forma normal, tocar un pincho solo hace reaparecer a Pou en el inicio con −100 puntos, sin perder el nivel.
- **Falta de peso e inercia.** Flotando, Pou **no empuja cajas ni presiona el botón pesado** del suelo. Desde el nivel 6, una compuerta tapa la puerta de la casa: solo se abre si Pou en forma normal (o una caja) presiona el botón del suelo. La compuerta **queda abierta** una vez activada en ese intento del nivel.
- **Control de movimiento.** En el aire el desplazamiento es más lento (150 px/s en Normal, 130 px/s en Adulto) y con inercia: la velocidad se acerca al objetivo poco a poco, lo que dificulta frenar en seco cerca de peligros. En Adulto, además, el viento empuja a Pou mientras flota.

## Versión
**1.1.4** (package.json y título del juego): niveles estilo Red Ball 4 en Normal y Adulto (rampas/colinas, plataformas móviles horizontales, resortes, 3 estrellas coleccionables por nivel con contador en el HUD, puntos de control con bandera y puentes de madera; estilo visual de colinas verdes con borde redondeado y tierra con motas) y animación estilo Red Ball 4 en Kids (squash & stretch al caminar, al flotar y al aterrizar, inclinación al moverse, parpadeo y celebración al llegar a casa). Antes, 1.1.3: corrección real del icono de la app (`@capacitor/assets generate --android` en los workflows, porque `cap add android` no copia `assets/icon.png`). Antes, 1.1.2: icono de la app con el logo (Liam y Pou). Antes, 1.1.1: apertura siempre en horizontal aunque la rotación automática esté apagada (bloqueo nativo reintentado + giro CSS de 90° como respaldo, con táctil adaptado y giroscopio desactivado mientras el giro está activo). Antes, 1.1.0: modos Normal/Kids/Adulto, selección de modo justo después del título, línea de modo visible en el título y barra de aire + viento en Adulto.

## Controles
| Acción | Táctil (Android) | Teclado |
|---|---|---|
| Caminar | ◀ ▶ o joystick por arrastre (esquina inferior izquierda) | ← → |
| Saltar | SALTAR | ↑ (o Espacio) |
| Flotar (interruptor) | FLOTAR (tecla Z) | Z (X también funciona, como decía la página en español; la original es Z) |
| Apuntar (solo Kids) | Tocar el canvas: arriba = flotar hacia ahí, abajo = caminar | — |
| Pausa | ❚❚ (arriba a la izquierda) | Esc / P |

Los botones táctiles son grandes (≥60 px) y admiten **multi-toque simultáneo** (por ejemplo, caminar + flotar a la vez).

### Esquemas de control táctil (en Ajustes)
- **Flechas:** ◀ ▶ a la izquierda, SALTAR y FLOTAR a la derecha.
- **Arrastre:** en la esquina inferior izquierda aparece un joystick (base circular + perilla que sigue al dedo): al presionar y arrastrar, Pou se mueve según el desplazamiento horizontal (analógico, con zona muerta). A la derecha quedan solo FLOTAR y SALTAR. El teclado sigue funcionando en ambos esquemas.

### Personalizar los botones (en Ajustes → Editar controles)
Cada botón (Izquierda, Derecha, Saltar, Flotar y Joystick) se puede **arrastrar con el dedo** a su sitio y **cambiar de tamaño por separado** (− / +, de 0.7× a 1.6×, en pasos de 0.1). La posición (en % del área de juego) y el tamaño se guardan por botón en `localStorage` (`pou-btn-layout`) y se aplican al cargar. «Restablecer controles» borra ese guardado y vuelve a la posición y tamaño por defecto. En modo edición los botones no actúan como controles hasta tocar LISTO.

### Menú de pausa
El botón ❚❚ del HUD abre la pausa, que contiene: **CONTINUAR** (reanuda el juego y cierra el menú), **MÚSICA** (interruptor on/off), **AJUSTES**, **MODO** (vuelve a la selección de modo), **NIVELES** y **TÍTULO**. El récord se muestra en la pausa y en el selector de niveles.

### Mejora visual (estilo 2D)
Todo el juego se dibuja por código en 2D cartoon, sin assets externos: el canvas usa hasta DPR 3 para más nitidez; el fondo tiene sol con rayos, nubes detalladas, colinas, flores y mariposas animadas; las plataformas tienen hierba con briznas; la casa tiene chimenea con humo animado y flores junto a la puerta; Pou conserva el diseño de la foto de referencia (cuerpo beige en forma de pera, ojos enormes, boca abierta, brazos y pies).

## Giroscopio (opcional)
En los teléfonos que lo tienen, **flotar también se puede controlar inclinando el teléfono**: a los lados para moverte, hacia adelante para subir más rápido y hacia atrás para bajar. Para entrar y salir del modo globo se sigue usando el botón FLOTAR (o la tecla Z).
- Al empezar a jugar, si se detecta giroscopio aparece un **mensaje emergente** que explica cómo flotar con él y que se puede cambiar en Ajustes.
- En **Ajustes ⚙** (dentro del menú de pausa) se puede cambiar en cualquier momento entre **Giroscopio** y **Botones**. Si el teléfono no tiene giroscopio, o no se detecta, el juego usa los botones y la opción de giroscopio aparece desactivada.
- En modo giroscopio los botones ◀ ▶ y el joystick se ocultan (los sustituye la inclinación) y quedan SALTAR y FLOTAR. El teclado sigue funcionando igual en ambos modos.
- **Excepción:** mientras el juego está girado por CSS (rotación automática apagada y bloqueo nativo fallido), el giroscopio se desactiva y se usan los botones; en Ajustes se indica así. La preferencia no se pierde: el giro vuelve solo cuando el bloqueo a paisaje funcione.

## Desarrollo
- HTML5 Canvas y JavaScript Vanilla, sin framework de juego. Canvas interno 960×720 (4:3), con el fondo extendido a lo ancho de toda la pantalla.
- Archivos: `www/index.html`, `www/style.css`, `www/game.js`. Configuración opcional de Supabase en `www/supabase-config.js`.
- Capacitor permite empaquetar el juego web como aplicación Android (`com.pou.regresoacasa`). El bloqueo de orientación usa el plugin `@capacitor/screen-orientation` (^7.0.4, la última 7.x; se activa con `cap sync` en el build de Actions).

## Ejecutar localmente
Sirve la carpeta `www` con cualquier servidor estático (por ejemplo `npx serve www`) o abre `www/index.html`.

## Supabase (opcional)
Las migraciones están en `supabase/migrations/` (`user_progress` para el progreso por usuario con RLS). La app funciona sin configurarlo y guarda el progreso localmente. En `www/supabase-config.js` solo va la clave publicable/anon; nunca un `service_role`.

## APK Android
Cada push a `main` ejecuta el flujo `.github/workflows/compile-apk.yml`. Abre la pestaña Actions del repositorio y descarga el artifact `Pou-Regreso-A-Casa-Debug.apk` del workflow completado. El APK debug es de pruebas y no está firmado para distribución en Play Store.

### Guía de Instalación del APK en Android (Evitar Bloqueo de Play Protect)
1. Descarga `Pou-Regreso-A-Casa-Debug.apk` desde **Actions → ejecución completada → Artifacts**.
2. Transfiere el archivo al teléfono Android o ábrelo directamente desde el navegador/administrador de archivos.
3. Si Android bloquea la instalación por origen desconocido, entra en Ajustes desde el aviso y habilita **Permitir desde esta fuente** para la aplicación que abrió el APK.
4. Si Play Protect muestra una advertencia, lee el aviso y verifica que confías en el origen del archivo. No recomendamos desactivar Play Protect ni forzar la instalación de archivos no verificados. Si Android ofrece **Más detalles** y **Instalar de todos modos**, esa opción solo debe usarse si has comprobado el artefacto y aceptas el riesgo.
5. Vuelve al instalador y pulsa **Instalar**. Para evitar riesgos, instala únicamente el APK obtenido del artifact oficial de este repositorio.

## Publicación web
Vercel puede desplegar la raíz del repositorio como sitio estático. Los cambios en la rama de producción se publican automáticamente una vez vinculado el proyecto.
