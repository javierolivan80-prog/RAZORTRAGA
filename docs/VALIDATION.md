# Informe de validación — Nebula Rift

> Fecha: 2026-12-20 · Config `0.3.0` (monedas con valor, Colector con respin, Multi) + interfaz v0.4 (realismo y capa de transparencia) · Node 22 · Chromium (Playwright 1.63)
> Créditos ficticios. Solo +18. Sin dinero real ni premios reales.

## 1. Resumen

| Comprobación                                                      | Comando                                                             | Resultado                                                                        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Tests unitarios, golden, propiedades, estadísticos                | `npm test`                                                          | **230/230** ✅                                                                   |
| E2E (escritorio + móvil Pixel 7)                                  | `npm run e2e`                                                       | **100/100** ✅ (juego + galería × 2 dispositivos)                                |
| Tipado estricto (sin `any`)                                       | `npm run typecheck`                                                 | ✅ 0 errores                                                                     |
| Lint (`typescript-eslint` strict-type-checked, `no-explicit-any`) | `npm run lint`                                                      | ✅ 0 errores                                                                     |
| Formato                                                           | `npm run format:check`                                              | ✅                                                                               |
| Build de producción                                               | `npm run build`                                                     | ✅ (PixiJS en trozos; mayor 145 kB / 43 kB gzip)                                 |
| Simulación                                                        | `npm run calibrate -- --base 20000000 --bonus 2000000 --seed 31337` | base 96,53 · Boost 96,25 · FS 96,36 · SFS 96,19 % (CALIBRATION §0)               |
| Verificación de 10 M (×2 semillas)                                | `npm run sim -- --spins 10000000 --seed 2026 --verify`              | RTP en IC99, FS 1/179–1/180, SFS 1/1523–1/1541: OK (`docs/sim/verify-10M-*.txt`) |

## 2. Requisitos del encargo → evidencia

### Motor y matemáticas

| Requisito                                          | Evidencia                                                                                                                       |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Motor puro, sin DOM, resultado serializable        | `engine/` no importa nada del DOM; test `JSON.parse(JSON.stringify(r))` igual a `r` (`tests/property.test.ts`)                  |
| RNG inyectable (crypto en juego, semilla en tests) | `engine/rng.ts`; `ui/main.ts` usa `CryptoRng` salvo `?seed=`; tests de determinismo y χ² (`tests/rng-config.test.ts`)           |
| Config separada; cambiar el juego = cambiar config | `config/`; `compileGame` valida (8 tests de configs inválidas)                                                                  |
| 50 líneas                                          | Una prueba por línea contra un cálculo independiente de qué otras líneas comparten premio (`tests/lines.test.ts`, 50 casos)     |
| Cada combinación de la paytable                    | 27 casos (9 símbolos × 3/4/5) + 9 casos de "2 no paga"                                                                          |
| Comodines, solapes                                 | Sustitución inicio/medio/fin, comodín vs símbolo, no sustituye dispersor/cometa, rejilla llena = 50 líneas                      |
| Misterio, cometas, multiplicadores                 | `tests/mechanics.test.ts` (revelado único, máscara, cometa × multiplicador)                                                     |
| Trigger y fin de bonus                             | 3 balizas → FS; 2 + prima → SFS; FS sin retrigger = 5 tiradas; retrigger alarga; invariantes en 600 bonus                       |
| Golden tests                                       | `tests/golden.test.ts` + `tests/golden/*.json` (semillas 42, 7, 2026)                                                           |
| Propiedades                                        | fast-check: pago ≥ 0, entero, finito (sin NaN), tope respetado; saldo = inicial − apuestas + premios (60 secuencias aleatorias) |
| Estadística                                        | RTP de base, Boost, compra FS y compra SFS dentro de 96,27 % ± (0,5 + 3,29·EE); hit frequency, frecuencia de bonus y σ en rango |
| Simulador Monte Carlo                              | `npm run sim` informa RTP, IC95, hit frequency, σ, desglose, distribución por tramos y máximo                                   |
| Calibración documentada                            | `docs/CALIBRATION.md`                                                                                                           |

### Interfaz y funciones

