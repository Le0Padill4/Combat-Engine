# Reglas del combate web y del motor C++ (etapa C2)

Desde C2 la web (`api/game.js`) no calcula daño, Ki ni ganador: cada turno lo
aplica el motor C++ (`Combate`/`aplicarTurno`) compilado a WebAssembly.

## Diferencias que existían y cómo se resolvieron

| Tema | Antes en la web | Motor C++ (entregado) | Ahora |
| --- | --- | --- | --- |
| Cargar KI | +25 Ki, consume turno; con Ki al máximo no consume turno | No existía | **Extensión del motor:** `AccionCombate::cargar_ki` (valor 10), `kCargaKi = 25`, quita la defensa del actor, consume turno; con Ki al máximo devuelve `EstadoTurno::ki_maximo` y no consume turno |
| Especial sin Ki | No consume turno | Consume turno (`especial_sin_ki`) | Regla C++: pierde el turno. La web ya deshabilita el botón cuando falta Ki |
| Impacto pendiente | El daño se aplicaba en `/combate/impacto` | — | Solo visual: la acción se aplica en el motor al elegirla; `/combate/accion` devuelve la vista previa al golpe y `/combate/impacto` la posterior |
| Defensa | Se borraba al pasar el turno | Se borra al inicio de la acción del actor | Mismo efecto en el daño; la vista muestra `defending` solo mientras protege del siguiente golpe |
| Vista previa de daño | Fórmula duplicada en JS | — | El motor juega la acción sobre una copia y devuelve el daño exacto |

La consola (`src/main.cpp`) no cambia: su menú no ofrece Cargar KI, pero usa
las mismas reglas para las demás acciones.

## Pruebas

- `tests/integracion/test_cargar_ki.cpp`: regla de carga, Ki máximo, turno y
  10 000 casos contra un oráculo; el motor integrado acepta la acción.
- Las pruebas originales (`tests/i2/test_turno_diferencial.cpp` usa el valor 3
  como acción inválida) siguen pasando sin cambios.
- `tests/web-motor-contrato.test.js`: `api/game.js` sin fórmulas; especial sin
  Ki consume turno; Ki máximo no consume; vista previa = golpe real; 40 partidas
  jugadas por la API terminan con los mismos HP y Ki que el binario nativo.
- `tests/vercel-api.test.js` (original) pasa sin cambios.
