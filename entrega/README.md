# Combat-Engine: paquete académico de revisión

Motor C++17 de combate por turnos. Este paquete conserva el registro hash,
personajes reales, transición/secuencia, ranking AVL, estadísticas, historial,
referencias lentas y mediciones. Datos sintéticos. El informe conjunto es
`docs/informe_equipo_borrador.md`, con anexos I1 e I3 y límites explícitos.
La revisión colectiva y el nombre definitivo del ZIP siguen pendientes.
Los documentos individuales conservan instantáneas históricas; este README y
el anexo I1 de cierre distinguen ese historial del estado del paquete combinado.

## Pruebas desde una extracción limpia

Requiere CMake >=3.16, compilador C++17 y una herramienta de build compatible
(por ejemplo Ninja o Visual Studio). No se distribuyen ejecutables.

```sh
cmake -S entrega -B build/entrega -DCMAKE_BUILD_TYPE=Release
cmake --build build/entrega --config Release
ctest --test-dir build/entrega -C Release --output-on-failure
```

La configuración agrega las suites originales de I1, catálogo, I2, I3 e
integración; no replica el motor. Conserva las aserciones en los targets de
prueba incluso en Release, para combinar optimización con comprobaciones activas.
Las secuencias de registro, resultados y motor mezclado mantienen sus alcances
separados: sus conteos no se suman para inventar una corrida integrada.

## Repetir mediciones

Conservar los resultados anteriores antes de ejecutar comandos que los
reemplazan. Los README de cada experimento describen entorno, carga y límites.

```sh
node scripts/i1/verificar.js benchmark --cxx clang++ --repeticiones 5
python benchmarks/i3/ejecutar.py
python benchmarks/integracion/ejecutar.py
python benchmarks/integracion_historial/ejecutar.py --out benchmarks/integracion_historial/resultados_nueva_corrida
```

El experimento I1 usa Node y R base para generar gráficos; sus CSV también
pueden generarse sin R. Los experimentos Python de I3/integración indican sus
dependencias y argumentos en sus README. No ejecutar solo un smoke test y
presentar sus tiempos como una medición oficial. Los CSV conservados proceden
de máquinas distintas y no se suman entre sí.

## Contenido y límites

`entrega/manifest.txt` enumera las rutas seleccionadas para revisión. El ZIP
de revisión coloca este README en su raíz y conserva además su ruta original.
Se excluyen el historial Git, ejecutables, cachés y frontend/PAA innecesario.
Revisar manualmente el informe y los archivos antes de la entrega definitiva.

El historial acotado no acota la memoria de claves de idempotencia. El motor no
promete transacciones ante fallos de asignación ni concurrencia. La secuencia
mixta de 10.000 pasos cubre las operaciones con personajes base uniformes;
los cuatro tipos originales se prueban además mediante 12 combates dirigidos.
