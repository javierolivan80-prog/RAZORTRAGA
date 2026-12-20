# ANIMATION_SPEC — Módulo de animaciones, símbolos y efectos (Nebula Rift)

> Estado: **especificación aprobada por escrito antes de implementar**. Se implementa por grupos (§13) y cada grupo se
> enseña y espera aprobación. Todo el arte, las animaciones y los efectos son **originales**; la referencia visual
> (ritmo y calidad de un slot comercial moderno) no implica copiar ningún diseño ni asset.
>
> Las animaciones son **presentación pura**: reciben el `RoundResult` ya calculado por el motor y no deciden premios
> (`engine/` no se toca). Ningún efecto está mezclado con la lógica de premios: el presentador emite
> **eventos de presentación** y los directores de FX/audio los consumen.

## 0. Decisiones técnicas

| Tema                 | Decisión                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Render               | **PixiJS v8** (WebGL). Sustituye al Canvas 2D de la versión anterior. Mundo lógico fijo de 1000×1000 escalado al tamaño del contenedor.                                                                                                                                                                                                                                                                                                       |
| Tiempo               | Todo basado en **delta time** (`app.ticker`). Nada de `setTimeout` dentro de las animaciones de la rejilla.                                                                                                                                                                                                                                                                                                                                   |
| Motor de animación   | `ui/anim/`: `Animator` (tweens, secuencias, paralelas, prioridades, cancelación, `timeScale`, _cues_ para audio). Puro TypeScript, sin Pixi, **testeable con vitest**.                                                                                                                                                                                                                                                                        |
| Rodillos             | `ReelMotion` (puro, analítico, testeable) + `ReelColumn` (Pixi). Los símbolos que se ven girar son **los de la tira real** del motor; el aterrizaje coincide exactamente con `stops[r]`.                                                                                                                                                                                                                                                      |
| Símbolos             | Texturas vectoriales originales (`ui/symbols.ts`) rasterizadas una vez; cada símbolo es un `SymbolActor` con máquina de estados (Grupo 2).                                                                                                                                                                                                                                                                                                    |
| FX                   | `ui/fx/`: pool de partículas (sprites reciclados, tope por calidad), destellos, resplandores, ondas, rayos, trazos, vibración, transiciones de luz.                                                                                                                                                                                                                                                                                           |
| Eventos              | `PresentationEvent` (bus tipado). Los mismos eventos disparan FX y sonido (sincronía con el instante visual).                                                                                                                                                                                                                                                                                                                                 |
| Calidad              | `alta` / `baja` (+ `auto`). Baja: sin filtro de desenfoque (se sustituye por estiramiento + trazos), 35 % de partículas, sin rayos. `prefers-reduced-motion`: sin giro continuo, sin vibración ni partículas.                                                                                                                                                                                                                                 |
| Configuración        | `ui/anim/config.ts` (`AnimConfig`): velocidades, aceleración, duraciones, rebotes, escalonado, intensidades. Cambiar una animación = cambiar config, no el motor.                                                                                                                                                                                                                                                                             |
| Mecánica de cascadas | **El motor matemático no tiene cascadas** (los premios no hacen caer símbolos) y no se añaden: sería cambiar el juego. El sistema de caída/reaparición (§4) se implementa y se usa en las mecánicas que _sí_ existen: el **descenso de las columnas de misterio** (cada tirada de bonus) y los símbolos revelados. Si el motor emitiera cascadas, cada una usaría su propia secuencia (el sistema ya las soporta y la galería las demuestra). |

## 1. Eventos de presentación (contrato presentador → FX/audio)

