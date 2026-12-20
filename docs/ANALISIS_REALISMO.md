# Análisis de diseño: Nebula Rift frente a tragaperras reales de alta volatilidad

> Objetivo del proyecto: que una persona con problemas de juego **viva** la experiencia de una tragaperras
> real **sin apostar** y **vea por dentro** cómo funciona. Créditos ficticios · Solo +18 · Sin dinero real.
>
> Los datos de juegos comerciales vienen de reseñas públicas de terceros (fuentes al final). Pueden variar
> según el operador y la versión, y **no** se han extraído de los juegos. Lo marcado «de memoria» no se ha
> verificado en esta sesión.

## 1. Resumen del juego (estado v0.3.1, antes de esta fase)

### Mecánicas

- **Rejilla y líneas:** 5×5, 50 líneas fijas. Paga de izquierda a derecha con 3 o más iguales. El comodín
  (agujero negro) sustituye a los símbolos de pago.
- **Misterio («?»):**
  - En el juego base caen nebulosas sueltas; todas revelan el mismo símbolo.
  - En Free Spins hay dos pilas de 5 «?» en los rodillos 2 y 4. Bajan una fila por tirada y el bonus dura
    mientras quede alguna pila en pantalla.
- **Monedas estelares:** valen de x1 a x100 la apuesta. En el juego base solo pagan si hay un **Colector**
  (rodillo 5), que las recoge y concede un **respin** (encadenable hasta 10). Un **Multi** (x2/x3/x5/x10)
  multiplica todas las monedas.
- **Free Spins:**
  - Se activa con 3 balizas.
  - Multiplicador x2 que sube +2 por tirada.
  - Cada baliza alarga su pila 3 filas.
  - Las monedas se cobran solas.
- **Super Free Spins:** 3 balizas, al menos una «prima». Multiplicador inicial x10.
- **Otras funciones:**
  - Boost: coste ×1,2 y más balizas.
  - Compra de bonus: FS por 100x, SFS por 250x.
  - Tope de premio: 10 000x.

### Matemáticas

Calibración de 20 M de rondas (`docs/CALIBRATION.md`):

| Modo       |                                RTP |
| ---------- | ---------------------------------: |
| Base       | **96,53 %** (diseño 96,27 % ± 0,5) |
| Boost      |                            96,25 % |
| Compra FS  |                            96,36 % |
| Compra SFS |                            96,19 % |

- **Reparto del RTP base:**
  - líneas: 16,4 %;
  - monedas con Colector: 11,1 %;
  - Free Spins: 53,5 %;
  - Super Free Spins: 15,6 %.
- **El 69 % del RTP está en los bonus.** Es la firma de la alta volatilidad: el juego base devuelve poco y casi
  todo el «retorno» llega en eventos raros.
- **Frecuencias:**
  - rondas con premio: 25,9 %;
  - Free Spins: 1 de cada 180 rondas;
  - Super Free Spins: 1 de cada 1 543;
  - respins: 0,028 por ronda.
- **Tabla de premios** (× apuesta total, por línea, para 3 / 4 / 5 iguales):

  | Símbolo   | 3 iguales | 4 iguales | 5 iguales |
  | --------- | --------: | --------: | --------: |
  | Comodín   |         1 |         3 |        10 |
  | Planeta   |       0,8 |       2,5 |         8 |
  | Luna      |       0,6 |         2 |         6 |
  | Cohete    |       0,5 |       1,5 |         4 |
  | Estrella  |       0,4 |         1 |         3 |
  | Cristal   |       0,2 |       0,5 |         1 |
  | Engranaje |       0,2 |       0,5 |         1 |
  | Antena    |       0,1 |       0,3 |       0,8 |
  | Cápsula   |       0,1 |       0,3 |       0,8 |

- **RNG:** xoshiro128** con semilla (modo prueba) o `crypto.getRandomValues`. Es inyectable y el motor es puro.

### Sonido

Síntesis Web Audio, sin archivos de audio:

- giro, parada de cada rodillo, revelado, latido de suspense, monedas con tono ascendente, colector,
  multiplicador, caída de pila;
- fanfarria escalada en 5 niveles.

### Animaciones

PixiJS v8:

- rodillos con aceleración, crucero, frenada y rebote;
- volteo del misterio, caída de pilas en 5 tiempos, vuelo de monedas al Colector, rayos del Multi;
- celebraciones en 5 niveles (premio, buen, gran, mega, máximo), con confeti, ondas, sacudida y zoom;
- respeta `prefers-reduced-motion`.

