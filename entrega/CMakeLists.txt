cmake_minimum_required(VERSION 3.16)
project(CombatEntrega LANGUAGES CXX)
enable_testing()

# Reuse each owner's targets; do not copy or replace their implementations.
get_filename_component(COMBAT_ROOT "${CMAKE_CURRENT_LIST_DIR}/.." ABSOLUTE)
foreach(suite i1 i1_catalogo i2 i3 integracion)
    add_subdirectory("${COMBAT_ROOT}/tests/${suite}" "${CMAKE_CURRENT_BINARY_DIR}/${suite}")
endforeach()

# Keep checks active in optimized configurations as well as Debug.
foreach(target i1_registro_tests catalogo_tests test_turno test_turno_diferencial
        test_combate test_derivados i3_tests test_motor_integrado
        test_motor_diferencial test_anulacion_posicion test_motor_mixto test_catalogo_motor)
    if(MSVC)
        target_compile_options(${target} PRIVATE /UNDEBUG)
    else()
        target_compile_options(${target} PRIVATE -UNDEBUG)
    endif()
endforeach()