| Evento                          | Se emite cuando                                       | Consumidores                                                                                           |
| ------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `spinStart`                     | Empieza el giro de una fase                           | Audio (`spin`), FX (arranque de trazos)                                                                |
| `reelAccelerated {reel}`        | El rodillo alcanza la velocidad máxima                | FX (trazos al 100 %)                                                                                   |
| `reelStop {reel, symbols}`      | **Impacto** del rodillo al frenar (inicio del rebote) | Audio (`stop`), FX (onda + polvo + vibración leve), Símbolos (`Enter`→`Idle`; scatter/wild reaccionan) |
| `allReelsStopped`               | Último rodillo asentado                               | Presentador (continúa la secuencia)                                                                    |
| `mysteryAppear {cells}`         | Aparecen interrogaciones                              | Símbolos (`Enter` misterio), FX (destellos)                                                            |
| `mysteryReveal {cells, symbol}` | Instante de la transformación                         | Audio (`reveal`), FX (explosión de luz), Símbolos (`Transform`)                                        |
| `symbolsHighlight {cells}`      | Hay premio de línea                                   | Símbolos (`Highlight`/`Win`), FX (resplandor)                                                          |
| `symbolsExit {cells}`           | Los símbolos ganadores salen                          | Símbolos (`Exit`)                                                                                      |
| `symbolsFall {moves}`           | Hay caída (descenso de pila / cascada)                | Símbolos (trayectorias + rebote)                                                                       |
| `bonusTrigger {kind}`           | Se activa un bonus                                    | Transición, Audio (`bonus`), FX                                                                        |
| `bonusSpin {index, multiplier}` | Cada tirada gratis                                    | HUD, FX                                                                                                |
| `multiplierUp {from, to}`       | El multiplicador sube                                 | FX (impacto + contador), Audio                                                                         |
| `winCount {tier, total}`        | Comienza el conteo del premio                         | FX (por nivel), Audio (`tick`/fanfarria)                                                               |
| `bonusEnd {total}`              | Cierre del bonus                                      | Transición, premio total                                                                               |

## 2. Rodillos (Grupo 1)

Cada rodillo es **independiente** (su propio reloj, plan y `ReelMotion`). Parámetros (todos en `AnimConfig.reels`):

| Parámetro    | Valor por defecto | Significado                                                                                        |
| ------------ | ----------------- | -------------------------------------------------------------------------------------------------- |
| `maxSpeed`   | 22 celdas/s       | Velocidad de crucero                                                                               |
| `accelTime`  | 0,38 s            | Aceleración progresiva (perfil _smoothstep_ de velocidad)                                          |
| `minCruise`  | 0,45 s            | Crucero mínimo antes de poder parar                                                                |
| `stagger`    | 0,26 s            | Retardo de parada entre rodillos consecutivos                                                      |
| `decelTime`  | 0,62 s            | Frenada (perfil de velocidad cuadrático: `v = vmax·(1−u)²`, equivale a _easeOutCubic_ en posición) |
| `overshoot`  | 0,16 celdas       | Rebote: el rodillo pasa y vuelve                                                                   |
| `bounceTime` | 0,26 s            | Duración del rebote (`sin(πu)`, velocidad 0 al empezar y al acabar)                                |
| `blurMax`    | 9 px              | Desenfoque vertical máximo (proporcional a la velocidad)                                           |

**Fases** (por rodillo): `idle → accel → cruise → decel → bounce → idle`.

- **Continuidad sin cortes:** el recorrido es un desplazamiento continuo `p(t)` por una secuencia infinita: arriba de la ventana inicial están los símbolos visibles _antes_ del giro; después, la **tira real** del conjunto de rodillos de la fase, que termina exactamente en `stops[r]`. Nunca hay cambios de textura visibles ni saltos.
- **Distancia entera:** la distancia total se redondea a un nº entero de celdas ajustando la velocidad efectiva (`vEff`), de modo que el aterrizaje es exacto (se testea con fast-check).
- **Sensación de velocidad y profundidad:** desenfoque dinámico (`BlurFilter` vertical ∝ velocidad), trazos de velocidad (TilingSprite con parallax más rápido que los símbolos), estiramiento vertical de los símbolos, viñeta superior/inferior (profundidad) y ligera reducción de escala/brillo con la velocidad.
- **Impacto de parada (`reelStop`):** onda de choque en la base del rodillo, nube de polvo (partículas), destello breve de la columna y micro-vibración del mundo; el sonido `stop` suena en ese mismo instante.
- **Sincronización con el motor:** el plan del rodillo usa `stops[r]` y la tira de `reelSet`; un test compara los símbolos visibles tras asentarse con `stage.reelGrid`.
- **Modos:** `instant` (velocidad 0 / modo turbo): sin animación, resultado directo; `accelerate` (clic durante el giro): `timeScale` ×12 (distancias intactas); movimiento reducido: sin giro continuo (fundido corto).
- **Columnas cubiertas** por pilas de misterio (bonus): permanecen estáticas mientras el resto gira.