### Flujo de una tirada

1. Pulsar GIRAR.
2. El motor decide **todo** el resultado de una vez (`playRound`).
3. Se cobra la apuesta.
4. Los rodillos giran y paran escalonados.
5. Las «?» hacen suspense y se revelan.
6. Las monedas muestran su valor; si hay Multi, multiplica, y si hay Colector, recoge y da un respin.
7. Se pintan las líneas ganadoras.
8. Si hay 3 balizas, empieza el bonus (intro, tiradas y total).
9. Celebración según el premio frente al coste.
10. Se abona el premio.

## 2. Comparación con tragaperras reales

Juegos de referencia, todos de volatilidad alta:

| Juego               | Proveedor    | RTP     | Premio máx. | Mecánica central                                                                                             |
| ------------------- | ------------ | ------- | ----------- | ------------------------------------------------------------------------------------------------------------ |
| **Razor Shark**     | Push Gaming  | 96,70 % | ~85 000x    | Pilas misteriosas de 4 que se desplazan («nudge») y suben un multiplicador global +1; Free Spins con 3 minas |
| **Money Train 2**   | Relax Gaming | 96,4 %  | 50 000x     | Bonus «Money Cart» con valores, colectores, pagadores y símbolos persistentes                                |
| **Dead or Alive 2** | NetEnt       | 96,8 %  | 111 111x    | Comodines pegajosos en 3 modos de Free Spins elegibles                                                       |

### Tabla comparativa

