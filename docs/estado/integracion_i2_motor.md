# Integración provisional de Combat-Engine

## Actualización de integración

Los PR #6, #7, #8, #9, #10 y #12 se integraron en `main`. El adaptador
rechaza ganadores ajenos; las referencias históricas a dependencias o al
defecto pendiente en el texto de abajo describen la instantánea anterior.
La integración sigue pendiente de revisión independiente.

El motor expone `posicion(id)` y `anular_resultado(id)` mediante I3.
La anulación busca el evento dentro de la ventana, revierte estadísticas y
ranking y libera su clave externa. Un evento expulsado no se puede anular y su
clave permanece reservada. La búsqueda del evento copia hasta H elementos:
cuesta O(H) tiempo y espacio temporal, además de la anulación y mantenimiento
de ranking de I3. El parámetro opcional de historial permite contrastar el
buffer circular con la lista doble de I3 bajo el mismo contrato.

Con clang++ C++17, ASan/UBSan y advertencias como errores pasaron las pruebas
de posición, anulación, expulsión y reutilización de clave. Una secuencia
reproducible de 10.000 operaciones mixtas comparó ambos historiales con
modelos de listas: 166 combates registrados, 74 anulados, 1.146 claves
duplicadas y 41 solicitudes con IDs ausentes. Comprueba registros, búsquedas,
combates, anulaciones, posiciones, top-K, historial y estadísticas. El fixture
usa luchadores base de atributos uniformes y combates de un turno; no cubre en
esa secuencia habilidades derivadas, empates ni todos los valores extremos.
Las clases derivadas se prueban por separado.

## Instantánea anterior

Esta rama depende de los PR #6, #7, #8, #9 y #10; incorpora temporalmente los
heads de I1 e I3 para compilar la integración. No sustituye su revisión ni
corrige por cuenta propia los archivos de otros integrantes. No fusionar hasta
resolver las dependencias, el hallazgo del adaptador de #10 y la revisión cruzada.

`MotorIntegrado` combina `RegistroPersonajesHash` de I1, `Combate` de I2 y
`MotorResultados<RankingAVL, HistorialCircular, IndiceHashI1>` de I3. Recibe
combatientes por referencia para conservar el despacho virtual y comprueba que
sus atributos coincidan con los perfiles registrados. Una clave externa no nula
identifica cada combate registrado y una clave repetida se rechaza antes de
alterar combatientes. Se comprueba la lista completa de acciones antes de
empezar, incluso acciones posteriores a una posible victoria. Una secuencia que
no termina puede cambiar el estado vivo de los objetos del llamador, pero no
modifica estadísticas ni historial. Antes de especiales se rechaza ataque mayor
que INT_MAX/2 para evitar el desbordamiento existente en los métodos de daño.

El contrato aún requiere acuerdo: propiedad y vida útil, secuencias incompletas,
resultados tras errores, reglas de puntuación y límites del historial. La clase
no garantiza recuperación transaccional frente a excepciones de asignación de
memoria y no implementa persistencia ni concurrencia. El adaptador I3 conserva
el hallazgo de su revisión para ganadores ajenos; el `Combate` usado aquí devuelve
solo alguno de sus propios combatientes o nullptr, pero no se considera resuelto
el defecto general del adaptador.

## Pruebas realizadas

En macOS, clang++ C++17 con `-Wall -Wextra -Werror` y sanitizadores de
direcciones y comportamiento indefinido: `test_motor_integrado` pasó; cubre
registro, rechazo de identificadores/acciones, victoria, empate mediante una
clase sintética, clave duplicada, perfil distinto, combate incompleto y despacho
virtual de Leo1. `test_motor_diferencial` comparó 10.000 solicitudes de combate
con una referencia de listas y aritmética independiente, semilla 20261128;
205 terminaron y se registraron. Comprueba respuestas, estadísticas, ranking,
historial e invariantes, incluidos identificadores ausentes y claves repetidas.
La simulación diferencial usa personajes base sintéticos con los mismos atributos;
no es una referencia lenta completa de todas las operaciones del motor, ni cubre
todas las clases derivadas. No prueba entradas extremas arbitrarias, concurrencia,
excepciones de memoria ni los casos no incluidos en la simulación. El entorno
local no disponía de CMake; los resultados de CMake/CTest deben verificarse en CI.

CMake/CTest: `cmake -S tests/integracion -B build-integracion -DCMAKE_BUILD_TYPE=Debug`,
`cmake --build build-integracion --config Debug`,
`ctest --test-dir build-integracion -C Debug --output-on-failure`.
