# Nebula Rift — simulador de tragaperras (créditos ficticios)

> **Créditos ficticios. Solo +18. Sin dinero real, sin pagos, sin premios reales.**

Simulador web de una tragaperras 5×5 con 50 líneas. Su **estructura de juego** se inspira en
_Razor Extreme_ (Push Gaming): símbolos misterio que revelan todos el mismo símbolo, Free Spins con
pilas de misterio que bajan y un multiplicador que sube, Super Free Spins y compra de bonus.
Además: **monedas con su valor en la celda** (x1, x2, x3… la apuesta), **Colector** que las recoge y
da un respin gratis, y **Multi** (x2/x3/x5/x10) que multiplica todas las monedas.
El nombre, el arte, los textos, el sonido y el código son **originales**. El juego de referencia solo
se menciona en la documentación (`docs/SPEC.md`).

## Estado

| Fase                                                                         | Estado                         |
| ---------------------------------------------------------------------------- | ------------------------------ |
| 1. Investigación y `docs/SPEC.md`                                            | ✅                             |
| 2. Motor matemático + simulador + calibración                                | ✅ (ver `docs/CALIBRATION.md`) |
| 3. Interfaz PixiJS a pantalla completa, audio Web Audio                      | ✅                             |
| 4. Funciones (autoplay, historial, estadísticas, compra, Boost…)             | ✅                             |
| 5. Animaciones avanzadas (`docs/ANIMATION_SPEC.md`, galería `/gallery.html`) | ✅                             |
| 6. Monedas con valor, Colector con respin y Multi (config `0.3.0`)           | ✅                             |
| Comparativa con el juego de referencia y lo que falta                        | `docs/RAZOR_COMPARISON.md`     |

## Comandos

```bash
npm install
npm run dev                      # juego en el navegador
npm test                         # tests unitarios, golden, propiedades y estadísticos (vitest)
npm run e2e                      # tests E2E Playwright (escritorio + móvil, incluye auditoría axe)
npm run build                    # build de producción en dist/
npm run sim -- --spins 10000000 --seed 42           # simulación Monte Carlo (juego base)
npm run sim -- --spins 10000000 --seed 42 --boost   # con apuesta Boost
npm run sim -- --spins 2000000 --seed 42 --mode buyFS    # compra de Free Spins
npm run sim -- --spins 1000000 --seed 42 --mode buySFS   # compra de Super Free Spins
npm run calibrate -- --base 40000000 --bonus 4000000     # RTP por descomposición (menos ruido)
npm run gen:strips               # regenera las tiras desde config/reels.spec.ts
npm run typecheck && npm run lint && npm run format:check
```

Opciones de `sim`: `--workers N` (por defecto hasta 4 hilos; el resultado es reproducible para un
mismo par `seed`+`workers`), `--json salida.json`.

## Arquitectura

```
engine/   Lógica pura (sin DOM). config + RNG → resultado de ronda serializable.
  rng.ts        xoshiro128** con semilla (tests/sim) y CryptoRng (juego)
  compile.ts    validación de config y compilación a estructuras indexadas
  evaluate.ts   evaluación de las 50 líneas (comodines, mayor combinación por línea)
  round.ts      giro base, misterio, cometas, dispersores, Free Spins / Super Free Spins, tope
  session.ts    saldo ficticio, cobro/abono, saldo insuficiente, estadísticas de sesión
  stats.ts      acumulador de simulación (RTP, hit frequency, σ, distribución)
  strips.ts     construcción determinista de tiras a partir de pesos
config/   Todo lo que define el juego (tiras, pesos, paytable, líneas, bonus, apuestas)
scripts/  sim.ts, calibrate.ts, gen-strips.ts
tests/    vitest
ui/       Presentación: solo muestra lo que devuelve el motor; nunca decide premios
  main.ts       controlador (controles, autoplay, historial, estadísticas, paytable, depuración)
  reels.ts      render Canvas 2D de la rejilla y animaciones
  symbols.ts    símbolos vectoriales originales
  audio.ts      sonido sintetizado (Web Audio API)
  logic.ts      lógica pura de UI (formato, apuesta, autoplay) — con tests
e2e/      tests Playwright
docs/     SPEC.md, CALIBRATION.md, sim/ (salidas de simulación)
```

