#include "motor_integrado.h"
#include <algorithm>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <random>
#include <sstream>
#include <string>
#include <vector>

using combat::integracion::EstadoCombate;
using combat::integracion::MotorIntegrado;

struct LuchadorLento {
    std::string id;
    std::uint64_t victorias = 0, derrotas = 0, empates = 0, turnos = 0;
};
struct EventoLento { std::string a, b, ganador; std::uint64_t clave; };
struct VivoLento { int hp = 12, ki = 0; bool defiende = false; };

int main() {
    std::ostringstream silencio;
    auto* anterior = std::cout.rdbuf(silencio.rdbuf());
    MotorIntegrado motor(64);
    std::vector<LuchadorLento> lento;
    std::vector<EventoLento> historial;
    std::vector<std::uint64_t> claves;
    for (int i = 0; i < 6; ++i) {
        const std::string id = "SYN-" + std::to_string(i);
        Personaje p(id, 12, 30, 8, 4);
        assert(motor.registrar(combat::i1::perfil_desde_personaje(id, p)) == combat::i1::ResultadoRegistro::registrado);
        lento.push_back({id});
    }
    std::mt19937 rng(20261128);
    std::uint64_t registrados = 0;
    for (int paso = 0; paso < 10000; ++paso) {
        const int a = static_cast<int>(rng() % 7), b = static_cast<int>(rng() % 7);
        const std::string ida = a < 6 ? lento[a].id : "SYN-ausente";
        const std::string idb = b < 6 ? lento[b].id : "SYN-ausente";
        Personaje pa(ida, 12, 30, 8, 4), pb(idb, 12, 30, 8, 4);
        const std::uint64_t clave = rng() % 700;
        std::vector<AccionCombate> acciones;
        for (unsigned j = 0, n = rng() % 10; j < n; ++j)
            acciones.push_back(static_cast<AccionCombate>(rng() % 4));
        EstadoCombate esperado;
        if (ida == idb) esperado = EstadoCombate::id_invalido;
        else if (a >= 6 || b >= 6) esperado = EstadoCombate::id_desconocido;
        else if (clave == 0) esperado = EstadoCombate::clave_invalida;
        else if (std::find(claves.begin(), claves.end(), clave) != claves.end()) esperado = EstadoCombate::clave_duplicada;
        else if (std::find(acciones.begin(), acciones.end(), static_cast<AccionCombate>(3)) != acciones.end()) esperado = EstadoCombate::accion_invalida;
        else {
            VivoLento vivos[2];
            std::uint64_t turnos = 0;
            for (auto accion : acciones) {
                auto& actor = vivos[turnos % 2];
                auto& objetivo = vivos[1 - turnos % 2];
                actor.defiende = false;
                if (accion == AccionCombate::normal) {
                    int dano = 6;
                    if (objetivo.defiende) dano /= 2;
                    objetivo.hp = std::max(0, objetivo.hp - dano);
                    actor.ki = std::min(30, actor.ki + 15);
                } else if (accion == AccionCombate::especial) {
                    if (actor.ki >= 20) {
                        actor.ki -= 20;
                        int dano = 12;
                        if (objetivo.defiende) dano /= 2;
                        objetivo.hp = std::max(0, objetivo.hp - dano);
                    }
                } else { actor.defiende = true; actor.ki = std::min(30, actor.ki + 10); }
                ++turnos;
                if (vivos[0].hp == 0 || vivos[1].hp == 0) break;
            }
            if (vivos[0].hp != 0 && vivos[1].hp != 0) esperado = EstadoCombate::incompleto;
            else {
                esperado = EstadoCombate::registrado;
                const int ganador = vivos[0].hp != 0 ? a : b;
                const int perdedor = ganador == a ? b : a;
                ++lento[ganador].victorias; ++lento[perdedor].derrotas;
                lento[a].turnos += turnos; lento[b].turnos += turnos;
                claves.push_back(clave); ++registrados;
                historial.push_back({ida, idb, lento[ganador].id, clave});
                if (historial.size() > 64) historial.erase(historial.begin());
            }
        }
        const auto real = motor.jugar(ida, idb, pa, pb, clave, acciones);
        assert(real.estado == esperado);
        if (esperado == EstadoCombate::registrado) {
            assert(real.id_combate == registrados);
            assert(motor.verificar_invariantes());
        }
        if (paso % 29 == 0 || paso == 9999) {
            assert(motor.verificar_invariantes());
            for (const auto& l : lento) {
                auto e = motor.estadisticas(l.id); assert(e);
                assert(e->victorias == l.victorias && e->derrotas == l.derrotas && e->empates == l.empates);
                assert(e->combates == l.victorias + l.derrotas && e->turnos_totales == l.turnos);
                assert(e->puntos == static_cast<std::int64_t>(l.victorias * 3));
            }
            auto orden = lento;
            std::sort(orden.begin(), orden.end(), [](const auto& x, const auto& y) {
                return x.victorias != y.victorias ? x.victorias > y.victorias : x.id < y.id;
            });
            const auto top = motor.top_k(6); assert(top.size() == orden.size());
            for (std::size_t i = 0; i < top.size(); ++i) assert(top[i].id == orden[i].id);
            const auto eventos = motor.ultimos(64); assert(eventos.size() == historial.size());
            for (std::size_t i = 0; i < eventos.size(); ++i) {
                const auto& x = eventos[i].resultado;
                const auto& y = historial[historial.size() - 1 - i];
                assert(x.id_a == y.a && x.id_b == y.b && x.id_ganador == y.ganador && x.id_externo == y.clave);
            }
        }
    }
    std::cout.rdbuf(anterior);
    std::cout << "10000 combates solicitados frente a referencia lenta; " << registrados << " resultados registrados\n";
}
