# Mediciones de lotes en el motor integrado

`python3 benchmarks/integracion/ejecutar.py` compila con `CXX` (por defecto
`clang++`) y C++17 `-O2`, ejecuta los lotes, valida checksums entre candidatos y
genera CSV y SVG en `resultados/`. Requiere Python 3 y compilador C++17; no
requiere bibliotecas Python externas. Repetirlo reemplaza esos resultados por
una nueva medición de la máquina utilizada.

Se miden dos operaciones del `MotorIntegrado`, comparando candidatos con el
mismo contrato y datos sintéticos:

1. `buscar`: registro de I1 basado en hash o arreglo ordenado. Se mide el lote
   completo de registrar `n` perfiles en el motor y consultar `q` identificadores.
   Ambas variantes actualizan también los índices y el ranking compartidos.
2. `ranking`: ranking AVL o arreglo ordenado de I3, conservando la misma hash
   de registro. Se mide el lote completo de registrar `n` perfiles, ejecutar `n`
   combates de un turno que actualizan estadísticas, historial y ranking, y
   consultar `q` veces el top 10. Ambos candidatos reciben exactamente las mismas
   acciones y mantienen las mismas estructuras restantes.

Hay dos cargas: `pocas_consultas`, con `q=n/8`, y `muchas_consultas`, con
`q=4n`. Tamaños 32, 128, 512 y 2048; tres repeticiones para cada candidato y
carga. El tiempo es el del lote completo, no la latencia aislada de consulta.
La comprobación final de invariantes se ejecuta después del tiempo medido.
Las 96 filas crudas y 32 medianas se acompañan de un gráfico SVG por operación;
los checksums de cada par coinciden. Las pruebas dirigidas contrastan también
perfiles, resultados, ranking e historial entre candidatos para diez perfiles.

## Lectura de esta corrida

En el entorno registrado, para `n=2048` y muchas consultas, las medianas de
búsqueda fueron aproximadamente 0,991 ms para hash y 4,402 ms para arreglo
ordenado. Para ranking en el mismo tamaño fueron 2,555 ms con AVL y 2,526 ms
con arreglo; la diferencia es pequeña y esta medición no permite afirmar un
vencedor estable. En tamaños pequeños, las constantes de construcción y combate
pueden dominar el crecimiento asintótico. La construcción ordenada del arreglo
puede desplazar elementos, mientras que el costo de mantener el AVL y los índices
compartidos también figura en el tiempo total.

No se midieron memoria ni distribuciones distintas de este orden determinista;
el orden de candidatos es fijo, la narración de combate se descarta y las tres
repeticiones son insuficientes para una inferencia robusta. Hash ganó en tiempo
en todos los puntos de búsqueda de esta corrida, por lo que no se demuestra
con ella un escenario medido favorable al arreglo para esa operación. Hay que
analizar si el candidato alternativo gana razonablemente en espacio o sustituir
la comparación para satisfacer la rúbrica. Los tiempos son de una sola máquina,
no demuestran rendimiento de la aplicación completa ni reemplazan experimentos
y revisión del equipo para los contratos definitivos.