## 3. Símbolos: sistema de estados (Grupo 2)

Cada celda tiene un `SymbolActor` con estados **Idle · Enter · Active · Highlight · Win · Transform · Exit**.
Transiciones permitidas: `Enter→Idle`, `Idle→Active|Highlight|Win|Transform|Exit`, `Highlight→Win|Idle`, `Win→Exit|Idle`, `Transform→Idle`, `Exit→(destruido/reciclado)`. Una transición ilegal es un error (testeado).

Cada símbolo tiene **personalidad propia** (no se reutiliza un mismo efecto):

| Símbolo                         | Idle                                   | Enter                                      | Active/Highlight               | Win                                              | Exit                             |
| ------------------------------- | -------------------------------------- | ------------------------------------------ | ------------------------------ | ------------------------------------------------ | -------------------------------- |
| Planeta (alto)                  | Anillo oscila y planeta respira (±2 %) | Cae y gira el anillo                       | Anillo brilla, pulso de escala | Anillo orbita rápido + halo naranja              | Se desvanece en polvo de anillos |
| Luna (alto)                     | Balanceo suave ±3° + crateras brillan  | Aparece creciendo desde fina               | Fase "se llena" (luz)          | Resplandor plateado pulsante                     | Eclipse (se oscurece y encoge)   |
| Cohete (alto)                   | Vibración de motor + llama parpadea    | Entra en picado                            | Llama intensa + estela         | Despega en diagonal con estela y vuelve          | Sale disparado hacia arriba      |
| Estrella (alto)                 | Titileo (escala/brillo)                | Aparece con destello cruzado               | Rayos giran                    | Supernova (rayos + giro)                         | Colapsa en chispas               |
| Cristal (bajo)                  | Reflejos barren la faceta              | Cae con brillo                             | Facetas destellan              | Refracciones arcoíris                            | Se astilla en fragmentos         |
| Engranaje (bajo)                | Rotación lenta                         | Rueda al entrar                            | Gira rápido                    | Gira + chispas                                   | Se desmonta (rotación + fade)    |
| Antena (bajo)                   | Ondas concéntricas                     | Despliega                                  | Ondas fuertes                  | Emite ondas expansivas                           | Se pliega                        |
| Cápsula (bajo)                  | Balanceo + brillo                      | Rebota al entrar                           | Brilla                         | Se abre brevemente (luz)                         | Salta y se desvanece             |
| **Comodín** (agujero negro)     | Disco gira, anillo de acreción         | **Entrada destacada**: implosión de luz    | Distorsión + halo morado       | Absorbe a los vecinos (succión) + pulso          | Colapso con flash                |
| **Misterio** (nebulosa)         | Remolino + "?" que respira             | Se condensa desde partículas               | Pulso previo a la revelación   | —                                                | Se disuelve en la revelación     |
| **Cometa** (premio instantáneo) | Cola ondulante                         | Cruza la celda                             | Cola larga + chispas           | Muestra el importe (escala + rebote)             | Sale en estela                   |
| **Baliza** (scatter)            | Pulsación de ondas                     | **Aparición llamativa**: destello + rebote | Ondas fuertes + resonancia     | Reacción al activarse: todas laten sincronizadas | —                                |
| **Baliza prima**                | Igual, más intensa y dorada            | Idem + anillo                              | Idem                           | Idem                                             | —                                |
| Polvo (bloqueador)              | Motas flotan                           | Aparece sin énfasis                        | —                              | —                                                | Se disipa                        |

Símbolos **multiplicadores**: aparecen en el HUD y como fichas "xN" (impacto: escala 0→1,4→1, onda, número con contador). Los símbolos de bonificación son la Baliza/Baliza prima.

## 4. Caída y reaparición (Grupo 3)

`FallSystem` mueve símbolos con **trayectoria propia** (gravedad con rebote al aterrizar), sin cambiar celdas instantáneamente:

