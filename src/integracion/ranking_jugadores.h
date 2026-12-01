#ifndef COMBAT_RANKING_JUGADORES_H
#define COMBAT_RANKING_JUGADORES_H

// Ranking de jugadores (perfiles de la web) reutilizando las estructuras
// originales: índice de identidad sobre la HashTable de I1 (IndiceHashI1) y
// RankingAVL de I3 para el orden, Top-K y posición.
//
// A diferencia de MotorResultados, aquí cada participación se registra por
// jugador: en el modo local el rival puede ser un invitado sin perfil, que no
// entra al ranking. Las reglas de puntaje son las de i3/tipos.h
// (victoria 3, empate 1, derrota 0).
//
// Idempotencia: (clave de partida, jugador) se registra una sola vez.

#include "i3/indice_ids.h"
#include "i3/ranking.h"
#include "i3/tipos.h"

#include <cstdint>
#include <optional>
#include <set>
#include <string>
#include <utility>
#include <vector>

namespace combat::integracion {

enum class Papel { victoria, derrota, empate };

enum class EstadoParticipacion { registrada, duplicada, id_invalido, clave_invalida, turnos_invalidos };

class RankingJugadores {
#ifdef COMBAT_I3_HAY_HASH_I1
    i3::IndiceHashI1 indice_;
#else
    i3::IndiceStd indice_;
#endif
    i3::RankingAVL ranking_;
    std::vector<i3::Estadisticas> stats_;
    std::vector<std::string> ids_;
    std::set<std::pair<std::uint64_t, std::size_t>> registradas_;

    std::size_t slot_de(const std::string& id) {
        if (const std::size_t* s = indice_.buscar(id)) return *s;
        const std::size_t slot = ids_.size();
        indice_.insertar(id, slot);
        ids_.push_back(id);
        stats_.emplace_back();
        ranking_.agregar(slot, id);
        return slot;
    }

public:
    // id: UUID del perfil (no el nickname). clave: id de la partida en la base.
    EstadoParticipacion registrar(const std::string& id, Papel papel, std::uint64_t turnos,
                                  std::uint64_t clave) {
        if (id.empty() || id.size() > 64) return EstadoParticipacion::id_invalido;
        if (clave == 0) return EstadoParticipacion::clave_invalida;
        if (turnos == 0 || turnos > i3::kMaxTurnosPorCombate) return EstadoParticipacion::turnos_invalidos;
        const std::size_t slot = slot_de(id);
        if (!registradas_.insert({clave, slot}).second) return EstadoParticipacion::duplicada;
        i3::Estadisticas& s = stats_[slot];
        s.combates += 1;
        s.turnos_totales += turnos;
        switch (papel) {
            case Papel::victoria: s.victorias += 1; s.puntos += i3::kPuntosVictoria; break;
            case Papel::derrota: s.derrotas += 1; s.puntos += i3::kPuntosDerrota; break;
            case Papel::empate: s.empates += 1; s.puntos += i3::kPuntosEmpate; break;
        }
        ranking_.fijar_puntos(slot, s.puntos);
        return EstadoParticipacion::registrada;
    }

    std::vector<i3::EntradaRanking> top_k(std::size_t k) const { return ranking_.top_k(k); }

    std::optional<std::size_t> posicion(const std::string& id) const {
        const std::size_t* s = indice_.buscar(id);
        if (s == nullptr) return std::nullopt;
        return ranking_.posicion(*s);
    }

    std::optional<i3::Estadisticas> estadisticas(const std::string& id) const {
        const std::size_t* s = indice_.buscar(id);
        if (s == nullptr) return std::nullopt;
        return stats_[*s];
    }

    std::size_t jugadores() const { return ids_.size(); }

    bool verificar_invariantes() const {
        if (!ranking_.verificar_invariantes() || ranking_.tamano() != ids_.size()) return false;
        for (std::size_t s = 0; s < ids_.size(); ++s) {
            const std::size_t* p = indice_.buscar(ids_[s]);
            if (p == nullptr || *p != s) return false;
            const auto& e = stats_[s];
            if (e.combates != e.victorias + e.derrotas + e.empates) return false;
            if (e.puntos != static_cast<i3::Puntos>(e.victorias) * i3::kPuntosVictoria +
                                static_cast<i3::Puntos>(e.empates) * i3::kPuntosEmpate) return false;
            if (ranking_.puntos(s) != e.puntos) return false;
        }
        return true;
    }
};

}  // namespace combat::integracion
#endif
