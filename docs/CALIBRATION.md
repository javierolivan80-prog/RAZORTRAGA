# Calibración matemática — Nebula Rift

> Estado: config `version 0.3.0` (recalibrada el 2026-12-20, §0). Histórico 0.2.0 a partir de §1.
> Objetivo público de referencia (CONFIRMADO C2/C3): **RTP 96,27 %, volatilidad muy alta**, rejilla 5×5, 50 líneas.
> Las tiras, pesos y paytable son **diseño original ASUMIDO** (no públicos): este documento mide _mi_ diseño, no el juego de referencia.

## 0. Versión 0.3.0: monedas con valor, Colector con respin y Multi (2026-12-20)

Cambios de mecánica, decididos por el usuario y diseñados por mí (ASUMIDOS A8, A20–A22 en `docs/SPEC.md`):

- **Monedas:** x1…x100, con su valor dentro de la celda.
- **Juego base:** las monedas pagan **solo con un Colector** (rodillo 5), que además concede un respin.
- **Multi:** x2/x3/x5/x10. Si hay varios se suman, y multiplica solo las monedas.
- **Free Spins:** las monedas se cobran solas.

Ajustes de recalibración:

- Monedas en los rodillos 1-4 (5 por tira), Colector en el rodillo 5 (5 por tira) y Multi en los rodillos 2-4 (1 por tira).
- En Free Spins hay 1 Multi en los rodillos 1 y 5.
- Peso del revelado a moneda en FS: 74 → 66; en SFS: 114 → 98.

`npm run calibrate -- --base 20000000 --bonus 2000000 --seed 31337` (salida: `docs/sim/calibration-v030.txt`):

| Modo       | RTP estimado           | Desviación vs 96,27 % | ¿Dentro de ± 0,50? |
| ---------- | ---------------------- | --------------------- | ------------------ |
| Base       | **96,531 %**           | +0,26 pp              | ✅                 |
| Boost      | **96,247 %**           | −0,02 pp              | ✅                 |
| Compra FS  | **96,361 %** (± 0,140) | +0,09 pp              | ✅                 |
| Compra SFS | **96,192 %** (± 0,166) | −0,08 pp              | ✅                 |

Desglose base: líneas 16,43 % · monedas cobradas por el Colector (incluidos respins) 11,07 % · FS 53,45 % · SFS 15,58 %.

- Respins: 0,028 por ronda (≈ 1 de cada 36 giros).
- Free Spins: 1 de cada 180 giros; Super Free Spins: 1 de cada 1 543.
- Hit frequency: 25,9 %.

Las secciones siguientes describen la calibración de la versión 0.2.0 y se conservan como histórico.

## 1. Tolerancia declarada

| Magnitud                                                      | Tolerancia                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| RTP teórico de cada modo (base, Boost, compra FS, compra SFS) | **96,27 % ± 0,50 puntos**                                                       |
| Test estadístico (`tests/statistics.test.ts`)                 | \|RTP medido − 96,27 %\| ≤ 0,50 pp + 3,29 · EE de la muestra (99,9 % bilateral) |

El "RTP teórico" se estima por descomposición con muestras grandes (§3), porque la volatilidad es tan alta
(σ ≈ 22× la apuesta por giro) que una simulación directa de 10 M giros tiene un error estándar de ≈ 0,7 pp.

## 2. Resultados oficiales (`npm run sim -- --spins 10000000 --seed 42`, 4 hilos)

| Métrica                  | Base                         | Boost (coste ×1,2)        | Compra FS (100x)  | Compra SFS (250x) |
| ------------------------ | ---------------------------- | ------------------------- | ----------------- | ----------------- |
| Rondas                   | 10 000 000                   | 10 000 000                | 2 000 000         | 1 000 000         |
| **RTP medido**           | **95,768 %**                 | **96,117 %**              | **96,789 %**      | **96,489 %**      |
| IC 95 %                  | 94,41 – 97,12 %              | 94,78 – 97,45 %           | 96,48 – 97,10 %   | 96,15 – 96,83 %   |
| Desviación vs 96,27 %    | −0,50 pp (0,7 EE)            | −0,15 pp (0,2 EE)         | +0,52 pp (3,3 EE) | +0,22 pp (1,3 EE) |
| Hit frequency            | 25,54 %                      | 25,53 %                   | 96,01 %           | 97,06 %           |
| σ por ronda (× coste)    | **21,87**                    | 21,51                     | 2,21              | 1,71              |
| Free Spins               | 1 / 174,0 (media 95,47x)     | 1 / 132,5 (media 97,13x)  | —                 | —                 |
| Super Free Spins         | 1 / 1 497 (media 239,70x)    | 1 / 1 293 (media 234,89x) | —                 | —                 |
| Tiradas medias por bonus | 8,36                         | 8,38                      | 8,38              | 8,38              |
| Máx. premio observado    | **10 000x** (tope, 2 rondas) | 10 000x (2)               | 10 000x (55)      | 10 000x (87)      |

