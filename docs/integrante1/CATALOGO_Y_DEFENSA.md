# Catalogo real de personajes: aporte y defensa I1

`CatalogoJuego` conserva el mapeo existente en main/seleccion/public: personaje-1
Sexitar, personaje-2 François, personaje-3 Leo2, personaje-4 Leo1. Registra sus
definiciones mediante la hash propia y construye cada tipo concreto con su
constructor existente. Cada llamada devuelve un unique_ptr independiente; nunca
fabrica un Personaje base como sustituto de un ID desconocido. Las habilidades
se ejecutan por despacho virtual y no se reescriben sus reglas.

Los perfiles son copias de definiciones; HP/KI/defensa vivos pertenecen a cada
instancia. El catalogo expone el registro solo en const. I2 recibe objetos por
referencia y el llamador conserva su propiedad; I3 recibe los mismos IDs exactos.
Esto permite coordinar la creacion sin cambiar la propiedad definida por I2.
No se modifica todavia main.cpp ni la web: el ensamblaje del flujo principal
se revisa con I2 antes de incorporarlo.

La prueba del catalogo paso cuatro comprobaciones de tipo dinamico, 12 pares
ordenados comparados con las clases originales, snapshots y aislamiento de estado.
`python scripts/i1/verificar_catalogo_integrado.py --cxx <compilador>` arma una
copia exacta de I2 #11 (`9ea9a7f6`) y prueba 12 combates entre los personajes
reales: coinciden IDs, perfiles, ganador, ranking e historial; una clave repetida
se rechaza antes de cambiar los combatientes. Cada personaje acumula seis
combates. La prueba no es una referencia aritmetica independiente de las cuatro
clases; verifica su conservacion y la coherencia entre modulos.

El catalogo de juego tiene cuatro entradas. El registro generico de I1 admite
perfiles adicionales y mantiene sus candidatos hash/vector y referencia lenta.
No se duplican implementaciones de estructuras. Al copiar estas cuatro
definiciones al registro del controlador de I2 se cuenta tambien ese espacio y
su indice de IDs; no se promete una transaccion de asignacion entre modulos.

## Contribucion academica

Responsabilidad I1: registro/busqueda de perfiles, hash propia, invariantes,
candidato ordenado, referencia lineal y benchmark de busqueda por ID. La hash
tiene costo esperado O(L+P) y peor O(nL+P); el vector O(L log n+P) en consulta,
con costo de desplazamientos al insertar. L es longitud del ID y P copia del
perfil. Se incluyen construccion, memoria y mantenimiento al comparar escenarios.

Las mediciones existentes de I1 usan dos escenarios, cuatro tamanos y cinco
repeticiones. La hash fue mas rapida en las consultas medidas; el vector uso
aproximadamente 34% menos espacio estructural estimado. Ese espacio excluye
buffers de strings y asignador: no es RSS. Un catalogo de consulta prioriza
latencia; uno limitado por memoria puede elegir vector. La construccion ordenada
medida no demuestra altas aleatorias ni superioridad universal.

La suite propia comparo 36.000 operaciones del registro. El arnes de la sesion
anterior comparo otras 36.000 del recorrido con Personaje base, y ahora se
verificaron las clases reales por separado. Las 400.000/460.000 operaciones de
I3 corresponden al subsistema de resultados, no sustituyen esas integraciones.
El equipo debe cerrar las 6–8 operaciones contables; no contar alternar dos
actores como una operacion con dos candidatos razonables si uno nunca gana.

La entrega oficial se toma como 30 nov 2026, 23:59, con cierre interno el 29,
segun la instruccion actual del usuario. Informe y ZIP colectivos siguen en
coordinacion; esta contribucion no se presenta como entrega completa.

## Preguntas de defensa

- ¿Que mantiene la hash? Unicidad, bucket correcto, tamaño, carga y rehash.
  Explicar esperado/amortizado/peor caso y por que colisiones siguen siendo posibles.
- ¿Como evitas perder habilidades derivadas? La fabrica selecciona la clase,
  se verifica con dynamic_cast y se compara su comportamiento con construccion directa.
- ¿Por que copiar un perfil? Evita referencias invalidadas por rehash y separa
  definicion del estado vivo. Explicar el costo de copiar strings.
- ¿Que hace I2? Valida acciones, alterna turnos ejecutados, satura KI y conserva
  virtualidad; un especial sin KI consume turno segun las reglas existentes.
- ¿Que hace I3? AVL aumentado con orden por puntos y desempate por ID, historial
  acotado y estadisticas. Explicar top-K, posicion y actualizacion de ambos participantes.
- ¿Que significa idempotencia? Misma clave/contenido no cuenta dos veces;
  conflicto de clave se rechaza. Una clave puede sobrevivir a la ventana del historial.
- ¿Por que no existe un ID centinela imposible? El dominio acepta strings
  arbitrarios no vacios. Un ganador ajeno debe generar un error explicito (#10).
- ¿Que no prueban los tests? Concurrencia, excepciones de memoria globales,
  toda entrada numerica extrema ni el flujo web/CLI completo. Mostrar evidencia real.