1. **Celebración** de los ganadores (`Highlight→Win`, ~0,6 s) con las demás celdas atenuadas.
2. **Salida** progresiva (`Exit`, 0,35–0,5 s según símbolo), con partículas propias.
3. **Caída:** los de arriba descienden a los huecos (`t = √(2d/g)`, `g` configurable; escalonado por columna de 40 ms).
4. **Reaparición:** los nuevos entran desde fuera de pantalla por arriba.
5. **Aterrizaje:** rebote (`easeOutBounce` reducido, 2 rebotes) + micro-compresión (squash).
6. Cada cascada = **su propia secuencia** (`FallSequence`); la siguiente no empieza hasta que la anterior asienta (sin solapes).

Uso real en el juego: **descenso de pilas** del bonus: la pila baja una fila por tirada; la fila superior desaparece por la base con `Exit`, y los símbolos revelados debajo caen/aparecen con la misma trayectoria.

## 5. Misterio y revelación (Grupo 3)

Secuencia (por interrogación, y coordinada entre todas las celdas misterio de la fase, con escalonado ≤ 60 ms entre celdas):

| Paso               | Tiempo                                                       | Qué ocurre                                                                                                                                   |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Entrada            | 0,45 s                                                       | Se condensa con partículas desde los bordes (escala 0→1,15→1, rotación 90°→0)                                                                |
| Suspense           | 0,70 s                                                       | Balanceo, pulsación creciente (frecuencia ↑), halo violeta, partículas orbitando                                                             |
| Pre-revelación     | 0,25 s                                                       | Compresión (escala 0,85) + vibración + luz que sube                                                                                          |
| **Transformación** | 0,55 s                                                       | **Giro 3D simulado (escala X 1→0→1)**, escala 1→1,35→1, el símbolo resultante aparece con _cross-fade progresivo_ (nunca cambio instantáneo) |
| Impacto            | 0,40 s                                                       | Destello blanco + onda de choque + explosión de partículas del color del símbolo + vibración                                                 |
| Sonido             | en el instante exacto de la transformación (`mysteryReveal`) |                                                                                                                                              |

Escalonado: modo "coordinado" (todas a la vez) para ≤ 3 celdas; "escalonado" (60 ms) para más, siguiendo el orden rodillo→fila.

## 6. Bonus (Grupo 4)

| Secuencia               | Duración   | Descripción                                                                                   |
| ----------------------- | ---------- | --------------------------------------------------------------------------------------------- |
| Activación              | 1,6 s      | Los dispersores laten sincronizados, la rejilla se atenúa, rayos de luz desde las balizas     |
| Transición a bonus      | 1,2 s      | Barrido de luz + cambio de paleta (fondo pasa de azul a violeta/dorado), onda desde el centro |
| Presentación de tiradas | 1,4 s      | Panel "FREE SPINS" con contador animado y partículas (distinto para SFS: dorado, más intenso) |
| Cada tirada             | variable   | Giro normal de rodillos con columnas cubiertas; marcador de tirada y multiplicador            |
| Subida de multiplicador | 0,9 s      | Ficha `xN` crece, impacto, onda, el número cuenta de N a N+2                                  |
| Acumulación de premios  | por tirada | Marcador `TOTAL` sube con contador; destellos al sumar                                        |
| Cierre                  | 1,2 s      | Transición inversa (paleta vuelve), atenuación                                                |
| Total final             | 2–5 s      | Presentación del total con la celebración del nivel correspondiente                           |

Se distingue claramente del giro normal: **paleta, fondo, marco, música/sonido y HUD** cambian durante todo el bonus.

## 7. Premios (Grupo 4)

Niveles (ya implementados en lógica): `win` (>1×coste), `nice` (≥5×), `big` (≥20×), `mega` (≥100×), `max` (≥1000× o tope).

| Nivel | Contador                                              | Partículas              | Otros                                         |
| ----- | ----------------------------------------------------- | ----------------------- | --------------------------------------------- |
| none  | — (sin fanfarria si el premio ≤ coste; mensaje veraz) | —                       | —                                             |
| win   | 0,7 s                                                 | 40 chispas              | Resaltado ganadores                           |
| nice  | 1,4 s                                                 | 80 + monedas            | Onda, vibración leve                          |
| big   | 2,4 s                                                 | 120 + lluvia de monedas | Rayos, vibración media, panel central         |
| mega  | 3,6 s                                                 | 200 + lluvia + fuegos   | Rayos, vibración, destello, transición de luz |
| max   | 5 s                                                   | 300 + todo              | Todo + múltiples ondas                        |

