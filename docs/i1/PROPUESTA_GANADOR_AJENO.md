# Correccion propuesta para el adaptador I3 (#10)

Se coordina mediante un PR separado contra la rama de I3, sin reescribir AVL,
ranking ni combate. El caso fue comunicado por I2 y reproducido por I1: un tercer
objeto como ganador se codificaba como `0x01 + <desconocido>`, un ID permitido.
Si ese era el ID del primer luchador, el motor registraba una victoria falsa.

El adaptador ahora lanza `std::invalid_argument` antes de producir un evento si
el ganador es ajeno. No cambia las respuestas de combate activo (nullopt),
ganador propio ni empate. La nueva excepcion forma parte del contrato propuesto
para que I3/I2 lo revisen; los llamadores deben manejar una inconsistencia de
adaptacion, no traducirla a un empate o ID.

Primero se agregaron tres regresiones: ganador ajeno con IDs ordinarios, antiguo
centinela en el primer ID y en el segundo. Fallaron las tres antes de la correccion.
Se conserva el flujo de idempotencia existente. La suite I3 completa se ejecuta
como validacion; sus operaciones son del subsistema de resultados, no todo el juego.
