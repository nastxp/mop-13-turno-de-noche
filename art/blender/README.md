# Modelos de MOP-13 en Blender

Cada guion crea una familia de modelos con la API de Blender 5.3 (`pip install bpy`). No hace falta abrir la interfaz.

| Guion | Contenido |
|---|---|
| `kit.py` | Primitivas, materiales, sombreado horneado en los vértices, esqueletos y exportación |
| `grain.py` | Microrrelieve de los materiales (`grano.webp`) |
| `traje.py` | Conserje, tripulación, gorros, caras y sus animaciones |
| `equipo.py` | Herramientas y objetos que se llevan en las manos |
| `fauna.py`, `bestia.py` | Enemigos y jefes, con sus siete animaciones |
| `nave.py` | Muros, suelos, techos y puertas de las tres naves |
| `muebles.py` | Mobiliario, averías y objetos sueltos |
| `residuos.py` | Los 27 residuos |
| `retrato.py`, `tripulacion_ver.py` | Láminas de presentación |

El modelo del Rasgador reúne tres mallas en el mismo esqueleto. La base aparece en todas las variantes. El Centinela incorpora la coraza y el Ariete usa la cresta, los cuernos y las branquias. Para reconstruir solo esta familia ejecuta `blender --background --factory-startup --python-exit-code 1 --python art/blender/fauna.py -- invasor export` desde la raíz y después `node art/blender/compactar.mjs invasor`.

## Regenerar

```bash
cd art/blender
python3 grain.py                 # solo la primera vez
python3 traje.py export          # igual con equipo, fauna, nave, muebles y residuos
cd ../.. && node art/blender/compactar.mjs
```

La exportación escribe `glb/` y un `.blend` por familia. Ninguno de los dos se guarda en Git. `compactar.mjs` deja en `src/gfx/deck/models/` los archivos que usa el juego.

## Colores que cambia el juego

Los vértices guardan color, brillo, rugosidad, metal, tinte y dos números: la zona recoloreable y la capa de grano. Las zonas (`PAINT` en `kit.py`) coinciden con `Paint` en `src/gfx/deck/models.ts`. Así un mismo modelo sirve para todos los uniformes y para las tres naves.
