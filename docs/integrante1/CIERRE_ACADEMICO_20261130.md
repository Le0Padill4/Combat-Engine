# Aporte I1 al informe y validación de operaciones

30 nov 2026. Aporte para revisión externa del informe conjunto. Conserva el
juego C++17 y sus cuatro tipos concretos; no cambia combate, AVL o frontend.

## Operaciones de I1 y casos borde

| Operación | Contrato | Candidatos |
| --- | --- | --- |
| Alta de perfil | Perfil sintético validado → estado; ID repetido se rechaza sin sustituir; perfil inválido no cambia el registro. Mantiene registro y resultados con el mismo ID. | Hash propia encadenada / vector ordenado. |
| Búsqueda por ID | ID → copia independiente del perfil o ausencia; no modifica HP/KI ni convierte un ID ausente en un personaje base. | Hash / búsqueda binaria sobre vector ordenado. |

La fábrica del catálogo mantiene personaje-1 Sexitar, personaje-2 François,
personaje-3 Leo2 y personaje-4 Leo1. La definición registrada usa máximos y
habilidades; los objetos vivos conservan su estado y tipo dinámico. Las pruebas
verifican los cuatro tipos y 12 pares de combate, IDs en resultados y rechazo
de claves duplicadas antes de modificar personajes.

## Intercambio real de los candidatos

Hash favorece altas desordenadas y consultas exactas frecuentes. El vector
puede ser preferible en un catálogo de muchas lecturas con presupuesto de
espacio estructural: la medición aislada I1 estima menos bytes para el vector.
La hash ganó en tiempo de búsqueda en todos los puntos conservados; no se
afirma que el vector haya ganado tiempo ni que se haya medido memoria residente.
La construcción diagnóstica no se cuenta como otro benchmark independiente.

El escenario espacial se evalúa manteniendo idénticos ranking, historial,
estadísticas y claves. Si S es su costo común, se comparan S+registro_vector y
S+registro_hash, no solo dos contenedores aislados. La diferencia estimada del
registro persiste, pero su porcentaje en el motor puede ser pequeño. La cota
de memoria del proceso debe incluir buffers de strings, asignador e
idempotencia antes de prometer que cabe en una cantidad concreta de RAM.

Con ese alcance, I1 propone alta y búsqueda como dos operaciones distintas
(escritura frente a lectura), con dos candidatos equivalentes. La validación
conjunta debe ratificar registrar resultado, top-K, posición y anulación de
I3/I2 para las seis del informe. Reutilizar estructuras en varias operaciones
no crea una familia adicional. Alternar dos actores no justifica contar un
heap como una operación académica no obvia.

## Costos que deben sumarse

N: perfiles; L: longitud de ID; P: tamaño/costo de copiar perfil; H: capacidad
del historial; Q: claves de resultados aceptados aún reservadas; K: salida.
Los costos de hash son esperados/amortizados con distribución normal y pueden
degradarse hasta lineales por colisiones; copiar strings no es gratis.

| Operación del registro | Hash | Vector ordenado |
| --- | --- | --- |
| Buscar y devolver copia | O(L+P) esperado | O(L log N+P) peor caso |
| Alta aislada | O(L+P) esperado amortizado; rehash individual O(N(L+P)) | O(L log N+NP), cota conservadora por desplazamientos/copias |
| Espacio persistente | O(N(L+P)+buckets), con clave duplicada | O(NP) más capacidad reservada |

En **alta integrada**, ambos candidatos pagan además índice ID→slot de I3,
estadísticas, inserción en el ranking y copia a ids_. Con AVL, la inserción del
ranking cuesta O(L log N); por eso la alta completa no se describe como O(1)
solo porque el registro use hash. La reserva de vectores agrega amortización
y picos de realocación. No se promete atomicidad si falla una asignación.

