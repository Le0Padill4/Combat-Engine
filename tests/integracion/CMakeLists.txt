cmake_minimum_required(VERSION 3.16)
project(CombatIntegracion LANGUAGES CXX)
enable_testing()
foreach(test_name test_motor_integrado test_motor_diferencial test_anulacion_posicion test_motor_mixto test_ranking_jugadores test_cargar_ki)
    add_executable(${test_name} ${test_name}.cpp ../../src/personajes/personaje.cpp
        ../../src/personajes/leo1.cpp ../../src/combat/turno.cpp ../../src/combat/combate.cpp)
    target_compile_features(${test_name} PRIVATE cxx_std_17)
    target_include_directories(${test_name} PRIVATE ../../src/headers ../../src/combat ../../src/integracion)
    if(MSVC)
        target_compile_options(${test_name} PRIVATE /utf-8 /W4)
    else()
        target_compile_options(${test_name} PRIVATE -Wall -Wextra -Wpedantic)
    endif()
    add_test(NAME ${test_name} COMMAND ${test_name})
endforeach()

add_executable(test_catalogo_motor ../i1_catalogo/integracion_derivados.cpp
    ../../src/personajes/personaje.cpp ../../src/personajes/Sexitar.cpp
    ../../src/personajes/Francois.cpp ../../src/personajes/leo1.cpp
    ../../src/personajes/leo2.cpp ../../src/combat/turno.cpp ../../src/combat/combate.cpp)
target_compile_features(test_catalogo_motor PRIVATE cxx_std_17)
target_include_directories(test_catalogo_motor PRIVATE ../../src/headers ../../src/combat ../../src/integracion)
if(MSVC)
    target_compile_options(test_catalogo_motor PRIVATE /utf-8 /W4)
else()
    target_compile_options(test_catalogo_motor PRIVATE -Wall -Wextra -Wpedantic)
endif()
add_test(NAME test_catalogo_motor COMMAND test_catalogo_motor)

# Compile the benchmark in CI; published timings are produced separately.
add_executable(bench_integrado ../../benchmarks/integracion/bench_motor.cpp
    ../../src/personajes/personaje.cpp ../../src/combat/turno.cpp ../../src/combat/combate.cpp)
target_compile_features(bench_integrado PRIVATE cxx_std_17)
target_include_directories(bench_integrado PRIVATE ../../src/headers ../../src/combat ../../src/integracion)
if(MSVC)
    target_compile_options(bench_integrado PRIVATE /utf-8 /W4)
else()
    target_compile_options(bench_integrado PRIVATE -Wall -Wextra -Wpedantic)
endif()

add_executable(bench_historial ../../benchmarks/integracion_historial/bench_historial.cpp
    ../../src/personajes/personaje.cpp ../../src/combat/turno.cpp ../../src/combat/combate.cpp)
target_compile_features(bench_historial PRIVATE cxx_std_17)
target_include_directories(bench_historial PRIVATE ../../src/headers ../../src/combat ../../src/integracion)
if(MSVC)
    target_compile_options(bench_historial PRIVATE /utf-8 /W4)
else()
    target_compile_options(bench_historial PRIVATE -Wall -Wextra -Wpedantic)
endif()