| Factor                                            | Cómo lo hace la real                                                                                                                                                                                                                                         | Cómo lo hace la mía (antes)                                                           | Qué falta                                                                                                                                              | Prioridad            |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------- |
| **Reforzamiento variable** (frecuencia y tamaño)  | Premios pequeños frecuentes, premios enormes rarísimos. Más del 60 % del RTP está en bonus (de memoria). Razor Shark: bonus aprox. cada 1/200–1/300.                                                                                                         | Igual: 25,9 % de rondas con premio, 69 % del RTP en bonus, FS 1/180.                  | Nada en la mecánica. Falta **enseñarlo** en la sesión: la frecuencia real de premios y cuántos son pérdidas.                                           | Alta (transparencia) |
| **Casi-premios (near-miss)**                      | Las paradas son aleatorias, pero 2 scatters a la vista llaman la atención y los rodillos siguientes se ralentizan con sonido de tensión («anticipación»). En algunas jurisdicciones está prohibido fabricar casi-premios alterando las paradas (de memoria). | No había anticipación. Los 2 scatters pasaban sin aviso.                              | **Anticipación**: ralentizar los rodillos restantes con 2 balizas (solo presentación; el resultado ya está decidido). **Contador** de casi-premios.    | **Alta**             |
| **Pérdidas disfrazadas de victoria (LDW)**        | Muy habitual: ganar 0,40 con 1,00 apostado suena y brilla como un premio. El Reino Unido prohibió desde octubre de 2021 sonidos e imágenes de premio cuando el retorno es menor o igual que la apuesta.                                                      | Desactivado por diseño: no se celebraba nada ≤ apuesta.                               | Para vivir la experiencia real: **modo realista** que las celebra como la real, más un **contador** que las desenmascara. En modo honesto, como antes. | **Alta**             |
| **Símbolos misteriosos**                          | Razor Shark: pilas de misterio que se desplazan y revelan el mismo símbolo.                                                                                                                                                                                  | Sí: nebulosas sueltas y pilas en FS con suspense, revelado y golpe premium.           | Nada.                                                                                                                                                  | —                    |
| **Wilds que se desplazan / pegajosos**            | Dead or Alive 2: comodines pegajosos en Free Spins. Otros juegos tienen comodines que caminan (de memoria).                                                                                                                                                  | Comodín estático. Las pilas «?» bajan (efecto parecido a un comodín que se desplaza). | Comodín pegajoso o andante: es otra mecánica que obligaría a recalibrar. **No se añade** (fuera de alcance; se documenta).                             | Baja                 |
| **Multiplicadores**                               | Razor Shark: multiplicador global que sube con cada desplazamiento. Money Train: multiplicadores sobre valores.                                                                                                                                              | FS: x2 +2 por tirada. Multi x2–x10 sobre monedas.                                     | Nada.                                                                                                                                                  | —                    |
| **Bonus con premio oculto**                       | Money Train 2: valores ocultos que se revelan al final. Razor Shark: «Razor Reveal».                                                                                                                                                                         | Monedas con valor que se descubre con volteo, y revelado del misterio.                | Nada.                                                                                                                                                  | —                    |
| **Ritmo de tirada**                               | 2–3 s por tirada. En el Reino Unido, mínimo 2,5 s por ciclo desde 2021.                                                                                                                                                                                      | Unos 2,5 s; los bonus son más lentos y dramáticos.                                    | Medir y mostrar el **ritmo real** de la sesión (tiradas por hora).                                                                                     | Media                |
| **Turbo**                                         | Común fuera del Reino Unido (allí prohibido desde 2021).                                                                                                                                                                                                     | Sí (animaciones al 45 %).                                                             | Contar las tiradas en turbo y explicar el efecto en «Ver la verdad».                                                                                   | Media                |
| **Autoplay**                                      | Común fuera del Reino Unido (allí prohibido).                                                                                                                                                                                                                | Sí, con límites de tiradas, de pérdida y de premio.                                   | Contarlo en el resumen.                                                                                                                                | Media                |
| **Parar carretes (slam stop)**                    | Común (prohibido en el Reino Unido: da ilusión de control).                                                                                                                                                                                                  | Sí: pulsar durante el giro para (ACELERAR).                                           | Explicar que parar **no cambia** el resultado (ya decidido) y contar cuántas veces se usó.                                                             | Media                |
| **Sonido y luces escalados**                      | Fanfarrias y animaciones que crecen con el premio. En muchos juegos también suenan con premios menores que la apuesta.                                                                                                                                       | 5 niveles según el premio frente al coste.                                            | En modo realista, celebrar también las LDW. Opción **«Reducir destellos»** propia, aunque el sistema no tenga activado «reducir movimiento».           | Alta (accesibilidad) |
| **Anticipación en el bonus**                      | Intro, suspense, giros lentos con 2 scatters y revelados escalonados.                                                                                                                                                                                        | Intro, suspense de «?» y revelado. Faltaba la anticipación de scatters en base.       | La misma anticipación de scatters (ver casi-premios).                                                                                                  | Alta                 |
| **Gamble / doblar**                               | Común en tragaperras clásicas (doble o nada, color de carta). Poco común en las de vídeo modernas citadas.                                                                                                                                                   | No existe.                                                                            | Se podría añadir un «doblar» justo (50 %, valor esperado neutro). Se deja **pendiente**: añade riesgo y poco aprendizaje frente a lo demás.            | Baja                 |
| **Transparencia** (sin equivalente en las reales) | El Reino Unido obliga a mostrar pérdidas o ganancias y tiempo de sesión.                                                                                                                                                                                     | Tiempo y neto en el menú; recordatorio cada 30 min.                                   | Panel de sesión visible, «Ver la verdad», contadores de trucos, euros reales, salida siempre visible, ayuda (Jugar con Responsabilidad y FEJAR).       | **Obligatoria**      |

## 3. Plan de implementación (por prioridad)

1. **Modo realista**, activado por defecto y con interruptor:
   - las pérdidas disfrazadas suenan y brillan como premio;
   - el panel las cuenta y muestra lo que pasó en realidad.
2. **Anticipación de balizas:**
   - con 2 balizas a la vista, los rodillos restantes giran más tiempo, con sonido de tensión y marco luminoso;
   - el resultado no cambia;
   - si no llega la tercera, cuenta como casi-premio.
3. **Capa de transparencia:**
   - panel de sesión siempre visible;
   - contadores de LDW, casi-premios, turbo, autoplay y paradas;
   - botón «Ver la verdad» con euros reales;
   - aviso de realidad configurable;
   - botón Salir;
   - enlaces de ayuda;
   - persistencia de la sesión al recargar.
4. **Cero errores:**
   - una sola fuente de aleatoriedad para el juego;
   - simulador de 10 M que verifica RTP, frecuencia de FS, LDW y casi-premios;
   - tests de recarga y de doble clic;
   - opción «Reducir destellos»;
   - rendimiento en móvil.

## Fuentes

