# Análisis de "dopamina" y diseño responsable — Nebula Rift

> Créditos ficticios. Solo +18. Este documento explica **qué hace que un premio se sienta intenso**, qué se ha
> implementado y qué **se ha dejado fuera a propósito**. No puedo medir dopamina; lo que sigue son principios
> de diseño de juegos y de psicología del juego **de memoria (no verificados en esta sesión)**, no datos medidos.

## 1. Qué hace que un premio se sienta fuerte (principios)

| Principio                             | Idea                                                                                   | Cómo se aplica aquí                                                                      |
| ------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| **Error de predicción de recompensa** | La respuesta dopaminérgica es mayor cuando el premio es mejor/más raro de lo esperado. | Los premios grandes son raros por diseño (≥100x: 0,2 % de las rondas) y se celebran más. |
| **Refuerzo de razón variable**        | Premios impredecibles generan el patrón de juego más persistente.                      | Es propio de cualquier slot: premios con volatilidad muy alta (σ ≈ 22× la apuesta).      |
| **Anticipación**                      | La expectativa suele pesar más que el premio.                                          | Rodillos que paran escalonados; el misterio se revela con destello antes de pagar.       |
| **Retroalimentación multisensorial**  | Luz + sonido + movimiento en sincronía refuerzan la sensación.                         | Ver §2.                                                                                  |
| **Escalado proporcional**             | La intensidad debe seguir el tamaño del premio para que "lo grande se note".           | 5 niveles de celebración según el múltiplo del coste.                                    |

## 2. Qué se ha implementado (para que el premio se vea y se sienta)

- **Contador animado** del premio (`TOTAL x,xx`) con sonido de "tic" y curva de frenada; dura de 0,7 s (premio) a 5 s (máximo).
- **Resaltado de las celdas ganadoras**: parpadeo dorado y el resto de la rejilla se atenúa, para que se vea _qué_ paga.
- **Cantidad en cada cometa** y desglose línea a línea (con el importe).
- **Niveles de celebración**: `¡PREMIO!`, `¡BUEN PREMIO!` (≥5x el coste), `¡GRAN PREMIO!` (≥20x), `¡MEGA PREMIO!` (≥100x), `¡PREMIO MÁXIMO!` (≥1000x o tope).
- **Monedas y confeti** (estallido o lluvia), **onda expansiva**, **sacudida de pantalla** y fanfarria sintetizada creciente.
- Marcador `TOTAL` fijo arriba durante los bonus, sumando tirada a tirada, y multiplicador visible.
- Con `prefers-reduced-motion`: sin sacudida, partículas ni parpadeos; el importe sigue mostrándose.

> **Cambio en v0.4 (objetivo educativo):** el proyecto ahora busca que personas con problemas de juego
> vivan la experiencia real **sin apostar** y vean el truco. Por eso hay un **modo realista**, activo por defecto,
> que sí celebra las pérdidas disfrazadas y añade anticipación de rodillos, como las tragaperras reales. Una
> **capa de transparencia** siempre visible las cuenta y las explica: panel de sesión, «Ver la verdad», aviso
> de realidad y Salir. El modo honesto de la tabla siguiente se activa desmarcando «Modo realista» en el menú.
> Detalles: `docs/ANALISIS_REALISMO.md`.

## 3. Lo que NO se hace, a propósito (modo honesto)

| Práctica habitual en tragaperras                                           | Decisión                                                                                                                                                                                             | Motivo                                                                                                   |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Pérdida disfrazada de premio** (ganar menos de lo apostado y celebrarlo) | **Desactivada.** Solo se celebra si el premio **supera el coste de la ronda**; si no, el mensaje dice "Recuperas X de Y apostados (pérdida neta Z)". Test: `ui-logic.test.ts` y E2E "mensaje veraz". | Es la técnica más estudiada de engaño sobre el resultado real.                                           |
| **Casi-aciertos fabricados**                                               | No se manipulan las paradas: los rodillos paran donde dice el motor (RNG uniforme).                                                                                                                  | Evita fingir que "casi" se ganó.                                                                         |
| **Compra de bonus que se celebra aunque pierdas**                          | El coste de la compra (100x/250x) es el umbral de celebración.                                                                                                                                       | El premio medio de un bonus comprado (≈96x) queda **por debajo** del coste: no se celebra como ganancia. |
| **Ocultar el tiempo y el resultado**                                       | Se muestran tiempo de sesión, resultado neto, RTP de la sesión y, cada 30 min, un **recordatorio** con ambos.                                                                                        | Transparencia.                                                                                           |
| **Dinero real**                                                            | No hay; el saldo es 10 créditos ficticios.                                                                                                                                                           | Requisito del proyecto.                                                                                  |

## 4. Datos del propio juego (simulación de 10 M giros, `docs/sim/base-10M-seed42.txt`)

- **Rondas con premio:** 25,54 %.
- De ellas, **19,44 puntos** son premios **menores que la apuesta** (entre 0x y 1x): el **76 %** de las rondas con premio son en realidad pérdida neta.
- Solo ≈ **6,1 %** de las rondas dan ganancia neta.
- Es lo normal en una slot de volatilidad alta, y es justo lo que otros juegos celebran como si fuera un premio. Aquí esas rondas **no** llevan fanfarria.

## 5. Recomendaciones si algún día se publica (fuera del alcance de este simulador)

- Límites de depósito, de tiempo y de pérdida elegidos por el jugador, con "pausa" obligatoria.
- Auto-exclusión y enlaces a ayuda (España: jugarbien.es; línea 900 200 225).
- No usar el nombre/arte de terceros ni dinero real sin licencia de juego y certificación del RNG/RTP por un laboratorio autorizado.
