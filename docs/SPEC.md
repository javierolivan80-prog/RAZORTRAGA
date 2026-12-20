# SPEC — Simulador de tragaperras (créditos ficticios)

> **Estado:** Fase 1 (investigación). Pendiente de revisión del usuario.
> **Referencia de estructura:** _Razor Extreme_ (Push Gaming). El nombre del juego de referencia aparece **solo** en este documento como referencia; el producto tendrá nombre, arte, sonido y textos 100 % originales.
> **Fecha de la investigación:** 2026-12-19.

---

## 0. Método y limitaciones (léase primero)

1. **Acceso web parcial.** Desde este entorno funciona el **buscador web**, pero la **descarga directa de páginas está bloqueada** por la política de red (todas las URLs de reseñas fallan con `ENOTFOUND`). Por tanto **no he leído ninguna página completa**: la evidencia procede de los extractos y resúmenes que devuelve el buscador sobre esas páginas.
2. **Criterio de "CONFIRMADO".** Un dato se marca CONFIRMADO solo si **dos o más fuentes independientes** coinciden en los extractos del buscador y ninguna fuente fiable lo contradice. Aun así, dado el punto 1, **recomiendo que verifiques los CONFIRMADOS en la demo oficial o en el panel de información del juego** antes de darlos por cerrados. Si puedes, pásame un archivo (`docs/sources/*.md` o captura del panel de reglas) y lo incorporo.
3. **Ruido de juegos hermanos.** Push Gaming tiene _Razor Shark_, _Razor Returns_, _Razor Ways_, _Razor Nudge_… Varias búsquedas devolvieron datos de esos juegos. **No he trasladado ningún dato de un juego hermano a este SPEC** salvo para marcarlo explícitamente como "no aplicable / no verificado".
4. **Fuentes descartadas** por describir claramente otro juego o datos genéricos: `cooperhawksfootball.com` (tema hoverboard, 10 tiradas) y `mydeala.com` (5 000x, 96,4 %).
5. **Nada se ha descompilado ni extraído** del cliente del juego.

---

## 1. CONFIRMADO (≥ 2 fuentes coincidentes)