Reglas: el contador y los efectos **no tapan** la rejilla (panel superior; en `big+` el panel central es semitransparente y se retira antes de mostrar el desglose); siempre se ve qué celdas pagan (atenuación del resto + resplandor).

## 8. Sistema de efectos reutilizable (Grupo 1)

`FxSystem` (ninguna función de FX conoce premios ni reglas):

| Efecto                      | API                            | Descripción                                                                                  |
| --------------------------- | ------------------------------ | -------------------------------------------------------------------------------------------- |
| Partículas                  | `burst`, `rain`, `stream`      | Pool de sprites (tope por calidad), mezcla aditiva, gravedad, vida, escala/alfa interpolados |
| Destellos                   | `flash`                        | Rectángulo/estrella aditivo con fundido                                                      |
| Resplandores                | `glow`                         | Sprite radial pulsante anclado a una posición                                                |
| Ondas de impacto            | `shockwave`                    | Anillo que se expande y se desvanece                                                         |
| Explosiones de luz          | `lightBurst`                   | Rayos giratorios + núcleo                                                                    |
| Trazos de movimiento        | `trail` + `ReelColumn.streaks` | Estelas                                                                                      |
| Desenfoque dinámico         | `BlurFilter` ∝ velocidad       | Rodillos y transiciones                                                                      |
| Vibraciones                 | `shake`                        | Amplitud con decaimiento, controlada, desactivada en movimiento reducido                     |
| Transiciones de iluminación | `tint`                         | Fundido de color global (bonus)                                                              |
| Profundidad                 | viñeta + parallax              | Rodillos                                                                                     |

## 9. Motor de animaciones (Grupo 1)

| Requisito          | Implementación                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| Delta time         | `Animator.update(dt)` desde `app.ticker`                                                               |
| Easing             | `linear, quad/cubic/quart/quint, sine, expo, back, elastic, bounce` (in/out/inOut)                     |
| Secuencias         | `await a.sequence(...)` y `a.tween(...).done` encadenables                                             |
| Paralelas          | `a.parallel(...)`                                                                                      |
| Velocidad          | `timeScale` global y por animación                                                                     |
| Cancelación segura | `handle.cancel()`, `cancelTag(tag)`; los `done` se resuelven con `false` (no quedan promesas colgadas) |
| Prioridades        | Cada tween tiene prioridad; `cancelBelow(p)` y `finishAll(minPriority)` (modo acelerar)                |
| Audio              | `cue(delay, cb)` y eventos de presentación en el mismo fotograma que el impacto visual                 |
| Limpieza           | `Animator.clear()`; pool de partículas con tope; `destroy()` de texturas/containers al salir           |

## 10. Rendimiento y calidad (todos los grupos)

Objetivo: 60 fps. Medición en Chromium headless (WebGL por software = peor caso) y reporte de ms/fotograma p95. Baja calidad: sin filtros, ≤ 35 % partículas. Sin duplicados de símbolos (test: el nº de sprites por rodillo es constante), sin parpadeos (los sprites se reciclan, no se recrean), capas con orden z fijo: `fondo < rodillos < overlay < símbolos activos < FX < UI`.

## 11. Galería de pruebas (`/gallery.html`)

Cada botón **emite el mismo evento real** que usa el juego (no hay efectos "de adorno"). Cada animación se puede reproducir varias veces. El estado se expone en `data-testid="gallery-status"` para los tests E2E.

| Botón                                                                                        | Grupo | Evento / acción real                                               |
| -------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------ |
| Giro de rodillos                                                                             | 1     | `spin` (todos) con parada automática                               |
| Parada de rodillos                                                                           | 1     | Giro largo y parada escalonada sobre resultado del motor (semilla) |
| Parada individual                                                                            | 1     | Parada del rodillo elegido                                         |
| Partículas / Destello / Resplandor / Onda / Explosión de luz / Vibración / Lluvia de monedas | 1     | `FxSystem.*` (los mismos que usa el presentador)                   |
| Entrada de símbolos · Wild · Scatter                                                         | 2     | `Enter`, `Win`… de `SymbolActor`                                   |
| Caída de símbolos · Desaparición de ganadores                                                | 3     | `FallSystem`, `Exit`                                               |
| Transformación de misterio · Revelación de interrogaciones                                   | 3     | `mysteryReveal`                                                    |
| Activación de bonus · Multiplicadores · Presentación de premios                              | 4     | `bonusTrigger`, `multiplierUp`, `winCount`                         |

