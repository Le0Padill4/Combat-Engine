# Combat-Engine: informe conjunto de Estructuras de Datos

**Borrador técnico para revisión del equipo; no es todavía la entrega final.**
El código de integración y esta selección de operaciones requieren aprobación
independiente. Las cifras y pruebas se atribuyen a su alcance real; completar
la revisión académica y verificar el ZIP antes de entregar.

## Motor y contratos

El motor C++17 registra perfiles, crea o recibe combatientes concretos y ejecuta
combates por turnos. Los resultados terminados actualizan estadísticas,
ranking e historial. El catálogo de I1 crea las cuatro clases originales;
el llamador conserva la propiedad de los combatientes y su tipo dinámico.
Un perfil inválido, ID repetido, combate incompleto o acción inválida se trata
según los contratos en `docs/integrante1/README.md` y
`docs/estado/integracion_i2_motor.md`. El historial tiene capacidad fija.

Una clave externa identifica un combate registrado. Una clave repetida se
rechaza antes de modificar combatientes. Se puede anular solo un evento aún
presente en la ventana del historial: al hacerlo se revierten estadísticas y
ranking y se libera su clave. Si el evento fue expulsado, no se anula y su
clave permanece reservada. El motor no promete concurrencia ni recuperación
transaccional ante fallos de asignación.

## Contribuciones

- I1: perfil y registro por ID, hash propia, candidato ordenado, catálogo y
  pruebas. Véanse `docs/integrante1/` y `benchmarks/i1/`.
- I2: reglas de turno, secuencia, integración, diferenciales y mediciones de
  lotes completos. Véanse `docs/estado/integracion_i2_motor.md` y
  `benchmarks/integracion*/`.
- I3: AVL y candidatos de ranking, historiales, estadísticas, referencia y
  mediciones. Véanse `docs/i3/` y `benchmarks/i3/`. Esos informes
  individuales conservan instantáneas históricas de PR y entornos; los
  resultados se distinguen de las pruebas integradas actuales.

## Escenarios propuestos para la comparación conjunta

Los porcentajes son cargas sintéticas diseñadas, no telemetría real. N es el
número de perfiles y H la capacidad del historial.

| Escenario | Mezcla de operaciones | Tamaño y distribución |
| --- | --- | --- |
| Consulta de catálogo | 90 % búsquedas, 5 % altas, 3 % combates, 2 % top-K | N = 1.000–64.000; IDs uniformes o 32 populares; H = 1.000 |
| Torneo activo | 10 % altas, 5 % búsquedas, 75 % combates, 5 % anulaciones, 5 % top-K | N = 1.000–64.000; pares e IDs sintéticos; H = 1.000–1.000.000 |
| Ranking en vivo | 5 % altas, 15 % búsquedas, 30 % combates, 25 % top-K, 15 % posiciones, 10 % anulaciones | N = 1.000–64.000; puntuaciones y anulaciones distribuidas; H = 1.000–1.000.000 |

## Seis operaciones candidatas para evaluación

Esta tabla es una propuesta para la revisión conjunta, no una afirmación de
que la rúbrica ya esté aprobada. L es la longitud de la clave, P el costo de
copiar un perfil, T las acciones ejecutadas, N los luchadores y H los eventos
visibles. Para hash se indica el caso esperado; puede degradarse por colisiones.
El costo total de un escenario incluye las operaciones de mantenimiento.

| Operación | Candidatos | Intercambio a revisar |
| --- | --- | --- |
| Alta de perfil | Hash encadenada / arreglo ordenado | La hash ofrece alta esperada O(L+P); el arreglo puede desplazar O(NP), pero su estructura estimada ocupa menos espacio en la medición aislada I1. |
| Búsqueda por ID | Hash / arreglo ordenado | Hash esperada O(L+P), arreglo O(L log N+P). El arreglo reduce espacio estructural estimado; la hash ganó en tiempo en la corrida de búsqueda. |
| Registrar un resultado | Ranking AVL / heap construido en consulta | Ambos mantienen estadísticas e historial; AVL actualiza ranking en O(log N), mientras HeapSelect actualiza su almacén en O(1) y paga la construcción al consultar top-K. Una carga de muchas actualizaciones y pocas consultas puede favorecer al segundo. |
| Consultar top-K | AVL aumentado / heap en consulta | AVL O(log N+K); heap O(N+K log N) y espacio temporal O(N). El mantenimiento previo forma parte del costo de cada escenario. |
| Consultar posición | AVL aumentado / arreglo ordenado | Consulta O(log N) en ambos, además de resolver el ID; el arreglo puede desplazar O(N) al actualizar, pero tiene menor espacio estructural estimado. |
| Anular resultado | Buffer circular / lista doble con índice | El adaptador integrado primero copia y busca hasta H eventos O(H), después delega la anulación y la actualización del ranking. El buffer desplaza hasta O(H); la lista usa índice para el retiro esperado O(1), con más estructura. La medición integrada conserva ese costo común. |