| #   | Dato                             | Valor                                                                                                                                                    | Fuentes                                                                                                                                                                                                            |
| --- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| C1  | Proveedor                        | Push Gaming                                                                                                                                              | [casinos.com](https://www.casinos.com/slots/razor-extreme), [slotcatalog](https://slotcatalog.com/en/slots/razor-extreme), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/)       |
| C2  | RTP por defecto                  | **96,27 %**                                                                                                                                              | [casinos.com](https://www.casinos.com/slots/razor-extreme), [fruityslots](https://fruityslots.com/slots/reviews/razor-extreme/), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/) |
| C3  | Volatilidad                      | Muy alta ("very high", "ultra-volatile")                                                                                                                 | [casinos.com](https://www.casinos.com/slots/razor-extreme), [fruityslots](https://fruityslots.com/slots/reviews/razor-extreme/), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/) |
| C4  | Rejilla                          | **5 rodillos × 5 filas**                                                                                                                                 | [casinos.com](https://www.casinos.com/slots/razor-extreme), [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme), [slotstruck](https://slotstruck.com/slots/razor-extreme)                          |
| C5  | Premio máximo                    | **10 000x** la apuesta (mayoría; ver X2)                                                                                                                 | [slotcatalog](https://slotcatalog.com/en/slots/razor-extreme), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/), [slotgods](https://slotgods.com/online-slots/razor-extreme)      |
| C6  | Símbolo comodín                  | Sustituye a todos los símbolos normales; 5 comodines en línea = **10x** la apuesta                                                                       | [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme), [slotstruck](https://slotstruck.com/slots/razor-extreme)                                                                                      |
| C7  | Símbolos misterio                | Tras detenerse los rodillos, **todos** los símbolos misterio revelan **el mismo** resultado: símbolo de pago normal, comodín o símbolo "dorado" especial | [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme), [slotstruck](https://slotstruck.com/slots/razor-extreme)                                                                                      |
| C8  | Disparo Free Spins               | **3 scatters** en cualquier posición                                                                                                                     | [slotcatalog](https://slotcatalog.com/en/slots/razor-extreme), [slotstruck](https://slotstruck.com/slots/razor-extreme), [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme)                       |
| C9  | Disparo Super Free Spins         | **2 scatters + 1 super scatter**                                                                                                                         | [slotstruck](https://slotstruck.com/slots/razor-extreme), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/)                                                                        |
| C10 | Free Spins: pilas de misterio    | Los **rodillos 2 y 4** se llenan de símbolos misterio al empezar                                                                                         | [slotstruck](https://slotstruck.com/slots/razor-extreme), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/)                                                                        |
| C11 | Free Spins: desplazamiento       | Los símbolos misterio **bajan una posición** ("nudge") en cada tirada                                                                                    | [slotstruck](https://slotstruck.com/slots/razor-extreme), [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme)                                                                                      |
| C12 | Free Spins: multiplicador        | Multiplicador **persistente** que **aumenta en cada nudge**                                                                                              | [slotstruck](https://slotstruck.com/slots/razor-extreme), [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/)   |
| C13 | Super Free Spins                 | Misma mecánica que Free Spins, multiplicador inicial **x10**                                                                                             | [bonustiime](https://bonustiime.com/slots/all-slots/razor-extreme/), [slotstruck](https://slotstruck.com/slots/razor-extreme)                                                                                      |
| C14 | Compra de bonus (en el original) | 100x → Free Spins; 250x → Super Free Spins                                                                                                               | [bonustiime](https://bonustiime.com/slots/all-slots/razor-extreme/), [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/)                                                             |

---

## 2. CONTRADICTORIO / PARCIAL

| #   | Dato                                  | Lo que dicen las fuentes                                                                                                                                                                                                                                                                                                                                | Decisión propuesta                                                                                                   |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| X1  | Nº de líneas                          | **50** ([casinos.com](https://www.casinos.com/slots/razor-extreme), [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme)) vs **40** ([fruityslots](https://fruityslots.com/slots/reviews/razor-extreme/), [bonustiime](https://bonustiime.com/slots/all-slots/razor-extreme/), [slotstruck](https://slotstruck.com/slots/razor-extreme)) | Usar **50** (requisito tuyo). Nº de líneas parametrizable en `config/`                                               |
| X2  | Premio máximo                         | 10 000x (mayoría) vs 100 000x ([crypto-online-casino](https://www.crypto-online-casino.com/slots/razor-extreme), fuente aislada)                                                                                                                                                                                                                        | Tope **10 000x**, parametrizable                                                                                     |
| X3  | Multiplicador FS: inicio y paso       | "empieza en x2 y sube +2 por nudge" (1 fuente, [slotstruck](https://slotstruck.com/slots/razor-extreme)); otras solo dicen "aumenta"                                                                                                                                                                                                                    | x2, +2 por nudge (ASUMIDO, A12)                                                                                      |
| X4  | Fin de Free Spins                     | "continúan hasta que no quedan misterios en la rejilla" (1 fuente)                                                                                                                                                                                                                                                                                      | Adoptar: FS terminan cuando el último misterio sale por abajo (ASUMIDO, A13)                                         |
| X5  | Símbolo dorado / "Razor Reveal"       | 1 fuente lo describe con "premios instantáneos, multiplicadores y coleccionistas" ([razorextreme.com](https://razorextreme.com/), sitio no oficial); el detalle conocido (1x–2 500x) pertenece a _Razor Shark_, **no** a este juego                                                                                                                     | **Decidido por el usuario (v0.3.0)**: monedas con valor + Colector + Multi (A8, A20–A22). Diseño propio, no copiado  |
| X6  | Palabra "RAZOR" para el premio máximo | 1 fuente ([razorextreme.com](https://razorextreme.com/)), no corroborada                                                                                                                                                                                                                                                                                | **No implementar** salvo que lo confirmes (P6)                                                                       |
| X7  | Apuesta "Boost"                       | +20 % de apuesta para aumentar la probabilidad de FS (1 fuente, [bigwinboard](https://www.bigwinboard.com/razor-extreme-push-gaming-slot-review/))                                                                                                                                                                                                      | Opcional, desactivado por defecto (P4)                                                                               |
| X8  | Símbolos bajos                        | Bota, brújula, botella de oxígeno, casco de buzo; 5 en línea = 1x (solo [aboutslots](https://www.aboutslots.com/casino-slots/razor-extreme))                                                                                                                                                                                                            | Solo se toma la **estructura** (4 símbolos bajos, 5-de-un-tipo ≈ 1x). Los iconos serán originales y de otra temática |
| X9  | Juego base "lento"/"bloqueadores"     | [slotcatalog](https://slotcatalog.com/en/slots/razor-extreme) menciona "heavy blocker symbols"; no se describe qué son                                                                                                                                                                                                                                  | Interpretado como símbolos/posiciones sin pago que bajan la hit frequency (ASUMIDO, A9)                              |
| X10 | Misterio en juego base                | Se sabe que aparecen y revelan (C7); no está claro si también hacen nudge en el juego base                                                                                                                                                                                                                                                              | Sin nudge en base (ASUMIDO, A11)                                                                                     |
| X11 | Fecha de lanzamiento                  | 12-jun-2026 vs 18-nov-2026                                                                                                                                                                                                                                                                                                                              | Irrelevante para el simulador                                                                                        |

---

## 3. DESCONOCIDO (no público) → valor provisional `ASUMIDO`

Ninguno de estos datos es público. **No los tengo y no finjo tenerlos.** Cada uno tendrá un valor provisional en `config/` con la etiqueta `ASUMIDO`, visible también en el panel de depuración de la UI. Los valores numéricos de pesos/tiras se calibrarán en la Fase 2 para acercar el RTP a 96,27 %.

| #   | Dato desconocido                          | Valor provisional propuesto (ASUMIDO)                                                                                                                      |
| --- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Tiras de rodillos                         | Tiras originales generadas por pesos, una por rodillo, distintas para base / FS / Super FS                                                                 |
| A2  | Pesos de símbolos                         | A calibrar en Fase 2 (Monte Carlo)                                                                                                                         |
| A3  | Forma de las 50 líneas                    | 50 patrones originales sobre 5×5 (5 horizontales, V, Λ, zigzags…), definidos en `config/paylines.ts`                                                       |
| A4  | Tabla de pagos completa                   | Ver §4 (propuesta inicial, se recalibra)                                                                                                                   |
| A5  | Nº de símbolos altos                      | 4 altos + 4 bajos (estructura análoga a X8)                                                                                                                |
| A6  | Rango de apuesta                          | 0,10 – 100 créditos; escalones 0,10/0,20/0,50/1/2/5/10/20/50/100; saldo inicial 1 000                                                                      |
| A7  | Hit frequency objetivo                    | ~20–25 % (coherente con volatilidad muy alta y "base lenta")                                                                                               |
| A8  | Valores de la moneda estelar              | x1, x2, x3, x4, x5, x10, x20 (raras x50, x100) × apuesta, pesos decrecientes (media ≈ 2,8x); el valor se ve dentro de la celda (v0.3.0)                    |
| A9  | "Bloqueadores"                            | Símbolo en blanco/bloqueo sin pago en las tiras base                                                                                                       |
| A10 | Probabilidades del resultado del misterio | Tabla de pesos: símbolos normales / comodín / dorado (calibrable)                                                                                          |
| A11 | Misterio en juego base                    | Pilas de misterio aleatorias en tiras base, sin nudge                                                                                                      |
| A12 | Multiplicador FS                          | Inicio x2, +2 por nudge; Super FS inicio x10, +2 por nudge (paso de SFS asumido)                                                                           |
| A13 | Fin de FS / retriggers                    | Termina cuando no quedan misterios; cada scatter en FS añade una nueva pila de misterio en un rodillo libre (retrigger ASUMIDO)                            |
| A14 | Peso del super scatter                    | Calibrable; solo en tiras base                                                                                                                             |
| A15 | Comportamiento del scatter                | No paga por sí mismo, solo dispara (ASUMIDO)                                                                                                               |
| A16 | Pago por líneas solapadas                 | Se pagan **todas** las líneas ganadoras; en cada línea solo la combinación más alta, izquierda→derecha, mínimo 3                                           |
| A17 | Tope de premio                            | 10 000x por giro + bonus completo (si se alcanza, el bonus termina)                                                                                        |
| A20 | Multi (v0.3.0)                            | Valores x2 (50), x3 (28), x5 (15), x10 (7); varios Multi se **suman**; solo multiplican monedas. Base: rodillos 2-4; FS: rodillos 1 y 5                    |
| A21 | Colector y respin (v0.3.0)                | Solo en el rodillo 5 del juego base. En el juego base las monedas **solo pagan si hay Colector**; al recoger concede 1 respin gratis (máx. 10 encadenados) |
| A22 | Monedas en Free Spins (v0.3.0)            | Se cobran solas en cada tirada: valor × Multi × multiplicador del bonus (no hay Colector en FS)                                                            |

## 4. Tabla de pagos provisional (ASUMIDO, múltiplos de la apuesta total, por línea)

Convención adoptada: los valores se expresan en **múltiplos de la apuesta total** por cada línea ganadora (igual que en las reseñas: "5 comodines = 10x la apuesta"). Los pagos de varias líneas se suman.

| Símbolo (rol) | 3    | 4    | 5            |
| ------------- | ---- | ---- | ------------ |
| Comodín       | 1x   | 3x   | **10x** (C6) |
| Alto 1        | 0,8x | 2,5x | 8x           |
| Alto 2        | 0,6x | 2x   | 6x           |
| Alto 3        | 0,5x | 1,5x | 4x           |
| Alto 4        | 0,4x | 1x   | 3x           |
| Bajo 1        | 0,2x | 0,5x | **1x** (X8)  |
| Bajo 2        | 0,2x | 0,5x | 1x           |
| Bajo 3        | 0,1x | 0,3x | 0,8x         |
| Bajo 4        | 0,1x | 0,3x | 0,8x         |

## 5. Decisiones de arquitectura (Fase 1)

- **Render:** Canvas 2D (decisión final, Fase 3). Motivo: 25 celdas vectoriales a 60 fps medidos en escritorio y móvil, sin dependencias, bundle de 18 kB gzip.
- **Audio:** Web Audio API, todo sintetizado (osciladores + envolventes + ruido filtrado).
- **RNG:** `crypto.getRandomValues` en juego; `xoshiro128**` con semilla en tests/simulaciones.
- **Compra de bonus:** con créditos ficticios. Se implementa solo si lo apruebas (P3).

## 6. Preguntas abiertas para el usuario (cierre de Fase 1)

El usuario delegó todas las decisiones ("Decide tú todo", 2026-12-19). Decisiones tomadas:

| #   | Pregunta              | Decisión                                                                                                                                         | Motivo                                                                                                              |
| --- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| P1  | Nombre                | **Nebula Rift** (temática espacial)                                                                                                              | La más alejada visualmente del original submarino; mapea limpio a la mecánica (nebulosas que "derivan" hacia abajo) |
| P2  | Valores provisionales | Se aceptan §3 y §4 como punto de partida; la paytable y los pesos se recalibran en Fase 2 y se documentan en `docs/CALIBRATION.md`               | —                                                                                                                   |
| P3  | Compra de bonus       | **Sí**, con créditos ficticios: 100x → Free Spins, 250x → Super Free Spins (C14)                                                                 | Es mecánica documentada; eliminarla sería sustituirla                                                               |
| P4  | Apuesta Boost         | **Sí**, desactivada por defecto: coste ×1,2, tiras base con más scatters; RTP calibrado por separado                                             | Documentada por 1 fuente; se marca PARCIAL en la UI                                                                 |
| P5  | Símbolo dorado        | **Solo premio instantáneo** (× multiplicador en FS). Sin coleccionistas ni multiplicadores propios                                               | Lo no corroborado no se inventa                                                                                     |
| P6  | Palabra "RAZOR"       | **No se implementa**                                                                                                                             | Sin corroborar                                                                                                      |
| P7  | Fin de FS / retrigger | FS terminan cuando no quedan misterios; **cada scatter visible en FS alarga +3 la pila de misterio de su rodillo** (o crea una nueva por arriba) | Única forma coherente con C11/X4 de que el bonus pueda extenderse                                                   |

### Reglas de detalle fijadas (ASUMIDO, parametrizables)

- **Multiplicador:** sube `+step` una vez por tirada en la que alguna pila hace nudge (no por pila). FS: x2, +2. SFS: x10, +2.
- **Misterio en FS:** las pilas son una capa sobre la rejilla; tapan lo que haya debajo (un scatter tapado no cuenta).
- **Unidades:** importes internos en enteros (milicréditos y centésimas de apuesta) para que la conservación de créditos sea exacta.
- **Tope:** 10 000x la apuesta base por ronda (giro base + su bonus). Al alcanzarlo, la ronda termina.
- **Boost:** el pago se calcula sobre la apuesta base, no sobre el coste ×1,2.

### Decisiones de diseño tomadas durante la calibración (Fase 2, ASUMIDO)

- El **cometa dorado no está en las tiras**: solo aparece cuando un misterio se revela como cometa (coherente con C7: el símbolo dorado sale del revelado).
- En Free Spins los **dispersores (retrigger) solo están en los rodillos 1 y 5**; los rodillos 2 y 4 empiezan tapados por las pilas.
- La **Baliza prima** solo está en el rodillo 3 de las tiras base/boost.
- Super Free Spins usan su **propia tabla de revelado** (más cometas) para que su valor esperado encaje con el precio de compra de 250x.
- Detalle numérico y resultados: `docs/CALIBRATION.md`.