## 12. Verificación visual y pruebas

- Unitarias: `easing`, `Animator` (orden, paralelo, cancelación, prioridades, `timeScale`, determinismo), `ReelMotion` (aterrizaje exacto, monotonía, fases, velocidad continua), `SymbolActor` (transiciones legales/ilegales), `FallSystem` (sin solapes, orden).
- Propiedad (fast-check): para cualquier `stop`, longitud de tira y configuración válida, el rodillo termina exactamente en `stop`.
- E2E (Playwright): la galería ejecuta cada animación ≥ 2 veces sin errores de consola; tras `Parada de rodillos` los símbolos visibles == `reelGrid` del motor; el juego completo sigue pasando sus 42 tests.
- **Capturas/grabaciones** por grupo en `docs/anim/` (secuencias de fotogramas y vídeo `.webm`), generadas por script reproducible.

## 13. Plan por grupos (cada uno se enseña y espera aprobación)

| Grupo | Contenido                                                                                                                                                       | Secciones                       |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| **1** | Migración a PixiJS, motor de animaciones, sistema de FX, rodillos (aceleración, desenfoque, trazos, parada individual, rebote), calidad alta/baja, galería base | 2, 8, 9, 10 (parte), 11 (parte) |
| 2     | `SymbolActor` y 7 estados, animaciones por símbolo, wild/scatter/cometa                                                                                         | 3                               |
| 3     | Caída/reaparición, misterio y revelación                                                                                                                        | 4, 5                            |
| 4     | Bonus y premios con contador y niveles                                                                                                                          | 6, 7                            |
| 5     | Pulido, rendimiento, galería completa, E2E y capturas finales, informe en `docs/VALIDATION.md`                                                                  | 10, 11, 12                      |

## Estado de implementación

- **Grupo 1 (hecho, pendiente de aprobación):** migración a PixiJS, `Animator`, `ReelMotion`, bus de eventos, `FxSystem`, rodillos con aceleración/desenfoque/parada escalonada/rebote, calidad alta/baja/auto, `gallery.html`. Capturas deterministas: `npm run capture:anim` → `docs/anim/`. Tests: `tests/anim.test.ts`, `e2e/gallery.spec.ts`.
- Ritmo de bonus: las tiradas de Free Spins van ~1,7× más rápidas que las base (ajustable en `ui/main.ts`; la caída detallada de pilas llega en el Grupo 3).
- **Secuencias (adelanto de G3/G4, tras feedback del usuario):** revelado de nebulosas con volteo escalonado, monedas que saltan con tono creciente, **ruleta por moneda** (x1…x250, el sector lo fija el motor), caída de pilas con anticipación → caída → impacto → asentamiento, extensión por baliza, golpe del multiplicador, zoom de cámara. Código en `ui/sequences.ts`; capturas `docs/anim/g3-*.png`. El ritmo de Free Spins es el original (más lento y dramático); no se acelera.
- **Grupo 2 (hecho):** estados por símbolo en `ui/anim/symbolMotion.ts` (puro, con tests): reposo propio de cada símbolo, squash al aterrizar, animación de premio distinta por símbolo/familia (normales, wild, scatter, cometa, nebulosa), salida con estallido. Se activa en el juego al mostrar las líneas premiadas (`view.playWin`). Capturas `docs/anim/g2-*.png`.
- **Grupo 4 (hecho):** presentación del bonus — dispersores que se iluminan, tarjeta de activación (título letra a letra, rayos, reglas una a una), modo bonus con tinte y contador "TIRADA n", multiplicador con golpe, cierre con total que sube con tics y lluvia de monedas (`bonusIntro`/`bonusOutro` en `ui/sequences.ts`). Panel de juego rediseñado (saldo, apuesta, botón de giro, Boost) y **menú de compra de bonus** con tarjetas. Capturas `docs/anim/g4-*.png`.
- **Monedas, Multi y Colector (v0.3.0, a petición del usuario; sustituye a las ruletas):**
  - `coinValues`: cada moneda salta, se voltea en el aire y enseña su valor (x1, x2, x3…) **dentro de la misma celda**. Las de x10 o más golpean más fuerte. El tono sube con el valor.
  - `multiplyCoins`: el Multi se carga, lanza un rayo a cada moneda y los valores cambian en la celda (x3 × x2 = x6).
  - `collectCoins`: las monedas vuelan en arco con estela hasta el Colector. El contador sube con cada impacto (tono +1 semitono) y termina en un estallido con lluvia de monedas.
  - `respinCard`: cartel «RESPIN» con onda.
  - Texturas con valor (`comet:300`, `multi:5`) generadas bajo demanda en `ReelView`.
  - Galería: `seq-coins`, `seq-multi`, `seq-collect`, `seq-collect-multi`, `seq-respin`, con E2E que comprueba eventos y valores finales en las celdas.