Los benchmarks individuales aportan evidencia adicional, pero no se suman
tiempos de máquinas o cargas distintas. Falta validar con el equipo que las
seis comparaciones y sus escenarios satisfagan la rúbrica; especialmente deben
revisarse la ventaja espacial estimada y los costos compartidos de alta y
registro de resultados. No se presenta una operación simple como comparación
válida sin esa revisión.

## Diseño elegido e invariantes

I1 ratifica alta y búsqueda con el alcance espacial y los costos compartidos
del anexo [`CIERRE_ACADEMICO_20261130.md`](integrante1/CIERRE_ACADEMICO_20261130.md).
En particular, O(L+P) es el costo del registro hash aislado: el alta integrada
también mantiene el ranking, por lo que con AVL suma O(L log N). La ventaja
espacial del vector es estimada y parcial; no equivale a memoria residente de
todo el motor. El anexo conserva los límites de la referencia mixta y las
preguntas de defensa sobre módulos de I2/I3. Se somete a revisión del equipo.

La configuración por defecto usa hash propia para perfiles, AVL propio para
ranking y buffer circular para eventos: tres familias, con hash y AVL
implementados por el equipo. Las claves del registro son únicas y pertenecen
al bucket correcto; el AVL mantiene orden, altura, balance y tamaños de
subárbol; el historial conserva tamaño acotado e IDs crecientes. Las pruebas
ejecutan los verificadores y contrastan estadísticas, ranking e historial.
La lista doble de I3 y los candidatos de ranking se conservan para comparar.

El almacenamiento compartido incluye el registro de perfiles, índice de
resultados, ranking, historial y claves externas. Cada alta actualiza registro
y resultados; cada combate terminado actualiza estadísticas, ranking,
historial y claves. Las claves de eventos expulsados permanecen almacenadas,
por lo que el espacio de idempotencia crece con resultados registrados.
La anulación integrada copia primero la ventana: O(H) espacio temporal y tiempo,
antes de los costos propios de historial y ranking.

## Pruebas y mediciones observadas

Con clang++ C++17 y ASan/UBSan pasaron las pruebas de integración dirigidas,
los 12 combates entre las cuatro clases originales y la regresión de posición,
anulación, expulsión y reutilización de clave. Una secuencia fija de 10.000
operaciones mixtas comparó historial circular y lista doble con una referencia
de listas: 166 combates registrados, 74 anulados, 1.146 claves duplicadas y
41 solicitudes con IDs ausentes. La secuencia comprueba altas, búsquedas,
combates, anulaciones, posiciones, ranking, historial y estadísticas; usa
personajes base uniformes y combates de un turno. No cubre allí todas las
habilidades, empates o valores extremos; hay pruebas dirigidas adicionales.

La medición integrada de búsqueda y ranking en
`benchmarks/integracion/resultados/` contiene dos cargas, cuatro tamaños y
tres repeticiones; los checksums coinciden. En búsqueda la hash ganó en tiempo
en todos los puntos medidos; la ventaja de espacio del arreglo procede de la
estimación estructural aislada de I1 y excluye buffers de cadenas y asignador.

La medición integrada de historial en
`benchmarks/integracion_historial/resultados_20261129/` contiene dos cargas,
cuatro tamaños, tres repeticiones, 48 filas y 24 pares de checksum. En N=2048,
el buffer/lista tardó 1,265/1,570 ms en el lote de lecturas y 11,699/9,363 ms
en el lote con mitad de anulaciones. Una máquina y tres repeticiones no
demuestran una garantía general. La documentación de cada benchmark explica
reproducción, costos incluidos y límites.

## Reproducción y cierre pendiente

```sh
cmake -S tests/integracion -B build-integracion -DCMAKE_BUILD_TYPE=Debug
cmake --build build-integracion --config Debug
ctest --test-dir build-integracion -C Debug --output-on-failure
python3 benchmarks/integracion_historial/ejecutar.py --out /ruta/nueva/medicion
```

Faltan la revisión independiente del head de integración, la validación
académica de la tabla y los escenarios, y una revisión de la referencia lenta
frente a todas las operaciones acordadas. El script del benchmark exige un
directorio nuevo para conservar los resultados anteriores. Aún no se ha
preparado ni comprobado el ZIP definitivo desde una carpeta limpia.
