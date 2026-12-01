#ifndef COMBAT_MOTOR_INTEGRADO_H
#define COMBAT_MOTOR_INTEGRADO_H

#include "combate.h"
#include "i1/registro_personajes.h"
#include "i3/adaptador_combate.h"
#include "i3/historial.h"
#include "i3/motor_resultados.h"
#include "i3/ranking.h"
#include <cstdint>
#include <limits>
#include <optional>
#include <string>
#include <unordered_set>
#include <vector>

namespace combat::integracion {

enum class EstadoCombate {
    registrado, id_invalido, id_desconocido, perfil_distinto, clave_invalida,
    clave_duplicada, accion_invalida, combatiente_invalido, atributos_fuera_de_rango,
    incompleto, resultado_rechazado
};
struct RespuestaCombate {
    EstadoCombate estado;
    std::uint64_t id_combate = 0;
};

// El llamador conserva la propiedad y tipo dinámico de los dos personajes.
// Una secuencia incompleta puede modificar sus estados vivos, pero no resultados.
// La clave de evento debe ser no nula y se consume solo al registrar una pelea.
template <typename Registro = i1::RegistroPersonajesHash, typename Ranking = i3::RankingAVL,
          typename Historial = i3::HistorialCircular>
class MotorIntegrado {
    Registro registro_;
    i3::MotorResultados<Ranking, Historial, i3::IndiceHashI1> resultados_;
    std::unordered_set<std::uint64_t> claves_;
    std::vector<std::string> ids_;
public:
    explicit MotorIntegrado(std::size_t capacidad_historial) : resultados_(capacidad_historial) {}

    i1::ResultadoRegistro registrar(const i1::PerfilPersonaje& perfil) {
        const auto estado = registro_.registrar_personaje(perfil);
        if (estado == i1::ResultadoRegistro::registrado) {
            resultados_.registrar_luchador(perfil.id);
            ids_.push_back(perfil.id);
        }
        return estado;
    }

    std::optional<i1::PerfilPersonaje> buscar(const std::string& id) const {
        return registro_.buscar_personaje(id);
    }

    RespuestaCombate jugar(const std::string& id_a, const std::string& id_b,
                           Personaje& a, Personaje& b, std::uint64_t clave,
                           const std::vector<AccionCombate>& acciones) {
        if (id_a == id_b || &a == &b) return {EstadoCombate::id_invalido};
        const auto pa = registro_.buscar_personaje(id_a);
        const auto pb = registro_.buscar_personaje(id_b);
        if (!pa || !pb) return {EstadoCombate::id_desconocido};
        if (*pa != i1::perfil_desde_personaje(id_a, a) ||
            *pb != i1::perfil_desde_personaje(id_b, b)) return {EstadoCombate::perfil_distinto};
        if (clave == 0) return {EstadoCombate::clave_invalida};
        if (claves_.count(clave)) return {EstadoCombate::clave_duplicada};
        for (const auto accion : acciones)
            if (accion != AccionCombate::normal && accion != AccionCombate::especial &&
                accion != AccionCombate::defender && accion != AccionCombate::cargar_ki)
                return {EstadoCombate::accion_invalida};
        // Los ataques especiales existentes multiplican el ataque por dos en int.
        // Rechazamos preventivamente valores que harían indefinida esa operación.
        for (const auto accion : acciones)
            if (accion == AccionCombate::especial &&
                (a.getAtaque() > std::numeric_limits<int>::max() / 2 ||
                 b.getAtaque() > std::numeric_limits<int>::max() / 2))
                return {EstadoCombate::atributos_fuera_de_rango};
        if (!a.vive() || !b.vive()) return {EstadoCombate::combatiente_invalido};
        Combate combate(a, b);
        for (const auto accion : acciones) {
            if (combate.terminado()) break;
            combate.actuar(accion);
        }
        const auto evento = i3::resultado_desde_combate(combate, a, b, id_a, id_b, clave);
        if (!evento) return {EstadoCombate::incompleto};
        const auto resultado = resultados_.registrar_resultado(*evento);
        if (resultado.estado != i3::EstadoRegistro::registrado)
            return {EstadoCombate::resultado_rechazado};
        claves_.insert(clave);
        return {EstadoCombate::registrado, resultado.id_combate};
    }

    std::optional<i3::Estadisticas> estadisticas(const std::string& id) const {
        return resultados_.estadisticas(id);
    }
    std::optional<std::size_t> posicion(const std::string& id) const {
        return resultados_.posicion(id);
    }
    // Only events still in the bounded history can be cancelled. The external
    // key remains reserved for evicted events, matching MotorResultados.
    bool anular_resultado(std::uint64_t id_combate) {
        const auto eventos = resultados_.ultimos(std::numeric_limits<std::size_t>::max());
        for (const auto& evento : eventos) {
            if (evento.id_combate == id_combate) {
                if (!resultados_.anular_resultado(id_combate)) return false;
                claves_.erase(evento.resultado.id_externo);
                return true;
            }
        }
        return false;
    }
    std::vector<i3::EntradaRanking> top_k(std::size_t k) const { return resultados_.top_k(k); }
    std::vector<i3::EventoCombate> ultimos(std::size_t n) const { return resultados_.ultimos(n); }
    bool verificar_invariantes() const {
        if (!registro_.verificar_invariantes() || !resultados_.verificar_invariantes() ||
            registro_.tamano() != ids_.size() || resultados_.luchadores() != ids_.size()) return false;
        for (const auto& id : ids_)
            if (!registro_.buscar_personaje(id) || !resultados_.estadisticas(id)) return false;
        return true;
    }
};
}  // namespace combat::integracion
#endif
