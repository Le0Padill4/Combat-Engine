# Combat-Engine

Motor de combate por turnos en C++17. Cada combate registrado actualiza las estadísticas de los dos jugadores, la clasificación y un historial de capacidad limitada. El proyecto nació en la materia de Estructuras de Datos (CMP3002) de la USFQ.

[Motor integrado](src/integracion/motor_integrado.h) · [Prueba diferencial](tests/integracion/test_motor_diferencial.cpp) · [Integración continua](.github/workflows/i2-integracion.yml)

## Qué ocurre al repetir un combate

En la [prueba de integración](tests/integracion/test_motor_integrado.cpp), el jugador `001` vence a `002` con la clave de evento `1`. El motor registra la victoria y coloca a `001` en primer lugar. Si se reinician los personajes y se vuelve a enviar la misma clave, el motor responde `clave_duplicada` antes de modificar la vida de los jugadores. La victoria se cuenta una sola vez.

| Componente | Responsabilidad |
| --- | --- |
| [Registro de personajes](src/headers/i1/registro_personajes.h) | Indexa los perfiles por identificador mediante una tabla hash. |
| [Combate](src/combat/combate.cpp) | Procesa las acciones de cada turno y determina el resultado. |
| [Clasificación](src/headers/i3/ranking.h) | Mantiene la posición de los jugadores en un árbol AVL y permite consultar los primeros puestos. |
| [Historial](src/headers/i3/historial.h) | Conserva los últimos eventos en un búfer circular. Las pruebas también comparan una lista doblemente enlazada. |

## Probar el motor integrado

Desde la raíz del repositorio, con un compilador C++17 y CMake 3.16 o posterior, compila en modo `Debug` para mantener activas las comprobaciones con `assert`.

```sh
cmake -S tests/integracion -B build-integracion -DCMAKE_BUILD_TYPE=Debug
cmake --build build-integracion --config Debug
cd build-integracion
ctest -C Debug --output-on-failure
cd ..
```

[CTest](tests/integracion/CMakeLists.txt) reúne cinco pruebas. [GitHub Actions](.github/workflows/i2-integracion.yml) ejecuta el conjunto en Linux, macOS y Windows para las solicitudes de cambio.

- [Registro y resultados](tests/integracion/test_motor_integrado.cpp) comprueba victorias, empates y entradas inválidas.
- [Comparación diferencial](tests/integracion/test_motor_diferencial.cpp) contrasta 10.000 solicitudes de combate con una implementación de referencia. Algunas solicitudes se rechazan por diseño.
- [Anulación y posición](tests/integracion/test_anulacion_posicion.cpp) comprueba el efecto de anular resultados y el límite del historial.
- [Operaciones mixtas](tests/integracion/test_motor_mixto.cpp) compara las dos implementaciones del historial con una referencia durante 10.000 operaciones.
- [Catálogo de personajes](tests/i1_catalogo/integracion_derivados.cpp) ejercita los enfrentamientos entre las cuatro clases derivadas.

## Ejecutar el juego original

El [proyecto de la raíz](CMakeLists.txt) compila el ejecutable interactivo `juego`. Para evaluar las estructuras de datos de `MotorIntegrado`, utiliza las pruebas de la sección anterior.

```sh
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build --config Release
```

Con Make o Ninja en Linux y macOS, ejecuta `./build/juego`. Con el generador de Visual Studio en Windows, ejecuta `.\build\Release\juego.exe`.

Si el navegador no se abre, visita la dirección local que aparece en la terminal. Si la interfaz visual o el servidor local no están disponibles, el juego ofrece la consola. La [API web en JavaScript](api/game.js) implementa sus propias reglas de combate.

## Mediciones de rendimiento

Los experimentos miden lotes completos de operaciones con datos sintéticos. Consulta el método, los tamaños de entrada y las instrucciones para reproducir cada comparación.

- [Registro por hash y clasificación AVL frente a arreglos ordenados](benchmarks/integracion/README.md)
- [Búfer circular frente a lista doblemente enlazada](benchmarks/integracion_historial/README.md)
