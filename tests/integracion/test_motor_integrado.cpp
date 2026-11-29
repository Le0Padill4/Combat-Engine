#include "motor_integrado.h"
#include "leo1.h"
#include <cassert>
#include <climits>
#include <iostream>
#include <sstream>
#include <vector>

using namespace combat;
using integracion::EstadoCombate;
using i1::ResultadoRegistro;

class Empate : public Personaje {
public:
    Empate() : Personaje("empate", 10, 20, 2, 0) {}
    void atacarNormal(Personaje& otro) override { setHp(0); otro.setHp(0); }
};

int main() {
    std::ostringstream silencio;
    auto* anterior = std::cout.rdbuf(silencio.rdbuf());
    integracion::MotorIntegrado motor(5);
    Personaje a("A", 10, 20, 15, 0), b("B", 10, 20, 2, 0);
    const auto pa = i1::perfil_desde_personaje("001", a);
    const auto pb = i1::perfil_desde_personaje("002", b);
    assert(motor.registrar(pa) == ResultadoRegistro::registrado);
    assert(motor.registrar(pb) == ResultadoRegistro::registrado);
    assert(motor.registrar(pa) == ResultadoRegistro::id_duplicado);
    assert(motor.buscar("001") == pa && !motor.buscar("ausente"));
    assert(motor.jugar("001", "001", a, b, 1, {}).estado == EstadoCombate::id_invalido);
    assert(motor.jugar("001", "ausente", a, b, 1, {}).estado == EstadoCombate::id_desconocido);
    assert(motor.jugar("001", "002", a, b, 0, {}).estado == EstadoCombate::clave_invalida);
    assert(motor.jugar("001", "002", a, b, 1, {static_cast<AccionCombate>(99)}).estado == EstadoCombate::accion_invalida);
    assert(a.getHp() == 10 && b.getHp() == 10 && motor.ultimos(10).empty());
    assert(motor.jugar("001", "002", a, b, 1, {AccionCombate::defender}).estado == EstadoCombate::incompleto);
    assert(motor.ultimos(10).empty());
    a.reiniciarCombate(); b.reiniciarCombate();
    auto pelea = motor.jugar("001", "002", a, b, 1, {AccionCombate::normal});
    assert(pelea.estado == EstadoCombate::registrado && pelea.id_combate == 1);
    assert(motor.estadisticas("001")->victorias == 1 && motor.estadisticas("002")->derrotas == 1);
    assert(motor.top_k(1)[0].id == "001" && motor.ultimos(2).size() == 1);
    a.reiniciarCombate(); b.reiniciarCombate();
    assert(motor.jugar("001", "002", a, b, 1, {AccionCombate::normal}).estado == EstadoCombate::clave_duplicada);
    assert(a.getHp() == 10 && b.getHp() == 10);
    b.setataque(3);
    assert(motor.jugar("001", "002", a, b, 2, {}).estado == EstadoCombate::perfil_distinto);
    b.setataque(2);
    b.setHp(0);
    assert(motor.jugar("001", "002", a, b, 2, {}).estado == EstadoCombate::combatiente_invalido);
    Empate e; Personaje f("F", 10, 20, 2, 0);
    assert(motor.registrar(i1::perfil_desde_personaje("003", e)) == ResultadoRegistro::registrado);
    assert(motor.registrar(i1::perfil_desde_personaje("004", f)) == ResultadoRegistro::registrado);
    assert(motor.jugar("003", "004", e, f, 3, {AccionCombate::normal}).estado == EstadoCombate::registrado);
    assert(motor.estadisticas("003")->empates == 1 && motor.estadisticas("004")->empates == 1);
    assert(motor.ultimos(2).front().resultado.id_ganador.empty());
    Leo1 leo("Leo sintetico"); Personaje objetivo("Objetivo", 20, 30, 2, 0);
    leo.setKi(25);
    assert(motor.registrar(i1::perfil_desde_personaje("005", leo)) == ResultadoRegistro::registrado);
    assert(motor.registrar(i1::perfil_desde_personaje("006", objetivo)) == ResultadoRegistro::registrado);
    assert(motor.jugar("005", "006", leo, objetivo, 4, {AccionCombate::especial}).estado == EstadoCombate::registrado);
    assert(leo.getKi() == 0 && objetivo.getHp() == 0);
    assert(silencio.str().find("se mueve a toda velocidad") != std::string::npos);
    Personaje extremo("extremo", 10, 30, INT_MAX, 0), otra("otra", 10, 30, 2, 0);
    assert(motor.registrar(i1::perfil_desde_personaje("007", extremo)) == ResultadoRegistro::registrado);
    assert(motor.registrar(i1::perfil_desde_personaje("008", otra)) == ResultadoRegistro::registrado);
    assert(motor.jugar("007", "008", extremo, otra, 5, {AccionCombate::especial}).estado == EstadoCombate::atributos_fuera_de_rango);
    assert(extremo.getHp() == 10 && otra.getHp() == 10);
    assert(motor.verificar_invariantes());
    // Los candidatos del benchmark operan con el mismo contrato completo.
    integracion::MotorIntegrado<i1::RegistroPersonajesHash, i3::RankingAVL> hash_avl(20);
    integracion::MotorIntegrado<i1::RegistroPersonajesOrdenado, i3::RankingArreglo> array(20);
    for (int i = 0; i < 10; ++i) {
        const auto id = std::to_string(i);
        Personaje p(id, 10, 30, 15, 0);
        const auto perfil = i1::perfil_desde_personaje(id, p);
        assert(hash_avl.registrar(perfil) == array.registrar(perfil));
        assert(hash_avl.buscar(id) == array.buscar(id));
    }
    for (int i = 0; i < 9; ++i) {
        const auto x = std::to_string(i), y = std::to_string(i + 1);
        Personaje a1(x, 10, 30, 15, 0), b1(y, 10, 30, 15, 0);
        Personaje a2(x, 10, 30, 15, 0), b2(y, 10, 30, 15, 0);
        const auto r1 = hash_avl.jugar(x, y, a1, b1, i + 10, {AccionCombate::normal});
        const auto r2 = array.jugar(x, y, a2, b2, i + 10, {AccionCombate::normal});
        assert(r1.estado == r2.estado && r1.id_combate == r2.id_combate);
        assert(hash_avl.top_k(10) == array.top_k(10));
        assert(hash_avl.ultimos(20) == array.ultimos(20));
        assert(hash_avl.verificar_invariantes() && array.verificar_invariantes());
    }
    std::cout.rdbuf(anterior);
    std::cout << "Integracion registro, combate, ranking, historial y estadisticas: OK\n";
}
