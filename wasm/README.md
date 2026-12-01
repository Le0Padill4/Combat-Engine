# Motor C++ en WebAssembly

`api/_motor/motor.wasm` es el motor académico de `src/` compilado con
wasi-sdk 27 (`wasm/build.sh`). Las funciones Node de Vercel lo cargan con
`api/_motor/motor.js`. No hay reglas de combate ni de ranking reescritas en
JavaScript.

| Pieza | Origen |
| --- | --- |
| Turnos y daño | `Combate`/`aplicarTurno` (I2) |
| Catálogo y perfiles | `CatalogoJuego` y `HashTable` (I1) |
| Ranking de personajes, Top-K, historial, idempotencia | `MotorIntegrado` + `MotorResultados` + `RankingAVL` (I3) |
| Ranking de jugadores | `src/integracion/ranking_jugadores.h`: `IndiceHashI1` + `RankingAVL`, una participación por (partida, jugador) |

## Protocolo

Ver el encabezado de `wasm/motor_api.cpp`: una petición por línea con campos
separados por TAB; la respuesta empieza con `ok` o `error\t<motivo>`.

## Excepciones

wasi-sdk 27 no incluye el runtime de excepciones de C++. `wasm/cxa_stubs.cpp`
convierte un `throw` en una detención de la instancia. El motor solo lanza ante
precondiciones violadas (no tiene `try/catch`), y `motor_api.cpp` las valida
antes. Si la instancia se detiene, `motor.js` la descarta y el llamador
reconstruye el estado desde la base de datos.

## Compilar y probar

```bash
WASI_SDK_PATH=/ruta/wasi-sdk-27.0-x86_64-linux wasm/build.sh
g++ -std=c++17 -O2 -DMOTOR_CLI -Isrc/headers -Isrc/combat -Isrc/integracion \
  wasm/motor_api.cpp src/personajes/*.cpp src/combat/turno.cpp src/combat/combate.cpp -o motor_cli
MOTOR_CLI=./motor_cli node --test tests/wasm/*.test.js
```

`tests/wasm/motor-diferencial.test.js` compara Wasm y nativo en 400 combates
sintéticos (simulación, registro, claves repetidas, Top-K, historial) y prueba:
victoria = 3 una sola vez, partida incompleta = 0, y reconstrucción del ranking
tras reiniciar. CI (`motor-wasm.yml`) recompila y exige el mismo `.wasm`
(sha256 fde90c43…).
