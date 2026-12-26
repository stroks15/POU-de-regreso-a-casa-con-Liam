# Biblia de personajes 3D (v2.3.0)

Referencia de Edgar (imagen «POU 3D» compartida el 2026-12-25): Pou color
piel/durazno claro, cuerpo redondeado tipo gota/papa más ancho abajo, ojos
**enormes** redondos pegados con borde negro y pupilas negras grandes con
brillos blancos, boca pequeña en línea, bracitos y piecitos cortos del mismo
color, acabado 3D suave mate.

Enfoque tomado de Liz Videos: **identidad bloqueada por personaje** (cada uno
con diseño y color propio inconfundible, siempre igual en ambos juegos) y
**movimiento real**, aquí procedural en Three.js (`www/personajes3d.js`,
compartido por Regreso y La venganza): caminar con brazos y pies en
contramarcha, parpadeo, respiración (squash suave), mirada que sigue,
reacciones (boca abierta, brazos alzados, flotar como globo) y patas de
araña articuladas en la mutación. No es imagen plana animada ni modelo con
esqueleto: es rig procedural por pivotes (hombros, caderas, rodillas),
ligero para WebView móvil (geometrías compartidas, materiales por color,
sin luces dinámicas extra).

| Personaje | Color propio | Rasgos inconfundibles | Movimiento |
|---|---|---|---|
| **Pou** (Regreso) | Durazno `#eb9f66`, exacto de la referencia | Ojos enormes pegados, boca en línea, sin panza ni accesorios | Camina/corre en contramarcha, parpadea, respira, mira hacia donde va, abre la boca al apretarse, agita los brazos al flotar |
| **Bou** (La venganza) | Caramelo `#d98e52` | Panza crema, mejillas y brotecito verde en la punta | Saltitos de día; de noche muta: ojos rojos brillantes, dientes, boca abierta y 8 patas de araña articuladas |
| **Poulina** | Rosa pastel `#f0a4c0` | Moño magenta grande, pestañas, mejillas marcadas | Saltitos con balanceo del moño y parpadeo; araña en el final secreto |
| **Poucitos de la Torre** (8) | Ciruela grisáceo y paleta propia por cada uno (azul, verde, ocre, violeta, rojizo, turquesa, oliva) | Ojos rojos brillantes y cejas enojadas | Persiguen saltando con los brazos alzados y la mirada fija |
| **Pou gigante / jefe** (Torre zona 7) | Marrón oscuro `#77482f` | Cuernos cortos, dientes, ojos rojos, tamaño 2,1× | Avance pesado con balanceo lento y respiración profunda |
| **Jabalí naranja** (Regreso) | Naranja `#e86f0e` | Hocico, colmillos blancos, orejas puntiagudas, manchas, cola rizada | Trote con las cuatro patas en diagonal y rebote |
| **Popó secreta** (coleccionables y final) | Marrón `#7a4a26` | Espiral de tres pisos con carita sonriente | Gira y flota suave |

Reglas: ningún personaje cambia de color o rasgos entre juegos o días (la
mutación de Bou/Poulina es la única excepción, por historia); todo texto en
español; las colisiones, guardados y controles no dependen del modelo.

## Pou inflado y enemigos de Regreso (v2.2.0)
- **Pou inflado** (al flotar): como la imagen nueva de Edgar, cuerpo más redondo y grande, boca abierta grande marrón rojiza en forma de D, un bracito levantado saludando y luego ambos arriba, piecitos colgando; transición suave al inflarse/desinflarse.
- **Jabalí naranja**: patrulla su tramo.
- **Saltador verde**: salta con resorte amarillo.
- **Volador morado**: alas que aletean, cuida el aire.
- **Pinchos móviles grises**: bola metálica con pinchos que rueda rápido.
- **Perseguidor rojo con gorra azul**: te sigue dentro de su tramo.
- **Jefe Pou gigante marrón con cuernos**: custodia la casa al cerrar mundos.
