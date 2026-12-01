// RankingJugadores (adaptador de identidad sobre HashTable I1 + RankingAVL I3)
// contra una referencia lenta: mapa de estadísticas + ordenamiento completo.
#include "ranking_jugadores.h"
#include <algorithm>
#include <cassert>
#include <iostream>
#include <map>
#include <random>
#include <set>
#include <string>
#include <vector>

using namespace combat;
using integracion::EstadoParticipacion;
using integracion::Papel;

int main() {
    integracion::RankingJugadores r;
    assert(r.top_k(5).empty() && !r.posicion("nadie") && !r.estadisticas("nadie"));
    assert(r.registrar("", Papel::victoria, 3, 1) == EstadoParticipacion::id_invalido);
    assert(r.registrar("u", Papel::victoria, 3, 0) == EstadoParticipacion::clave_invalida);
    assert(r.registrar("u", Papel::victoria, 0, 1) == EstadoParticipacion::turnos_invalidos);

    std::mt19937 rng(20261201);
    std::map<std::string, i3::Estadisticas> ref;
    std::set<std::pair<std::uint64_t, std::string>> vistas;
    for (int i = 0; i < 20000; ++i) {
        const std::string id = "jugador-" + std::to_string(rng() % 60);
        const std::uint64_t clave = 1 + rng() % 8000;
        const Papel papel = static_cast<Papel>(rng() % 3);
        const std::uint64_t turnos = 1 + rng() % 40;
        const auto estado = r.registrar(id, papel, turnos, clave);
        if (!vistas.insert({clave, id}).second) {
            assert(estado == EstadoParticipacion::duplicada);
            continue;
        }
        assert(estado == EstadoParticipacion::registrada);
        auto& s = ref[id];
        s.combates++; s.turnos_totales += turnos;
        if (papel == Papel::victoria) { s.victorias++; s.puntos += 3; }
        else if (papel == Papel::empate) { s.empates++; s.puntos += 1; }
        else s.derrotas++;
        if (i % 997 == 0) assert(r.verificar_invariantes());
    }
    assert(r.verificar_invariantes());
    std::vector<std::pair<i3::Puntos, std::string>> orden;
    for (const auto& [id, s] : ref) orden.push_back({s.puntos, id});
    std::sort(orden.begin(), orden.end(), [](const auto& a, const auto& b) {
        return a.first != b.first ? a.first > b.first : a.second < b.second;
    });
    const auto top = r.top_k(1000);
    assert(top.size() == orden.size() && r.jugadores() == orden.size());
    for (std::size_t i = 0; i < orden.size(); ++i) {
        assert(top[i].id == orden[i].second && top[i].puntos == orden[i].first && top[i].posicion == i + 1);
        assert(*r.posicion(orden[i].second) == i + 1);
        const auto s = *r.estadisticas(orden[i].second);
        const auto& e = ref[orden[i].second];
        assert(s.combates == e.combates && s.victorias == e.victorias && s.derrotas == e.derrotas &&
               s.empates == e.empates && s.puntos == e.puntos && s.turnos_totales == e.turnos_totales);
    }
    assert(r.top_k(3).size() == 3 && r.top_k(0).empty());
    std::cout << "test_ranking_jugadores OK (" << orden.size() << " jugadores)\n";
    return 0;
}