- **Misterio rediseñado y caída de pilas más dramática (v0.3.0):**
  - El «?» es una placa de cristal violeta con marco dorado, remolino de nebulosa, estrellas y signo metálico.
  - La caída se hace en cinco tiempos:
    1. Carga de 1 s: vibración creciente, la pila toma impulso hacia arriba y suelta chispas.
    2. Desplome con aceleración cúbica, una pila tras otra.
    3. Sobrepaso de 26 px.
    4. Impacto independiente por pila: onda, 90 partículas, chispas laterales, flash, vibración y zoom.
    5. Rebote elástico.
- **Orden de la tirada de Free Spins y suspense de las «?» (v0.3.1, corrige el fallo «giran y bajan antes de la siguiente tirada»):**
  - Antes, tras el revelado y los premios, las pilas bajaban **antes** de girar la siguiente tirada. Parecía un fallo: el «?» se volteaba y caía sin que nada hubiera girado.
  - Ahora cada tirada sigue este orden:
    1. **Recarga:** el símbolo revelado vuelve a ser «?», con aplastamiento y destello. La loseta nunca desaparece, así que no se ve el hueco oscuro.
    2. **Giro:** los rodillos giran con las pilas quietas en su sitio anterior. Bajo la pila se ve el símbolo real del rodillo; ya no aparece un «?» falso donde va a caer.
    3. **Caída:** con los rodillos parados, las pilas bajan una fila: carga de 0,75 s, desplome, impacto y rebote. Si hubo baliza, la extensión surge con su fondo, sin caja oscura vacía.
    4. **Multiplicador:** golpe al subir.
    5. **Suspense** (`mysterySuspense`, 1,35 s en Free Spins y 0,7 s en el juego base):
       - las «?» laten con un latido doble que se acelera (6 golpes, cada uno más grave y fuerte);
       - un marco de luz se engrosa y pasa de violeta a dorado;
       - vibración creciente, chispas y zoom de cámara progresivo;
       - un instante congelado antes del volteo.
    6. **Revelado:** la primera «?» se resiste: vibra, se estira, gira despacio y estalla con onda. El resto cae en cascada rápida. Si el símbolo es premium (comodín, moneda, planeta, luna, cohete o estrella), remata un golpe con flash, onda dorada, lluvia de monedas y el sonido `slam`.
  - Corregido también: el volteo usaba una copia superpuesta mientras la loseta seguía visible (imagen doble). Ahora la loseta se oculta antes de voltear y se restaura con su escala exacta.
  - Galería: `seq-fs-spin` reproduce la tirada completa. El test E2E «recarga → caída → suspense → revelado» comprueba el orden de los eventos, el número de volteos, el golpe premium, el símbolo real en la fila liberada y que no queden animaciones vivas.
  - Captura: `docs/anim/v31-fs-order-sheet.png`.
- **Pantalla completa (v0.3.0):** la página entera es la máquina.
  - Aviso +18 y cabecera con marcadores.
  - Rodillos a toda la altura disponible.
  - Barra de mando con saldo, premio, apuesta −/+, GIRAR, ⭐ compra, ⟳ autoplay (activar/detener), ⚙ ajustes, Boost e «i» (pagos).
  - El historial, las estadísticas, la simulación, la depuración, la calidad y el reinicio pasan al menú ☰.
- Capturas v0.3.0 en `docs/anim/`:
  - `v3-collect-multi-sheet.png`: monedas → Multi → Colector.
  - `v3-descend-sheet.png`: caída de pilas.
  - `v3-symbols-sheet.png`: símbolos nuevos.
