#include "motor_integrado.h"
#include <cassert>
#include <iostream>
#include <sstream>
#include <vector>

using namespace combat;

int main() {
    std::ostringstream sink;
    auto* previous = std::cout.rdbuf(sink.rdbuf());
    integracion::MotorIntegrado motor(2);
    Personaje a("A", 10, 20, 15, 0), b("B", 10, 20, 2, 0);
    assert(motor.registrar(i1::perfil_desde_personaje("A", a)) == i1::ResultadoRegistro::registrado);
    assert(motor.registrar(i1::perfil_desde_personaje("B", b)) == i1::ResultadoRegistro::registrado);
    assert(motor.posicion("A") == 1 && motor.posicion("B") == 2);
    assert(!motor.posicion("ausente"));
    for (std::uint64_t key = 1; key <= 3; ++key) {
        a.reiniciarCombate(); b.reiniciarCombate();
        auto result = motor.jugar("A", "B", a, b, key, {AccionCombate::normal});
        assert(result.estado == integracion::EstadoCombate::registrado);
        assert(result.id_combate == key);
    }
    assert(motor.estadisticas("A")->victorias == 3);
    assert(!motor.anular_resultado(1));  // evicted; key remains reserved
    assert(!motor.anular_resultado(99));
    a.reiniciarCombate(); b.reiniciarCombate();
    assert(motor.jugar("A", "B", a, b, 1, {AccionCombate::normal}).estado ==
           integracion::EstadoCombate::clave_duplicada);
    assert(motor.anular_resultado(2));
    assert(!motor.anular_resultado(2));
    assert(motor.estadisticas("A")->victorias == 2);
    assert(motor.estadisticas("B")->derrotas == 2);
    assert(motor.ultimos(3).size() == 1);
    assert(motor.posicion("A") == 1 && motor.posicion("B") == 2);
    a.reiniciarCombate(); b.reiniciarCombate();
    auto replay = motor.jugar("A", "B", a, b, 2, {AccionCombate::normal});
    assert(replay.estado == integracion::EstadoCombate::registrado && replay.id_combate == 4);
    assert(motor.estadisticas("A")->victorias == 3 && motor.verificar_invariantes());
    std::cout.rdbuf(previous);
    std::cout << "PASS posicion, anulacion, expulsion e idempotencia integrada\n";
}
