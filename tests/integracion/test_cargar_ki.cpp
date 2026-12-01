// Extensión post-entrega: AccionCombate::cargar_ki (acción "Cargar KI" de la web).
// Comprueba la regla contra un oráculo y que no cambia las otras acciones.
#include "combate.h"
#include "motor_integrado.h"
#include <algorithm>
#include <cassert>
#include <iostream>
#include <random>
#include <sstream>

int main() {
    std::ostringstream silencio;
    auto* anterior = std::cout.rdbuf(silencio.rdbuf());

    // Carga normal: +25, consume turno, quita la defensa del actor.
    Personaje a("A", 50, 60, 10, 0), b("B", 50, 60, 10, 0);
    a.setKi(10); a.setdefiende(true);
    auto r = aplicarTurno(a, b, AccionCombate::cargar_ki);
    assert(r.estado == EstadoTurno::ejecutado && a.getKi() == 35 && !a.getDefiende());
    assert(r.ki_actor_antes == 10 && r.ki_actor_despues == 35 && b.getHp() == 50);
    // Se recorta al máximo.
    a.setKi(50);
    r = aplicarTurno(a, b, AccionCombate::cargar_ki);
    assert(r.estado == EstadoTurno::ejecutado && a.getKi() == 60);
    // Con el Ki al máximo no hace nada y no consume turno.
    a.setdefiende(true);
    r = aplicarTurno(a, b, AccionCombate::cargar_ki);
    assert(r.estado == EstadoTurno::ki_maximo && a.getKi() == 60 && a.getDefiende());
    Combate combate(a, b);
    assert(&combate.actorActual() == &a);
    assert(combate.actuar(AccionCombate::cargar_ki).estado == EstadoTurno::ki_maximo);
    assert(&combate.actorActual() == &a && combate.turnosEjecutados() == 0);
    a.setKi(0);
    assert(combate.actuar(AccionCombate::cargar_ki).estado == EstadoTurno::ejecutado);
    assert(&combate.actorActual() == &b && combate.turnosEjecutados() == 1);

    // Oráculo aleatorio con las cuatro acciones.
    std::mt19937 rng(20261201);
    for (int i = 0; i < 10000; ++i) {
        const int kiMax = 20 + static_cast<int>(rng() % 100), ki = static_cast<int>(rng() % (kiMax + 1));
        const int hpA = static_cast<int>(rng() % 40), hpB = static_cast<int>(rng() % 40);
        Personaje x("x", 40, kiMax, 1 + static_cast<int>(rng() % 20), 0), y("y", 40, 30, 1, static_cast<int>(rng() % 20));
        x.setHp(hpA); x.setKi(ki); x.setdefiende(rng() % 2); y.setHp(hpB);
        const bool defensaPrevia = x.getDefiende();
        const auto res = aplicarTurno(x, y, AccionCombate::cargar_ki);
        if (hpA == 0 || hpB == 0) assert(res.estado == EstadoTurno::combate_terminado && x.getKi() == ki);
        else if (ki == kiMax) assert(res.estado == EstadoTurno::ki_maximo && x.getKi() == ki && x.getDefiende() == defensaPrevia);
        else assert(res.estado == EstadoTurno::ejecutado && x.getKi() == std::min(kiMax, ki + kCargaKi) && !x.getDefiende());
        assert(y.getHp() == hpB && x.getHp() == hpA);
    }

    // El motor integrado acepta la acción y registra el combate completo.
    combat::integracion::MotorIntegrado motor(5);
    Personaje p("P", 10, 50, 15, 0), q("Q", 10, 50, 2, 0);
    assert(motor.registrar(combat::i1::perfil_desde_personaje("p", p)) == combat::i1::ResultadoRegistro::registrado);
    assert(motor.registrar(combat::i1::perfil_desde_personaje("q", q)) == combat::i1::ResultadoRegistro::registrado);
    const auto pelea = motor.jugar("p", "q", p, q, 1, {AccionCombate::cargar_ki, AccionCombate::normal, AccionCombate::normal});
    assert(pelea.estado == combat::integracion::EstadoCombate::registrado);
    assert(motor.estadisticas("p")->victorias == 1 && motor.ultimos(1).front().resultado.turnos == 3);

    std::cout.rdbuf(anterior);
    std::cout << "test_cargar_ki OK\n";
    return 0;
}
