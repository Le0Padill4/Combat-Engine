cmake_minimum_required(VERSION 3.16)
project(CombatI2Tests LANGUAGES CXX)

enable_testing()
add_executable(test_turno
    test_turno.cpp
    ../../src/combat/turno.cpp
    ../../src/personajes/personaje.cpp
    ../../src/personajes/leo1.cpp
)
target_compile_features(test_turno PRIVATE cxx_std_17)
target_include_directories(test_turno PRIVATE ../../src/headers ../../src/combat)
add_test(NAME turno COMMAND test_turno)

add_executable(test_combate test_combate.cpp ../../src/combat/combate.cpp
    ../../src/combat/turno.cpp ../../src/personajes/personaje.cpp)
add_executable(test_turno_diferencial test_turno_diferencial.cpp
    ../../src/combat/turno.cpp ../../src/personajes/personaje.cpp)
add_executable(test_derivados test_derivados.cpp ../../src/combat/turno.cpp
    ../../src/personajes/personaje.cpp ../../src/personajes/leo1.cpp
    ../../src/personajes/leo2.cpp ../../src/personajes/Sexitar.cpp
    ../../src/personajes/Francois.cpp)
foreach(target test_turno test_combate test_turno_diferencial test_derivados)
    target_compile_features(${target} PRIVATE cxx_std_17)
    target_include_directories(${target} PRIVATE ../../src/headers ../../src/combat)
    if(MSVC)
        target_compile_options(${target} PRIVATE /utf-8)
    endif()
endforeach()
add_test(NAME combate COMMAND test_combate)
add_test(NAME turno_diferencial COMMAND test_turno_diferencial)
add_test(NAME derivados COMMAND test_derivados)
