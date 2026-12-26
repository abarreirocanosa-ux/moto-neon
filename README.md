# MOTO NEON

**[Jugar en el navegador](https://moto-neon-sepia.vercel.app/)** · [Código en GitHub](https://github.com/abarreirocanosa-ux/moto-neon)

Juego local de carreras de motos para navegador. Abre Jugar.cmd en Windows para iniciar Vite y abrir el juego. Conserva la ventana del servidor mientras juegas. Para detenerlo, pulsa Ctrl+C en esa ventana.

## Primera carrera

1. Selecciona cualquiera de los 22 titulares de 2026 desde la lista desplegable del estudio o con las flechas. Arrastra para girar la moto y usa la rueda del ratón o dos dedos para acercarte.
2. En Carrera rápida elige el circuito entre los 22 del [calendario de MotoGP 2026](https://www.motogp.com/en/news/2026/01/01/2026-motogp-calendar/755478). La vista previa muestra el trazado y un punto rojo en la meta. Valencia es la opción inicial. Se guardan la última selección y los récords de cada circuito. Elige las vueltas, la salida, los rivales y el ambiente. La primera partida propone tres vueltas con dirección asistida y cambio automático.
3. Pulsa Salir a pista y mantén el acelerador. Las luces rojas se apagan después de una espera variable.
4. Frena antes de entrar en curva y corrige la trazada hacia el interior. En lluvia hay menos agarre. Si llegas a la barrera, gira hacia el asfalto con el acelerador pulsado.
5. Al pasar por meta verás la posición y el tiempo. Los rivales que todavía no han llegado figuran en pista.

| Acción | Teclado | Tablet | Mando con asignación estándar |
|---|---|---|---|
| Girar | ← → o A D | Joystick izquierdo | Stick izquierdo |
| Gas | ↑ o W | GAS | RT / R2 |
| Freno | ↓, S o espacio | FRENO | LT / L2 |
| Subir y bajar marcha | E y Q | + y − | RB y LB |
| Pausa | P o Esc | II | Start |
| Menú | Flechas y Enter | Tocar | Cruceta y botón inferior |

En tablet horizontal, arrastra el joystick de la izquierda para inclinar la moto. La zona central permite pequeñas correcciones y al soltarlo se centra. Mantén GAS o FRENO con el pulgar derecho mientras giras. El navegador debe reconocer el mando mediante Gamepad API. La vibración depende del navegador y del hardware. En el menú puedes activar el audio. Los ajustes y mejores tiempos se guardan en localStorage para el origen del navegador. La dificultad adaptativa cambia entre carreras según tu posición final.

## Modos de juego

- Carrera rápida admite 1, 3 o 5 vueltas, con 21 rivales.
- Contrarreloj empieza con la moto en marcha. El crono se activa al cruzar la meta. Cada vuelta se divide en tres segmentos de igual longitud. La mejor vuelta sin salidas de pista deja un fantasma local por circuito, fabricante, ambiente y combinación de ayudas. El fantasma carece de colisiones.
- Fin de semana GP comienza con una vuelta de clasificación en solitario. Los 21 rivales completan sus vueltas simuladas por separado. Una salida de pista invalida tu vuelta. La parrilla se mantiene para el sprint de una vuelta y el GP de 1, 3 o 5 vueltas. La clasificación suma los puntos de ambas carreras y desempata por el resultado del GP. Al volver al menú termina el fin de semana.

Frenada asistida es opcional. En la aproximación a una curva se indican dirección, distancia y velocidad orientativa en el vértice. La barra de agarre estima el esfuerzo combinado de giro, frenada y aceleración. El aviso rojo indica que se ha superado la referencia de adherencia.

## Dificultad e incidentes

En Carrera rápida abre Rivales. Principiante, Amateur, Avanzado, Profesional y Élite cambian la reacción, el gas, la precisión de frenada y las decisiones de adelantamiento. Adaptativo cambia entre carreras según el resultado. Cada salida utiliza una semilla nueva.

El rebufo reduce la resistencia detrás de otra moto. Los rivales pueden pasarse de frenada, salir de pista y reincorporarse. Los impactos desplazan ambas motos, reducen su control por unos instantes y se oyen con el sonido activado. El mando vibra si es compatible. No hay caídas ni daños permanentes.

El resumen de meta cuenta tus contactos, salidas de pista y adelantamientos completados tras los primeros cinco segundos. Los récords de la física anterior se conservan aparte.

## Desarrollo y pruebas

- Vite, TypeScript y Three.js. Desarrollo con Node 26 y npm 11. En una instalación limpia, ejecuta npm.cmd ci.
- npm.cmd run dev inicia el servidor local. Abrir el HTML mediante file no carga los módulos.
- npm.cmd run build comprueba tipos y genera dist. npm.cmd run preview sirve esa compilación.
- node check-events.mjs prueba los modos completos en Edge con avance acelerado exclusivo de la prueba.
- npm.cmd test simula carreras, comprueba la recuperación y verifica la llegada de los 22 participantes en cada circuito.
- node check.mjs --production verifica el juego publicado sin credenciales. Comprueba el joystick en ambos sentidos, los pedales y la cancelación táctil.
- npm.cmd run test:browser usa Edge con Playwright sobre dist. Genera capturas en test-results. Simula el tacto y un mando estándar. Para probar en dispositivos reales hace falta servir la compilación por HTTPS con acceso desde esos dispositivos.
- `node check-models.mjs` carga los tres niveles de detalle de cada participante y genera una [comparativa de las cinco marcas](docs/motos.jpg).
- node texture.mjs genera la textura PNG de asfalto. La textura se comprime en disco, sin compresión específica de memoria gráfica.
- Los 22 trazados proceden de los [datos de eventos de MotoGP](https://api.motogp.pulselive.com/motogp/v1/events?seasonYear=2026). Cada entrada de circuits.ts incluye el enlace a su plano original, la longitud, el número de curvas y una secuencia de puntos desde la marca FL en el sentido de carrera. En Goiânia se han seguido las 14 curvas numeradas del plano. El juego incluye los datos locales y no depende del servicio durante la carrera.
- La planta se interpola y se ajusta a la longitud publicada. Los cambios de altura son aproximaciones artísticas. Las pistas comparten una anchura jugable de 14 m y modelos de boxes, gradas y barreras. Los colores, la vegetación y el horizonte dependen del entorno. Las gradas y los paneles de frenada se colocan en función de la curvatura.
- node inspect-track.mjs --all genera primeros planos del piloto y una [vista conjunta de los circuitos](test-results/circuitos.jpg). El botón del estudio permite ver la moto sola o con el piloto. Durante la carrera se animan los brazos, las piernas y el torso en función de la inclinación, la velocidad y la frenada.

## Modelos editables de Blender

Abre [MotoNeon.blend](blender/MotoNeon.blend) con Blender 5.3. La primera moto está delante de la cámara del estudio. Las otras 21 están detrás de la cámara. Usa la tecla Inicio en la vista 3D para encuadrarlas todas. Cada colección se identifica por modelo y dorsal. Dentro de cada una, `Motorcycle` y `Pilot` agrupan por separado la moto y el piloto. Puedes ocultar un grupo desde el explorador de la escena.

[![Vista de estudio de Blender](docs/blender.jpg)](docs/motos.jpg)

Las cinco carrocerías tienen distintas entradas de aire, alerones y colines. Comparten la base mecánica. Los pilotos combinan tres formas de torso y tres cascos. Las mallas comunes están vinculadas entre colecciones. Para editar una sola copia, haz que sus datos de malla sean de usuario único. Los colores y los textos de los dorsales se pueden editar por separado.

El juego usa los tres GLB de `public/models`. Selecciona las piezas de cada participante en `bike.ts`, añade la decoración en `livery.ts` y anima la postura por cinemática inversa en `equipment.ts`. El archivo de estudio contiene los colores base, las marcas y los dorsales. Los acabados completos se ven en el juego.

Para regenerar tanto el estudio como los GLB, modifica `model.py` o `paddock.py` y ejecuta desde la raíz con Node 26 disponible en el PATH.

```sh
blender -b --factory-startup --python-exit-code 1 -P model.py
```

El comando sobrescribe los archivos generados. Guarda las ediciones manuales del estudio con otro nombre. Cambiar solo el archivo de estudio no actualiza los GLB.

## Arquitectura

- season.ts recoge la parrilla de temporada. race.ts gestiona los participantes y el paso fijo a 120 Hz. ControlInput normaliza las entradas locales, remotas o de IA. La conexión multijugador queda pendiente.
- track.ts calcula la posición sobre el circuito. environment.ts construye pista, meteorología y estudio. bike.ts carga y anima los modelos.
- controls.ts agrupa teclado, punteros y mando. sound.ts sintetiza motores, ambiente y ruido de rodadura mediante Web Audio.
- main.ts gestiona pantallas, cámara, cronometraje y selección de WebGPU o WebGL 2. El modo automático ajusta la resolución y el detalle si bajan los FPS. Si WebGPU rinde por debajo de 23 FPS en una ventana de al menos 1,8 segundos, intenta continuar en WebGL 2. La selección manual de calidad desactiva este ajuste de rendimiento.
- Los nombres y dorsales se basan en la [lista de la FIM](https://www.fim-moto.com/fileadmin/user_upload/Documents/2026/FIM_Grand_Prix_World_Championship_-2026_Provisional_entry_list__15_January.pdf?t=1770465622). Se usan los 22 titulares sin invitados ni sustitutos. Los atributos de conducción son parámetros ficticios. Los avatares son originales y genéricos.
- Las motos se basan en las [decoraciones de 2026](https://www.motorsport.com/motogp/news/this-is-how-every-bike-on-the-2026-motogp-grid-looks/10794598/). El juego aplica las 12 decoraciones al cargar. Son interpretaciones visuales, sin afiliación oficial. Las tres fotos de refs se usan como referencia visual, sin incluirlas en dist. Las fotos originales se mantienen fuera del repositorio.
