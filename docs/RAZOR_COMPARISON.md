# Comparativa con el juego de referencia (Razor Extreme) — qué tenemos y qué falta

> Fecha: 2026-12-20 · config `0.3.0`.
> Solo se usan **fuentes públicas** (reseñas). No se ha descompilado, extraído ni copiado nada del
> juego original: arte, nombres, sonidos, textos y código de Nebula Rift son propios. El objetivo es
> parecerse en **estructura y ritmo**, no en apariencia.

## Fuentes consultadas

- Reseña de Razor Extreme en [casinos.com](https://www.casinos.com/slots/razor-extreme): RTP 96,27 %,
  apuesta máxima 100, compra de Free Spins 100x. Durante la sesión del autor, un Golden Shark activó el
  Razor Reveal con «dos Instant Prizes y un Multiplier».
- Fuentes de `docs/SPEC.md` §1–§2 (slotstruck, bigwinboard, aboutslots, bonustiime, slotcatalog) para
  las pilas de misterio, el nudge, el multiplicador y Super Free Spins.
- Juegos hermanos de la serie, **solo como contexto**, porque ninguna fuente confirma que Extreme use
  exactamente estas reglas:
  - [Razor Returns en Pokerlistings](https://www.pokerlistings.com/online-slots/free/razor-returns) y
    [Razor Returns en casinos.com](https://www.casinos.com/slots/razor-returns): cada posición dorada gira y revela
    premio instantáneo, Collector, Multiplier (x2/x3/x5/x10 sobre premios y collectors), Converter,
    Nudge-Up o Scatter.
  - [Razor Shark en Pokerlistings](https://www.pokerlistings.com/online-slots/free/razor-shark): Mystery Stacks
    en los rodillos 2 y 4 que bajan; premios de moneda de hasta 2 500x.

## Tabla de equivalencias

| Elemento (referencia)                                 | Nebula Rift                                                                                                          | Estado                                                 |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Rejilla 5×5, 50 líneas, RTP 96,27 %, volatilidad alta | 5×5, 50 líneas, RTP calibrado 96,27 % ± 0,5 en los 4 modos                                                           | ✅                                                     |
| Símbolo misterio (todos revelan el mismo)             | Nebulosa «?», rediseñada con placa de cristal y marco dorado; volteo una a una                                       | ✅                                                     |
| Pilas de misterio en rodillos 2 y 4 que bajan (nudge) | Igual, con caída dramática: carga, despegue, desplome con sobrepaso, impacto por pila y rebote                       | ✅                                                     |
| Multiplicador de FS que sube en cada nudge            | x2 (+2); SFS x10 (+2), con golpe visual en el contador                                                               | ✅ (valores ASUMIDOS A12)                              |
| Super Free Spins                                      | Sí; compra 250x                                                                                                      | ✅                                                     |
| Compra de bonus 100x / 250x                           | Botón ⭐ en la barra → menú con dos tarjetas                                                                         | ✅                                                     |
| Golden symbol → premios instantáneos ×apuesta         | Moneda estelar con **su valor dentro de la celda** (x1, x2, x3, x4, x5, x10, x20, raras x50/x100)                    | ✅ (valores ASUMIDOS A8)                               |
| Multiplier x2/x3/x5/x10 sobre premios                 | Multi x2/x3/x5/x10: rayos hacia cada moneda y el valor cambia en la celda                                            | ✅ (A20)                                               |
| Collector                                             | Colector orbital: las monedas vuelan hacia él, contador que sube y **respin gratis**                                 | ✅ (diseño propio, A21; el respin lo pidió el usuario) |
| Apuesta Boost (+20 %)                                 | Interruptor Boost ×1,2                                                                                               | ✅ (dato PARCIAL)                                      |
| Tope 10 000x                                          | Sí                                                                                                                   | ✅                                                     |
| Interfaz «toda la pantalla es la máquina»             | Rodillos a toda la altura; barra con saldo, premio, apuesta −/+, GIRAR, ⭐ compra, ⟳ autoplay, ⚙ ajustes, Boost, «i» | ✅                                                     |
| Escalones de apuesta                                  | 0,10 · 0,20 · 0,50 · 1 · 2 · 5 · 10 · 20 · 50 · 100                                                                  | ✅                                                     |
| Autoplay                                              | Botón ⟳ que se activa y se detiene; ajustes: nº de giros, parar al ganar, parar en bonus, saldo mínimo               | ✅                                                     |
| Tabla de pagos / reglas («i»)                         | Diálogo con pagos en créditos según la apuesta, especiales, bonus y 50 líneas dibujadas                              | ✅                                                     |

## Lo que falta o es distinto (honesto)

| #   | Diferencia                                                                                                                                                                                                                                                   | Motivo / propuesta                                                                                                                                                             |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1  | **Revelado dorado tipo «ruleta por posición»**. En la serie Razor, cada posición dorada gira y decide entre premio, Multiplier, Collector o scatter. En Nebula Rift, monedas, Multi y Colector aparecen directamente (en tiras o por revelado del misterio). | El usuario pidió quitar las ruletas. Se podría añadir un «giro dorado» de celda (sin ruleta) que revele moneda/Multi/Colector. Habría que recalibrar.                          |
| F2  | **Converter y Nudge-Up** (Razor Returns).                                                                                                                                                                                                                    | No consta que existan en Extreme; no se implementan.                                                                                                                           |
| F3  | **Palabra «RAZOR» para el premio máximo** (1 fuente no oficial).                                                                                                                                                                                             | No corroborado (SPEC X6); no se implementa.                                                                                                                                    |
| F4  | **Collector en Free Spins**: en nuestro bonus las monedas se cobran solas y el Colector no aparece.                                                                                                                                                          | Decisión de diseño (A22) para que el bonus no «pierda» monedas. Se podría añadir un Colector en FS que acumule.                                                                |
| F5  | Selector de apuesta en cuadrícula y turbo.                                                                                                                                                                                                                   | ✅ **Hecho**: al tocar la apuesta se abre un panel con los 10 valores (0,10 → 100), y hay un botón **Turbo ⚡** (animaciones al 45 %, se recuerda; el ritmo normal no cambia). |
| F6  | Límites de autoplay.                                                                                                                                                                                                                                         | ✅ **Hecho**: además de parar al ganar, en bonus y por saldo mínimo, ahora hay **límite de pérdida neta** y **límite de premio único**.                                        |
| F7  | **Arte, música y voz de producción** (ilustración profesional, banda sonora).                                                                                                                                                                                | Por diseño: todo es vectorial y sintetizado, sin recursos externos. Un artista podría sustituir `ui/symbols.ts` sin tocar el motor.                                            |
| F8  | **Valores reales** de tiras, pesos y tablas.                                                                                                                                                                                                                 | No son públicos: todo está ASUMIDO y calibrado (SPEC §3).                                                                                                                      |
| F9  | **Modo apaisado en móvil**: funciona, pero la barra ocupa mucho alto.                                                                                                                                                                                        | Pendiente: barra lateral en apaisado.                                                                                                                                          |