Salidas completas (incluida la distribución de premios por tramos): `docs/sim/*-seed42.txt` y `.json`.

### Desglose del RTP base (10 M giros)

| Componente                                  | Aporte      |
| ------------------------------------------- | ----------- |
| Líneas del juego base                       | 17,15 %     |
| Cometas (premio instantáneo) del juego base | 7,73 %      |
| Free Spins                                  | 54,87 %     |
| Super Free Spins                            | 16,01 %     |
| **Total**                                   | **95,77 %** |

≈ 74 % del RTP viene de los bonus: rasgo de volatilidad muy alta (el juego base "devuelve poco"),
coherente con lo que reportan las reseñas (X9: "base game feels very slow").

### Distribución de premios (base, 10 M giros)

| Tramo (x apuesta) | Probabilidad | Aporte al RTP |
| ----------------- | ------------ | ------------- |
| 0                 | 74,46 %      | 0             |
| (0, 1)            | 19,44 %      | 7,05 %        |
| [1, 10)           | 5,29 %       | 11,71 %       |
| [10, 100)         | 0,61 %       | 19,54 %       |
| [100, 1 000)      | 0,19 %       | 45,20 %       |
| [1 000, 10 000]   | 0,0067 %     | 12,25 %       |

(Valores exactos por tramo en `docs/sim/base-10M-seed42.txt`.)

## 3. Estimación de alta precisión (`npm run calibrate -- --base 40000000 --bonus 4000000 --seed 31337`)

Descomposición: `RTP = líneas + cometas + P(FS)·E[FS] + P(SFS)·E[SFS]`, con E[·] estimado sobre 4 M
compras de FS y 2 M de SFS (EE ≈ 0,11 pp). Salida: `docs/sim/calibration-40M.txt`.

| Modo       | RTP estimado           | Desviación | ¿Dentro de ± 0,50? |
| ---------- | ---------------------- | ---------- | ------------------ |
| Base       | **96,260 %**           | −0,01 pp   | ✅                 |
| Boost      | **96,667 %**           | +0,40 pp   | ✅                 |
| Compra FS  | **96,619 %** (± 0,109) | +0,35 pp   | ✅                 |
| Compra SFS | **96,310 %** (± 0,121) | +0,04 pp   | ✅                 |

La compra de FS queda algo alta (+0,35 pp). Los pesos son enteros y un punto de peso del cometa en
la tabla de revelado de FS mueve ≈ 0,4 pp, así que no se puede afinar más sin cambiar la escala de
los pesos. Queda dentro de la tolerancia declarada.

## 4. Proceso de calibración (iteraciones)

| Iteración | Cambio                                                                                                | Resultado (RTP base)                                  |
| --------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| 0         | Valores provisionales de SPEC §4                                                                      | ≈ 4 100 % (cometas en tiras y premios medios de 8,9x) |
| 1         | Premios del cometa con media 3,2x; menos misterios                                                    | ≈ 610 %                                               |
| 2         | Cometa solo por revelado; tiras base ×3 (Baliza prima rara); dispersores de FS solo en rodillos 1 y 5 | ≈ 44 %                                                |
| 3         | Menos bloqueadores en FS (30 → 5) y en base (90 → 60)                                                 | ≈ 115 %                                               |
| 4         | Tabla de revelado propia para SFS; base 80 bloqueadores                                               | ≈ 80 %                                                |
| 5         | Densidad de dispersores 6/3/6/3/6; Boost con +3 bloqueadores                                          | ≈ 96 %                                                |
| 6         | Pesos de revelado ×2 para afinar; cometa FS 74, SFS 114                                               | **96,26 %**                                           |

## 5. Parámetros finales clave

- Tiras base: longitud 267–271; 78 bloqueadores por rodillo; 6 pilas de misterio (3/4); dispersores 6-3-6-3-6; 1 Baliza prima en el rodillo 3.
- Tiras Boost: iguales + 3 bloqueadores y dispersores 7-3-7-3-7.
- Tiras FS/SFS: longitud 52–53; 5 bloqueadores; dispersor solo en rodillos 1 y 5.
- Revelado del misterio: base (cometa 1 de 81), FS (cometa 74 de 1 634), SFS (cometa 114 de 1 674).
- Premio del cometa: media 3,21x (1x–250x).
- FS: x2 +2 por tirada; SFS: x10 +2; pilas iniciales de 5 en rodillos 2 y 4; retrigger +3.

## 6. Limitaciones honestas

- El juego de referencia no publica tiras ni pesos: **solo se iguala el RTP y el perfil de volatilidad**, no la distribución exacta de premios.
- "Volatilidad muy alta" no tiene una definición numérica pública. Aquí: σ ≈ 22× la apuesta, 74 % del RTP en bonus, 0,20 % de giros ≥ 100x.
- La simulación de 10 M giros es reproducible para `--seed 42` con 4 hilos; con otro número de hilos cambian las subsemillas y por tanto los números (no el RTP teórico).
