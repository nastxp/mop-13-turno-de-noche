# MOP-13 · Un turno, dos cámaras

**29 de diciembre de 2026** · Aplicación de GÉNESIS al renderizado de Cubierta 3D y POV. En Historia, elige Aurora y usa la semilla `ORBITA`. Acércate a la estación de limpieza y pulsa `C` para mirar el pasillo desde el casco. En móvil puedes hacer el cambio en la pausa.

| Cámara | Antes · `becafd9` | Perfil único |
|---|---|---|
| Cubierta 3D | ![Estación original](img/antes-cubierta.webp) | ![Estación con lona, monitor y suelo pulido](img/cubierta.webp) |
| POV | ![Pasillo original](img/antes-pov.webp) | ![Pasillo con conducciones, reflejos y niebla local](img/pov.webp) |

Capturas del motor tomadas sin interfaz, con posición, orientación y zoom controlados. La base mide 960 × 557 y las capturas finales 1280 × 720. Sirven para comparar el contenido y la iluminación. La densidad de píxeles difiere.

## 1. Gestionar el conocimiento

En la revisión de partida ya había personajes de Blender con esqueleto, animaciones, materiales PBR y niebla de distancia. La altura de la cámara aérea bastaba para escoger la geometría lejana del personaje. El ajuste de accesibilidad quitaba sombras y detalle. La resolución podía caer hasta el 64 % en cada eje. El objetivo fue hacer legibles la herramienta, la suciedad y las averías desde ambas cámaras, sin cambiar el turno, el guardado ni el protocolo de red.

## 2. Explorar posibilidades

| Alternativa | Beneficio | Límite |
|---|---|---|
| Mantener la versión de partida | Menor coste de GPU | La cámara aún modifica el detalle del conserje |
| Corregir distancias y resolución | Mejora inmediata de nitidez | El entorno no reacciona al trabajo |
| Hornear iluminación y reflejos en Blender | Coste estable en ejecución | La imagen puede contradecir un apagón o una fuga |
| Añadir posprocesado de pantalla completa | Efectos uniformes | Más memoria y pérdida de referencias fuera del encuadre |
| Reutilizar la escena y los datos del turno | Señales de peligro coherentes, tela simulada y reflejo del suelo | Requiere una segunda vista acotada para el reflejo |

## 3. Negar las limitaciones asumidas

El modelo de mayor detalle ya estaba en el juego. Se corrigió la distancia tomando como referencia al jugador y conservando la simplificación geométrica para objetos remotos. Se separó la reducción de movimiento de la definición. Los fallos que se buscaban eran manos sin cuerpo en el reflejo, rótulos tapados, niebla sobre la herramienta, agua que sigue cayendo sin gravedad y pérdida de control durante los cambios de cámara.

## 4. Enlazar los sistemas

| Técnica | Señal que ve el jugador | Implementación en `src/gfx/deck/` |
|---|---|---|
| Tela | El paño junto a cada estación cae, se mueve con la ventilación y se eleva sin gravedad | `fabric.ts` usa una malla de 176 vértices, anclajes y restricciones a 90 pasos por segundo simulado |
| Geometría procedural | Cables curvos entre cuadernas y guías que se interrumpen ante las puertas | `parts.ts`, `atmosphere.ts`, `ship.ts` |
| Esqueleto | La tripulación gira cabeza y torso al pasar cerca un conserje visible en la misma sala, con prioridad para el trabajo y el pánico | `crew.ts`, `people.ts`, `rig.ts` |
| PBR | Microrrelieve filtrado, visera tintada y brillo distinto en el metal y en el jardín | `models.ts`, `reflection.ts` |
| Mapas emisivos | Los monitores muestran energía, oxígeno y alertas. La textura cambia al variar la lectura | `surfaces.ts`, `atmosphere.ts` |
| Niebla volumétrica | Las luminarias iluminan volúmenes locales con partículas suspendidas | `models.ts` integra la densidad hasta la superficie visible en tres volúmenes. Se combina con la niebla de distancia |
| Lluvia | Las gotas de tuberías y bancales pasan de caer a flotar al perder la gravedad | `ship.ts`, `atmosphere.ts`, `effects.ts` |
| Reflejos planares | El charco tiene ondas y el rastro de la fregona pierde brillo conforme se seca | `reflection.ts` comparte un plano por vista, con un máximo de ocho zonas húmedas de detalle simultáneas |