| Requisito                                                    | Evidencia (test E2E)                                                                                                                     |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Rejilla 5×5, giro/parada/celebración                         | Canvas 2D (`ui/reels.ts`); celebración ≥ 20x con partículas y banner                                                                     |
| Símbolos vectoriales originales                              | `ui/symbols.ts` (dibujo procedural, sin imágenes externas)                                                                               |
| Tabla de pagos en cualquier momento, también durante un giro | "tabla de pagos accesible en reposo y durante un giro…"                                                                                  |
| Sonido sintetizado + silencio                                | `ui/audio.ts` (osciladores y ruido filtrado); "botón de silencio"                                                                        |
| Apuesta ajustable con límites                                | "cambio de apuesta con límites" (0,10–100, botones se desactivan en los extremos)                                                        |
| Giro manual                                                  | "giro: cobra la apuesta, abona el premio…" (comprueba saldo tras 5 giros)                                                                |
| Autoplay (nº giros, parar al ganar/bonus/saldo bajo)         | "autoplay: N giros, parar al ganar, límite de saldo y detener", "autoplay: el botón detiene la serie" + tests unitarios de `ui/logic.ts` |
| Créditos ficticios con reinicio                              | "reinicio de créditos ficticios"                                                                                                         |
| Historial                                                    | "historial: más reciente primero…"                                                                                                       |
| Estadísticas de sesión y de simulación                       | "giro…" (Rondas5), "estadísticas de simulación en el navegador"                                                                          |
| Bonus documentados (FS, SFS, compra, Boost)                  | "historial…" (compra FS/SFS, Boost cuesta 1,20)                                                                                          |
| Saldo insuficiente                                           | "saldo insuficiente: no cobra ni gira y lo explica"                                                                                      |
| Panel de depuración con ASUMIDO                              | "panel de depuración muestra valores ASUMIDOS…"                                                                                          |
| Ningún control decorativo                                    | "auditoría de UI": todo `button/input/select/a` tiene `data-testid` y está en la lista de controles con test, y viceversa                |

### Calidad

| Requisito                                                | Evidencia                                                                                                                      |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Teclado                                                  | Barra espaciadora gira; Enter en botón enfocado; `:focus-visible`; `<dialog>` cierra con Escape (tests E2E)                    |
| Contraste / WCAG                                         | axe-core WCAG 2 A/AA: **0 violaciones** en la página y en el diálogo de pagos (escritorio y móvil)                             |
| `prefers-reduced-motion`                                 | Sin rodillos girando ni partículas ni destellos; tiempos ×0,3; test "movimiento reducido"                                      |
| Responsive                                               | Diseño a 1 columna < 900 px; test "sin desbordamiento horizontal" en Pixel 7                                                   |
| 60 fps en giro                                           | Medido con `requestAnimationFrame` durante 1 s de giro en Chromium headless: **60,0 fps** (p95 16,8 ms) a 1280×900 y a 412×915 |
| Sin errores de consola                                   | Tests E2E de carga, giro y saldo insuficiente recogen `console.error` y `pageerror`: vacíos                                    |
| Aviso "créditos ficticios, solo +18, sin premios reales" | Banda fija arriba + tabla de pagos; test "carga sin errores… aviso"                                                            |

## 3. Desviaciones y limitaciones (declaradas)

1. **Render en Canvas 2D, no PixiJS.** El encargo lo permite si se justifica: 25 celdas vectoriales a 60 fps medidos, sin dependencias y con un bundle de 18 kB gzip.
2. **RTP:** el diseño es mío y está calibrado a 96,27 % ± 0,5 pp (v0.3.0: base +0,26, Boost −0,02, compra FS +0,09, compra SFS −0,08 pp). El test estadístico de `npm test` lo verifica en cada ejecución. No se iguala la distribución exacta del juego de referencia, porque no es pública.
3. **Investigación:** las páginas de reseñas no se pudieron abrir desde el entorno (red bloqueada); los datos CONFIRMADOS salen de extractos del buscador con ≥ 2 fuentes (ver SPEC.md §0).
4. **60 fps** medidos en Chromium headless de escritorio; no se ha medido en móviles físicos.
5. El sonido se verifica por construcción (Web Audio) y por el botón de silencio; no hay test automático de la salida de audio.
6. Ningún TODO pendiente en el código.
