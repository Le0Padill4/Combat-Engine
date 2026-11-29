# Historial dentro del motor integrado

Desde la raíz, con Python 3 y compilador C++17:

```sh
python3 benchmarks/integracion_historial/ejecutar.py --out /ruta/nueva/resultado
```

La salida debe ser un directorio nuevo: el script no reemplaza corridas previas.
Compila con `-O2 -DNDEBUG`, ejecuta ambas variantes, valida 24 pares de
checksums y conserva 48 mediciones, medianas, entorno y gráfico SVG.

## Método

Los candidatos son el buffer circular y la lista doble con índice de I3,
utilizados por `MotorIntegrado` con la misma hash y AVL. En cada lote se
construye el motor, se registran dos perfiles, se ejecutan N combates y luego N
operaciones de historial. En `solo_lecturas` todas consultan el último evento;
en `mitad_anulaciones` se alternan consultas y anulaciones de IDs pares.
Los combates, construcción, estadísticas y mantenimiento de ranking están
dentro del tiempo. La verificación de invariantes y checksum final están fuera.
Se usan datos sintéticos, N = 32, 128, 512 y 2048, tres repeticiones y se
alterna el orden de los candidatos.

La anulación integrada actual primero copia y busca los eventos visibles,
O(H) en tiempo y espacio temporal, y luego delega a I3. Este costo compartido
no permite atribuir la diferencia completa a la estructura aislada. El
checksum verifica igualdad de resultados resumidos; las pruebas de integración
comparan además las respuestas completas de ambos candidatos.

## Corrida conservada

`resultados_20261129/` contiene una corrida local en macOS ARM con Apple
clang 21. A N=2048, la mediana del lote de lecturas fue 1,265 ms con el buffer
frente a 1,570 ms con la lista. Con mitad de anulaciones fue 11,699 ms con el
buffer frente a 9,363 ms con la lista. En la segunda carga la lista tuvo menor
mediana en N=128, 512 y 2048; en N=32 el buffer fue ligeramente más rápido.
Son cargas diseñadas, no telemetría de usuarios; solo hay tres repeticiones en
una máquina y no se midió memoria. No se presenta una diferencia pequeña como
garantía general ni como medición de toda la aplicación.