## 5. Simular y experimentar

| Apagón en Aurora | Fuga sin gravedad |
|---|---|
| ![Iluminación de reserva](img/apagon.webp) | ![Gotas suspendidas en el jardín](img/gravedad.webp) |

- Se inspeccionaron las dos cámaras en Aurora y Fragua, además de [Nexo en vertical](img/nexo-vertical.webp). En Aurora se provocaron en local un apagón, una fuga y una pérdida de gravedad. Las seis lecturas de WebGL, incluido el bancal, devolvieron cero errores.
- Se integró la lona durante 23 segundos simulados con pasos de 20, 30, 60 y 120 Hz, alternando dos veces la gravedad. Los 11 puntos superiores permanecieron fijos, los vértices se mantuvieron finitos y una actualización en pausa dejó las posiciones intactas. En el monitor, dos estados distintos y un estado repetido dieron lugar a dos actualizaciones de textura.
- `npm run build` valida TypeScript, prepara el cliente y comprueba el contenido de Hostinger. `node deploy/smoke.cjs server.js` arranca un servidor local y prueba la portada, el estado y una sesión de sala.
- `node --test tests/world.test.mjs tests/adviser.test.mjs tests/deploy.test.mjs` incluye la forma del plano, el secado, la congelación, el parche de reparación y la retirada del brillo en ingravidez. El caso de cambio de cámaras en `tests/game.test.mjs` revisa el estado de WebGL, las sombras, la lona, la resolución y la limpieza efectiva de una mancha en POV.

## 6. Iterar y perfeccionar

Se atenuó el reflejo antes del final del pasillo. Se excluyeron los brazos recortados de POV y el propio suelo de la segunda cámara. Se redujo la niebla en los primeros centímetros para conservar el contraste del guante. El riego se fijó al tubo de cada bancal y desaparece al bajar el mueble. Las guías de tránsito quedan fuera de los umbrales.

La comparación orientativa de diseño usa los pesos de GÉNESIS v1.0. La confianza es media para las funciones comprobadas y baja para el coste en dispositivos físicos. El índice expresa una estimación técnica del cambio visual. El impacto comercial y la satisfacción de jugadores siguen sin medirse.

| Dimensión | Peso | Antes | Después | Motivo |
|---|---:|---:|---:|---|
| Originalidad | 15 % | 6 | 8 | El trabajo de limpieza modifica el reflejo y el estado de la nave afecta al entorno |
| Utilidad | 20 % | 6 | 8 | El monitor y el rastro húmedo dan información dentro de la escena |
| Viabilidad | 15 % | 8 | 7 | La segunda cámara exige más GPU |
| Simplicidad | 10 % | 7 | 7 | Se conserva un solo ajuste con más código de renderizado |
| Impacto | 20 % | 6 | 7 | Hay diferencias visibles en ambos encuadres |
| Escalabilidad | 10 % | 7 | 6 | El coste de los reflejos crece con la geometría visible |
| Adaptabilidad | 10 % | 7 | 8 | Las tres naves comparten los cambios y conservan sus materiales |
| **Índice ponderado** | **100 %** | **66/100** | **73,5/100** | Valoración del diseño sin prueba de preferencia con jugadores |

## 7. Sintetizar y simplificar

Un perfil gráfico para ambas cámaras. El límite de imagen es de 8 294 400 píxeles o el máximo físico de textura admitido. Las sombras usan 2048 × 2048 y el reflejo hasta 1440 píxeles en el eje largo. Si queda un fotograma pendiente, WebGL puede omitir un envío mientras Phaser procesa los controles. Los dos módulos JavaScript modificados pasan de 380 937 a 392 417 bytes en total con gzip -9 sin metadatos. Se reutilizan las dependencias y los modelos del proyecto.

Las pruebas de Chromium con SwiftShader sirven para detectar fallos funcionales y visuales. Antes de fijar requisitos de PC o afirmar una tasa de imágenes por segundo, hay que medir fotogramas, memoria y temperatura en GPU física, incluido Safari en iPhone, con un turno completo y varios jugadores.
