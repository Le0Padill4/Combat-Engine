#include "motor_integrado.h"
#include <algorithm>
#include <array>
#include <cassert>
#include <cstdint>
#include <iostream>
#include <random>
#include <sstream>
#include <string>
#include <vector>

using namespace combat;
struct Fighter { std::string id; std::uint64_t wins = 0, losses = 0; };
struct Event { std::uint64_t id, key; std::string a, b; };

int main() {
    std::ostringstream sink;
    auto* previous = std::cout.rdbuf(sink.rdbuf());
    integracion::MotorIntegrado<> circular(8);
    integracion::MotorIntegrado<i1::RegistroPersonajesHash, i3::RankingAVL,
                               i3::HistorialLista> linked(8);
    std::vector<Fighter> fighters;
    std::vector<Event> events;
    std::vector<std::uint64_t> keys;
    std::uint64_t next_id = 1;
    int registered = 0, cancelled = 0, duplicate_keys = 0, missing_fighters = 0;
    std::array<int, 7> counts{};
    std::mt19937 rng(20261130);
    auto id = [](unsigned n) { return std::string("SYN-") + std::to_string(n); };
    auto locate = [&](const std::string& name) {
        return std::find_if(fighters.begin(), fighters.end(), [&](const Fighter& f) { return f.id == name; });
    };
    auto sorted = [&]() {
        std::vector<Fighter> order;
        for (const auto& fighter : fighters) {
            auto at = order.begin();
            while (at != order.end() &&
                   (at->wins > fighter.wins || (at->wins == fighter.wins && at->id < fighter.id)))
                ++at;
            order.insert(at, fighter);
        }
        return order;
    };
    for (int step = 0; step < 10000; ++step) {
        unsigned operation = rng() % counts.size();
        ++counts[operation];
        const auto name = id(rng() % 24);
        if (operation == 0) {
            Personaje p(name, 10, 20, 15, 0);
            const auto profile = i1::perfil_desde_personaje(name, p);
            const bool exists = locate(name) != fighters.end();
            const auto expected = exists ? i1::ResultadoRegistro::id_duplicado
                                         : i1::ResultadoRegistro::registrado;
            assert(circular.registrar(profile) == expected && linked.registrar(profile) == expected);
            if (!exists) fighters.push_back({name});
        } else if (operation == 1) {
            const bool exists = locate(name) != fighters.end();
            const auto a = circular.buscar(name), b = linked.buscar(name);
            assert(a == b && a.has_value() == exists);
            if (exists) assert(a->id == name);
        } else if (operation == 2) {
            const auto second = id(rng() % 24);
            const auto key = static_cast<std::uint64_t>(1 + rng() % 96);
            Personaje a1(name, 10, 20, 15, 0), b1(second, 10, 20, 15, 0);
            Personaje a2(name, 10, 20, 15, 0), b2(second, 10, 20, 15, 0);
            auto expected = integracion::EstadoCombate::registrado;
            if (name == second) expected = integracion::EstadoCombate::id_invalido;
            else if (locate(name) == fighters.end() || locate(second) == fighters.end())
                { expected = integracion::EstadoCombate::id_desconocido; ++missing_fighters; }
            else if (std::find(keys.begin(), keys.end(), key) != keys.end())
                { expected = integracion::EstadoCombate::clave_duplicada; ++duplicate_keys; }
            const auto r1 = circular.jugar(name, second, a1, b1, key, {AccionCombate::normal});
            const auto r2 = linked.jugar(name, second, a2, b2, key, {AccionCombate::normal});
            assert(r1.estado == expected && r2.estado == expected && r1.id_combate == r2.id_combate);
            if (expected == integracion::EstadoCombate::registrado) {
                ++registered;
                assert(r1.id_combate == next_id);
                ++locate(name)->wins;
                ++locate(second)->losses;
                keys.push_back(key);
                events.push_back({next_id++, key, name, second});
                if (events.size() > 8) events.erase(events.begin());
            }
        } else if (operation == 3) {
            const auto event_id = rng() % (next_id + 3);
            auto it = std::find_if(events.begin(), events.end(),
                                   [&](const Event& e) { return e.id == event_id; });
            const bool exists = it != events.end();
            assert(circular.anular_resultado(event_id) == exists);
            assert(linked.anular_resultado(event_id) == exists);
            if (exists) {
                ++cancelled;
                --locate(it->a)->wins;
                --locate(it->b)->losses;
                keys.erase(std::find(keys.begin(), keys.end(), it->key));
                events.erase(it);
            }
        } else if (operation == 4) {
            const auto order = sorted();
            const auto it = std::find_if(order.begin(), order.end(),
                                         [&](const Fighter& f) { return f.id == name; });
            const auto pos = circular.posicion(name);
            assert(pos == linked.posicion(name) && pos.has_value() == (it != order.end()));
            if (it != order.end()) assert(*pos == static_cast<std::size_t>(it - order.begin() + 1));
        } else if (operation == 5) {
            const std::size_t k = rng() % 28;
            const auto order = sorted();
            const auto top = circular.top_k(k);
            assert(top == linked.top_k(k) && top.size() == std::min(k, order.size()));
            for (std::size_t i = 0; i < top.size(); ++i) {
                assert(top[i].id == order[i].id && top[i].posicion == i + 1);
                assert(top[i].puntos == static_cast<std::int64_t>(3 * order[i].wins));
            }
        } else {
            const std::size_t k = rng() % 12;
            const auto recent = circular.ultimos(k);
            assert(recent == linked.ultimos(k) && recent.size() == std::min(k, events.size()));
            for (std::size_t i = 0; i < recent.size(); ++i) {
                const auto& e = events[events.size() - 1 - i];
                assert(recent[i].id_combate == e.id && recent[i].resultado.id_externo == e.key);
                assert(recent[i].resultado.id_a == e.a && recent[i].resultado.id_b == e.b);
                assert(recent[i].resultado.id_ganador == e.a && recent[i].resultado.turnos == 1);
            }
        }
        assert(circular.verificar_invariantes() && linked.verificar_invariantes());
        for (const auto& f : fighters) {
            const auto a = circular.estadisticas(f.id), b = linked.estadisticas(f.id);
            assert(a && b && *a == *b);
            assert(a->victorias == f.wins && a->derrotas == f.losses);
            assert(a->empates == 0 && a->combates == f.wins + f.losses);
            assert(a->turnos_totales == f.wins + f.losses);
            assert(a->puntos == static_cast<std::int64_t>(3 * f.wins));
        }
    }
    for (auto count : counts) assert(count > 0);
    assert(registered > 8 && cancelled > 0 && duplicate_keys > 0 && missing_fighters > 0);
    std::cout.rdbuf(previous);
    std::cout << "PASS 10000 operaciones mixtas, dos historiales y referencia de listas; "
              << registered << " registrados, " << cancelled << " anulados, "
              << duplicate_keys << " claves duplicadas, " << missing_fighters << " IDs ausentes\n";
}
