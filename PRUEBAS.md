# MOTO NEON · Validación local

## Resultados

La comprobación de TypeScript y la compilación Vite terminaron sin errores. Vite avisa del tamaño de los dos paquetes principales de Three.js y del juego. El módulo WebGPU se carga bajo demanda.

| Simulación | Puesto inicial | Dificultad | Pilotos en meta | Velocidad punta del jugador | Inclinación máxima |
|---|---:|---|---:|---:|---:|
| Mañana, 1 vuelta | 1 | Principiante | 22 | 251 km/h | 59° |
| Mediodía, 3 vueltas | 12 | Amateur | 22 | 281 km/h | 59° |
| Atardecer, 1 vuelta | 22 | Profesional | 22 | 251 km/h | 59° |
| Lluvia, 5 vueltas | 8 | Adaptativa | 22 | 261 km/h | 49° |

El piloto local de prueba usa entradas calculadas para corregir su trayectoria y frenar. La simulación se ejecuta en Node sin renderizado. La línea central mide aproximadamente 4.005 m. Se verificaron la continuidad en meta y la posibilidad de volver del borde con el acelerador y la dirección.

## Los 22 circuitos

El comando `npm.cmd test` ejecuta la prueba de Valencia y recorre las 22 sedes del calendario en una sola sesión. En cada pista se verifica el cierre del recorrido, la longitud con un margen de tres metros y la disponibilidad de velocidades de referencia en seco y mojado. Se simula una vuelta con 22 participantes controlados por IA y una semilla fija. Los 484 participantes de estas 22 simulaciones completaron el recorrido. La prueba cubre un ambiente por sede, alternando entre los cuatro disponibles.

## Modos y dificultad

Con la semilla 31 se compara el tiempo medio de los 22 pilotos de IA en Valencia en seco y lluvia, Brno y Silverstone en seco. Se comprueba que los niveles fijos sean progresivamente más rápidos. La simulación también verifica los puntos, el orden de parrilla, los tres parciales y el registro del fantasma. Ejecutar `node test-events.mjs`.

`node check-events.mjs` prueba una vuelta lanzada con frenada asistida, guardado del fantasma, repetición, pausa, reinicio, clasificación, sprint y GP. Acelera el reloj local de simulación y cede el control del piloto a la IA durante las dos carreras. Este atajo se añade al compilar la prueba en memoria y queda fuera de producción.

## Navegador

Con Edge sin ventana se comprueban la selección de los 22 circuitos disponibles, la previsualización, el cambio de piloto, los niveles, la parrilla de salida, la aceleración, la pausa y la vuelta a Valencia sin recargar la página. El caso de Lusail con lluvia usa WebGL y dos contactos táctiles simulados. El de Silverstone inicia con WebGPU cuando está disponible y usa un mando simulado. La medición de 120 fotogramas de requestAnimationFrame al inicio de carrera se imprime con el motor activo. No mide la frecuencia de presentación por hardware ni el rendimiento sostenido de una carrera completa.

## Parrilla 2026

Se han comprobado 22 nombres, 22 dorsales únicos, 11 escuderías, cinco fabricantes y 12 combinaciones de equipo y patrocinador. Las dos LCR tienen acabados diferentes. La simulación confirma que se puede seleccionar cualquiera de los titulares. La prueba de navegador recorre las doce decoraciones en el estudio.

## Modelos de Blender

Se abrió `blender/MotoNeon.blend` en Blender 5.3.1 y se comprobaron las 22 colecciones, con 19 piezas de malla cada una. La escena también contiene un plano para recibir las sombras del estudio.

`node check-models.mjs` verifica las cinco carrocerías, tres torsos y tres cascos en cada GLB. En Edge ensambla la parrilla completa y prueba una postura de curva en los tres niveles de detalle. Los máximos visibles por conjunto, incluida la sombra de contacto, fueron 147.286, 44.506 y 8.706 triángulos. La [comparativa](docs/motos.jpg) muestra las vistas lateral, delantera y trasera de cada marca en Three.js.

## Capturas generadas por check.mjs

- [Modelo y estudio](test-results/WebGLmenu.jpg) y [vista vertical](test-results/WebGLportrait.jpg)
- [Selección de carrera](test-results/WebGPUconfig.jpg)
- [Parrilla y semáforo](test-results/WebGPUgrid.jpg)
- [Lluvia y controles táctiles](test-results/WebGLrace.jpg)
- [Cámara trasera en carrera](test-results/WebGPUstraight.jpg)

## Inspección adicional

[Piloto](test-results/piloto.jpg) · [Casco](test-results/casco.jpg) · [Vista conjunta de las 22 pistas](test-results/circuitos.jpg)

[Tribuna](test-results/tribuna.jpg) · [Boxes](test-results/boxes.jpg) · [Curva al atardecer](test-results/curva.jpg) · [Pista](test-results/pista.jpg)

Estas vistas se han generado con node inspect-track.mjs --all en posiciones fijas para comprobar la geometría. Durante la carrera se conserva la cámara trasera.

## Pendientes de validación física

- iPad con Safari y tablet Android con Chrome, incluidos pantalla táctil y rendimiento sostenido.
- Mandos Xbox, PlayStation y genéricos con sus asignaciones y motores de vibración.
- Evaluación auditiva de la mezcla y calibración de la dirección por el jugador.
- Contraste con el vídeo cuando se disponga del archivo. La altura del terreno, la decoración del circuito y la respuesta física son aproximaciones para el juego.