Cada resultado terminado suma estadísticas de ambos participantes, actualiza
dos claves del ranking y escribe historial e índices de idempotencia. Con AVL
hay O(L log N) de ranking más el costo del combate, historial y hashes.
Consultar posición incluye resolver el ID; top-K incluye materializar K
entradas y copiar sus IDs. El escenario de pocos top-K y muchas actualizaciones
puede favorecer ranking sin ordenar/heap en consulta; otro con muchas consultas
puede favorecer el AVL. Las mediciones I3 ya incluyen mezclas de ambas.

La anulación integrada primero materializa y busca hasta H eventos: O(H) tiempo
y espacio temporal, multiplicado por el tamaño de strings/eventos copiados.
Después lista doble retira esperado O(1), o buffer desplaza hasta O(H), y ambos
revierten ranking/estadísticas. No se vende anulación integrada O(1) por usar
lista: el costo común puede dominar. La corrida integrada publicada favoreció
buffer en lecturas y lista en anulaciones para tres de cuatro tamaños.

El historial acotado no acota la memoria total: claves expulsadas permanecen
reservadas y Q puede crecer. MotorIntegrado conserva su conjunto de claves e
I3 su mapa de eventos; ambos costos cuentan. Anular dentro de la ventana libera
ambas claves; fuera de ella devuelve false y conserva la reserva. Invariantes
comprueban unicidad de perfiles, identidad entre módulos y coherencia de
estadísticas/ranking/historial. No garantizan recuperación ante falta de memoria.

## Evidencia y límites

En la revisión del head 00a8bd4 compilé con Clang 23.1.6/C++17, aserciones activas
y advertencias como errores. Pasaron las cinco pruebas: integración dirigida,
10.000 solicitudes de combate (205 resultados), posición/anulación, 10.000
operaciones mixtas (166 registros, 74 anulaciones) y 12 combates con derivados.
Los seis workflows del head estaban satisfactorios al aprobar #11. El registro
I1 y resultados I3 mantienen sus diferenciales propios de 36.000 y 400.000
operaciones, respectivamente; no se suman para anunciar una corrida global.

La secuencia mixta usa personajes base y combates de un turno; la prueba
dirigida aporta derivados. No demuestra todas las habilidades/empates/valores
extremos en una misma referencia lenta completa. Una secuencia incompleta
puede modificar personajes vivos sin registrar estadísticas ni consumir clave;
el llamador debe contemplar ese contrato al reintentar. No hay concurrencia.

No medí tiempos nuevos: los CSV conservan sus entornos y fechas. La hash ganó
búsquedas; el vector aportó espacio estructural estimado. I3 comparó ranking y
historial en otra máquina: no se suman tiempos entre máquinas ni se presenta
su medición aislada como medición del adaptador integrado. Los dos benchmarks
integrados y sus límites están en `benchmarks/integracion*/`.

## Comandos y defensa de I1

```sh
node scripts/i1/verificar.js test --cxx clang++
cmake -S tests/integracion -B build/integracion -DCMAKE_BUILD_TYPE=Debug
cmake --build build/integracion --config Debug
ctest --test-dir build/integracion -C Debug --output-on-failure
```

CMake/CTest se verificó por CI, no se ejecutó localmente. Los ejecutables de
las cinco pruebas sí se compilaron y ejecutaron localmente. El comando de
benchmark I1 está en su README y reemplaza resultados; conservar la corrida
anterior. El ZIP académico debe excluir ejecutables e historial Git y probarse
extraído con todos sus archivos seleccionados y revisados por el equipo.

- Explicar un rehash con copia fallida y por qué no deja medio registro.
- Explicar por qué getHpMax/getKiMax pertenecen a la definición y HP/KI vivos
  no; mostrar que la fábrica no pierde despacho virtual de un derivado.
- Explicar el AVL I3: orden, balance, tamaño de subárbol y desempate por ID.
- Mostrar qué cambia al anular, qué sucede al expulsar un evento y por qué las
  claves consumen memoria aunque el historial sea acotado.
- Comparar costo aislado y costo de alta integrada; reconocer la estimación
  espacial y el fixture limitado sin inventar una victoria temporal del vector.

Codex asistió implementación/revisión; Clang, Node y las herramientas de
medición declaradas en cada contribución produjeron la evidencia citada.