- Razor Shark (RTP, premio máximo, pilas misteriosas): [PokerListings](https://www.pokerlistings.com/online-slots/free/razor-shark), [OLBG](https://www.olbg.com/slots/games/razor-shark), [Adventure Gamers](https://adventuregamers.com/online-slots/razor-shark).
- Money Train 2: [PokerListings](https://www.pokerlistings.com/online-slots/free/money-train-2), [OLBG](https://www.olbg.com/slots/articles/money-train-slots).
- Dead or Alive 2: [Gambling.com](https://www.gambling.com/uk/online-casinos/slots/games/dead-or-alive-2), [OLBG](https://www.olbg.com/slots/games/dead-or-alive-2).
- Reglas del Reino Unido de 2021 (turbo, autoplay, LDW, 2,5 s): [Gambling Commission](https://www.gamblingcommission.gov.uk/news/article/gambling-commission-announces-package-of-changes-which-make-online-games), [GamCare](https://www.gamcare.org.uk/news-and-blog/news/new-rules-announced-for-online-slots-games).

## 4. Qué se ha implementado (v0.4: realismo y transparencia; matemáticas `0.3.0` sin cambios)

### Fase 2: realismo

Se copian mecánicas, nunca recursos; todo el arte y el sonido son propios y sintetizados.

- **Modo realista**, activo por defecto (Menú ☰ → «Modo realista»):
  - celebra como una tragaperras real: mide el premio contra la apuesta base y suena y brilla con cualquier
    premio > 0, también con las pérdidas disfrazadas y con un bonus comprado que devuelve menos de lo que costó;
  - el mensaje dice solo «¡GANAS X!», sin aclarar que es pérdida neta;
  - desactivado, vuelve el modo honesto anterior: solo celebra la ganancia neta y el mensaje dice «Recuperas X de Y (pérdida neta Z)».
- **Anticipación de balizas:**
  - con 2 balizas a la vista, cada rodillo restante gira 1,1 s más que el anterior, con marco dorado
    pulsante y zumbido ascendente (`tension`);
  - solo es presentación: el test E2E comprueba que el resultado aterriza idéntico al plan;
  - código: `engine/insight.ts` (`anticipationReels`) y `ui/reels.ts` (`SpinOptions.anticipate`).
- **Clasificación pura de cada ronda** (`engine/insight.ts`):
  - pérdida disfrazada (0 < premio ≤ coste, criterio UKGC 2021);
  - casi-premio (2 balizas sin bonus);
  - anticipación, turbo, autoplay, paradas manuales y compras.

### Fase 3: capa de transparencia

- **Saldo 100 % ficticio:**
  - no hay compras con dinero real, ni recompensas canjeables, ni rachas diarias, ni rankings;
  - la «recarga» escondida da créditos ficticios gratis y no cuenta como ganancia en la verdad.
- **Panel de sesión siempre visible**, bajo la cabecera:
  - tiradas, tiempo jugado, apostado y pérdida neta real;
  - contadores de **pérdidas disfrazadas** y **casi-premios**, que laten cuando suben.
- **«Ver la verdad»** (botón siempre visible, también al Salir y desde el aviso de realidad):
  - lo que habrías perdido en euros reales (1 crédito = 1 €);
  - el porcentaje de rondas «con premio» frente al de rondas en las que de verdad ganaste;
  - la pérdida esperada con el RTP;
  - una proyección a tu ritmo y con tu apuesta, por hora y por año a una hora al día;
  - la lista de trucos que actuaron, con cuántas veces y qué te costaron.
- **Salir:**
  - muestra el resumen final, deja la máquina inerte, borra la sesión guardada y ofrece empezar de cero.
- **Aviso de realidad** cada 5, 10, **15** (por defecto), 30 o 60 minutos:
  - muestra el tiempo, las tiradas, el neto y su equivalente en euros;
  - botones «Ver la verdad» y «Seguir».
- **Ayuda siempre visible:** aviso +18 y enlaces a Jugar con Responsabilidad (jugarbien.es) y a FEJAR (fejar.org).
- **Persistencia:**
  - el saldo, las estadísticas y el registro de la verdad se guardan en `localStorage` **antes** de animar
    cada ronda;
  - recargar a mitad de tirada no devuelve la apuesta ni pierde el premio;
  - los datos manipulados se rechazan: `GameSession.restore` comprueba que saldo = inicial + recargas − apostado + ganado.
  - «Reiniciar créditos» no borra la verdad.

### Fase 4: cero errores

- **Una sola fuente de aleatoriedad:**
  - `rng` (`CryptoRng`, o xoshiro128** con `?seed=`) decide todas las rondas y la sesión restaurada;
  - `tests/rng-source.test.ts` lo comprueba de forma estática: sin `Math.random` en el motor ni en el
    controlador, y ninguna función de presentación genera resultados;
  - `Math.random` solo mueve partículas y ruido de audio.
- **Simulador de 10 M de rondas con verificación:** `npm run sim -- --spins 10000000 --seed 2026 --verify`
  (`docs/sim/verify-10M-seed2026.txt`).

  | Medida                             | Resultado                                               | Diseño        | Veredicto |
  | ---------------------------------- | ------------------------------------------------------- | ------------- | --------- |
  | RTP                                | 97,23 % (IC 99 % 95,58–98,87 %; error estándar 0,64 pp) | 96,27 %       | OK        |
  | Free Spins                         | 1 de cada 179,0                                         | 1/180 ± 5 %   | OK        |
  | Super Free Spins                   | 1 de cada 1 523                                         | 1/1543 ± 15 % | OK        |
  | Rondas con premio                  | 25,93 %                                                 | —             | —         |
  | Ganancia neta real                 | **6,31 %**                                              | —             | —         |
  | Pérdidas disfrazadas               | **19,63 %** (3 de cada 4 «premios»)                     | —             | —         |
  | Casi-premios (2 balizas sin bonus) | 6,31 %                                                  | —             | —         |
  | Volatilidad (σ)                    | 20,2 × el coste                                         | —             | —         |

  Un segundo lote (semilla 77, `docs/sim/verify-10M-seed77.txt`) da también OK:
  - RTP 96,89 % (IC 99 % 95,23–98,55 %);
  - Free Spins 1/180,0;
  - Super Free Spins 1/1541;
  - pérdidas disfrazadas 19,61 %;
  - ganancia neta 6,30 %.

  > Con σ ≈ 20× el coste, 10 M de rondas dejan un error estándar de 0,64 pp en el RTP: la tolerancia de
  > ±0,5 pp **no se puede comprobar** con un solo lote de 10 M. Por eso la verificación exige que el objetivo
  > quede dentro del IC 99 %. La estimación precisa (96,53 %) es la calibración compuesta de
  > `docs/CALIBRATION.md` (20 M de rondas base y 2 M de bonus).

- **Tests nuevos:**
  - Unitarios (`tests/insight.test.ts`, `tests/rng-source.test.ts`): LDW, casi-premios, anticipación,
    registro de la verdad, `restore` (válido y manipulado), `verify()` y fuente única de RNG.
  - E2E:
    - modo realista con contadores exactos frente al historial;
    - «Ver la verdad»;
    - Salir;
    - **estado tras recargar**, también a mitad de ronda;
    - **doble clic y clics repetidos en turbo** sin cobros duplicados;
    - opciones recordadas;
    - aviso de realidad con sus botones;
    - enlaces de ayuda;
    - anticipación en la galería.
- **Accesibilidad:**
  - opción **«Reducir destellos y temblores»**, independiente de `prefers-reduced-motion`:
    - flashes al 15 %;
    - temblor al 25 % y zoom de impacto al 30 %;
    - rayos sustituidos por resplandor;
    - sin destellos en el latido del suspense;
  - el latido del suspense destella como mucho 2 veces por segundo (WCAG 2.3.1: menos de 3 por segundo);
  - el resto de pulsos van a 1,3–2,2 Hz;
  - el análisis axe WCAG 2 A/AA sigue limpio.
- **Rendimiento en móvil:**
  - en calidad baja (manual o automática cuando caen los FPS), el lienzo pasa a resolución 1× en lugar de 2×;
  - medición en este contenedor, con Chromium y render por software, sin GPU, emulando un Pixel 7:

  | Pixel 7 (emulado) | Reposo | Free Spins |
  | ----------------- | ------ | ---------- |
  | Calidad alta (2×) | 13 fps | 10,5 fps   |
  | Calidad baja (1×) | 49 fps | 37 fps     |

  Un móvil real tiene GPU y dará más. Las cifras sirven para comparar, no como valor absoluto.

### Pendiente o fuera de alcance

- **Doblar (gamble):** no se ha implementado (prioridad baja; ver la tabla).
- **Comodines pegajosos o andantes:** cambiarían las matemáticas y obligarían a recalibrar.
- **Medición en un móvil físico.**
- **Revisión de los textos educativos por profesionales del tratamiento del juego** (por ejemplo, FEJAR).
- **Precisión del RTP:** la tolerancia de ±0,5 pp solo se demuestra con la calibración compuesta, no con un lote directo de 10 M.