### Unidades (exactitud)

Todo importe es entero: créditos en **milicréditos** (1 crédito = 1000 mc) y pagos relativos en
**centésimas de apuesta** (1x = 100 cx). Las apuestas son múltiplos de 0,1 créditos, de modo que
`premio_mc = cx × apuesta_mc / 100` siempre es entero y el saldo se conserva exactamente.

### Resultado de una ronda

`playRound(game, rng, { bet, mode: 'spin' | 'buyFS' | 'buySFS', boost })` devuelve un
`RoundResult` con: coste, fase base (paradas, rejilla del rodillo, máscara de misterio, símbolo
revelado, rejilla final, premios por línea con posiciones, premios instantáneos, dispersores),
bonus (cada tirada con sus pilas antes y después, multiplicador y premio), premio total y si se
alcanzó el tope de 10 000x.

## Cómo cambiar el juego (config)

| Quiero cambiar…                                      | Archivo                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| Pagos                                                | `config/game.ts` → `PAYTABLE` (centésimas de apuesta)       |
| Forma o número de líneas                             | `config/paylines.ts`                                        |
| Densidad de símbolos, dispersores, pilas de misterio | `config/reels.spec.ts`, después `npm run gen:strips`        |
| Probabilidades del revelado del misterio             | `config/game.ts` → `BASE_REVEAL`, `FS_REVEAL`, `SFS_REVEAL` |
| Premios del cometa                                   | `config/game.ts` → `INSTANT_PRIZES`                         |
| Multiplicador, pilas iniciales, retrigger            | `config/game.ts` → `bonus.FS` / `bonus.SFS`                 |
| Apuestas, Boost, saldo inicial, compra, tope         | `config/game.ts` → `bet`, `buyCost`, `maxWinX`              |

`compileGame` valida la config y rechaza valores incoherentes. Si cambias la config, hay que
recalibrar (`npm run calibrate`) y regenerar los golden (`npx vitest run -u tests/golden.test.ts`).

## Calibración (resultados)

Objetivo: RTP 96,27 % (público), volatilidad muy alta. Tolerancia declarada: ± 0,5 puntos.

| Modo                           | RTP estimado (40 M giros) | Simulación oficial 10 M, semilla 42 |
| ------------------------------ | ------------------------- | ----------------------------------- |
| Base                           | 96,26 %                   | 95,77 % ± 0,69                      |
| Boost (×1,2)                   | 96,67 %                   | 96,12 % ± 0,68                      |
| Compra Free Spins (100x)       | 96,62 %                   | 96,79 % ± 0,16                      |
| Compra Super Free Spins (250x) | 96,31 %                   | 96,49 % ± 0,17                      |

Hit frequency 25,5 %, σ ≈ 22× la apuesta, Free Spins 1/174, Super Free Spins 1/1 497,
máximo 10 000x alcanzado. Detalle en `docs/CALIBRATION.md`.

## Parámetros de URL (pruebas)

`?seed=N` (RNG con semilla), `?balance=C` (saldo inicial en créditos; por defecto 10). Recarga de 10 créditos: clic en el título "Nebula Rift", `?speed=0` (sin esperas), `?motion=reduce`.

## Sensación de premio y diseño responsable

Ver `docs/DOPAMINE.md`: conteo animado, resaltado de celdas ganadoras, 5 niveles de celebración, y por qué
**no** se celebran las rondas en las que se gana menos de lo apostado.

## Aviso

Créditos ficticios. Solo +18. Sin dinero real, sin pagos, sin conexión a casinos. Si el juego deja
de ser entretenimiento, busca ayuda (en España: jugarbien.es).
