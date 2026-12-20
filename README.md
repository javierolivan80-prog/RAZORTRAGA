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

| Fase                                                                         | Estado                           |
| ---------------------------------------------------------------------------- | -------------------------------- |
| 1. Investigación y `docs/SPEC.md`                                            | ✅                               |
| 2. Motor matemático + simulador + calibración                                | ✅ (ver `docs/CALIBRATION.md`)   |
| 3. Interfaz PixiJS a pantalla completa, audio Web Audio                      | ✅                               |
| 4. Funciones (autoplay, historial, estadísticas, compra, Boost…)             | ✅                               |
| 5. Animaciones avanzadas (`docs/ANIMATION_SPEC.md`, galería `/gallery.html`) | ✅                               |
| 6. Monedas con valor, Colector con respin y Multi (config `0.3.0`)           | ✅                               |
| 7. Realismo (anticipación, modo realista) y capa de transparencia            | ✅ (`docs/ANALISIS_REALISMO.md`) |
| Comparativa con el juego de referencia y lo que falta                        | `docs/RAZOR_COMPARISON.md`       |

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
Config `0.3.0` (monedas, Colector, Multi), estimación por descomposición: 20 M giros base y 2 M bonus.

| Modo                           | RTP estimado |
| ------------------------------ | ------------ |
| Base                           | 96,53 %      |
| Boost (×1,2)                   | 96,25 %      |
| Compra Free Spins (100x)       | 96,36 %      |
| Compra Super Free Spins (250x) | 96,19 %      |

- Hit frequency: 25,9 %.
- Respin del Colector: ≈ 1 de cada 36 giros.
- Free Spins: 1 de cada 180; Super Free Spins: 1 de cada 1 543.
- Tope de 10 000x.

Detalle en `docs/CALIBRATION.md` §0.

## Parámetros de URL (pruebas)

`?seed=N` (RNG con semilla), `?balance=C` (saldo inicial en créditos; por defecto 10; desactiva el guardado de
la sesión salvo con `?persist=1`), `?speed=0` (sin esperas), `?motion=reduce`, `?realistic=0|1` (modo honesto o realista),
`?reminder=S` (aviso de realidad cada S segundos). Recarga de 10 créditos: clic en el título «Nebula Rift».

## Realismo y transparencia (v0.4)

El objetivo es que una persona con problemas de juego viva la experiencia real **sin apostar** y vea el truco:

- **Modo realista** (por defecto): celebra como una tragaperras real, incluidas las pérdidas disfrazadas de victoria.
  Con 2 balizas, los rodillos restantes «anticipan».
- **Panel de sesión** siempre visible: tiradas, tiempo, apostado, pérdida neta, pérdidas disfrazadas y casi-premios.
- **«Ver la verdad»** y **Salir**: lo que habrías perdido en euros, la proyección por hora y por año, y qué trucos actuaron.
- **Aviso de realidad** configurable, aviso +18 y enlaces a Jugar con Responsabilidad y FEJAR.
- La sesión sobrevive a una recarga. Opción **«Reducir destellos»**.
- Verificación con 10 M de rondas: `npm run sim -- --spins 10000000 --seed 2026 --verify`.

Detalle y comparativa con tragaperras reales: `docs/ANALISIS_REALISMO.md`.

## Sensación de premio y diseño responsable

Ver `docs/DOPAMINE.md`: conteo animado, resaltado de celdas ganadoras, 5 niveles de celebración, y por qué
**no** se celebran las rondas en las que se gana menos de lo apostado.

## Aviso

Créditos ficticios. Solo +18. Sin dinero real, sin pagos, sin conexión a casinos. Si el juego deja
de ser entretenimiento, busca ayuda (en España: jugarbien.es o FEJAR, fejar.org).
