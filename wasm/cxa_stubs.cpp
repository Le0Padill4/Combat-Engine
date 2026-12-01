// Solo para la compilación WebAssembly (wasi-sdk 27 no trae el runtime de
// excepciones de C++). El motor solo lanza excepciones ante precondiciones
// violadas, que motor_api.cpp valida antes de llamar. Si aun así ocurriera, la
// instancia Wasm se detiene (trap) y la API la vuelve a crear y reconstruye el
// estado desde la base de datos. No hay bloques try/catch en el motor.

#include <cstddef>
#include <cstdlib>

extern "C" void* __cxa_allocate_exception(std::size_t tamano) noexcept { return std::malloc(tamano); }

extern "C" [[noreturn]] void __cxa_throw(void*, void*, void (*)(void*)) { __builtin_trap(); }
