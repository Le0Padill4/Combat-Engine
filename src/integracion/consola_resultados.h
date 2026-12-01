#ifndef COMBAT_CONSOLA_RESULTADOS_H
#define COMBAT_CONSOLA_RESULTADOS_H

// Vistas de consola del motor de resultados (I3): ranking Top-K, historial
// acotado y estadísticas. Solo leen el motor; no cambian su estado.
// Reciben un ostream para poder probarlas sin la consola real.

#include <cstddef>
#include <iomanip>
#include <ostream>
#include <string>

namespace combat::integracion {

// Rellena a `ancho` caracteres visibles (cuenta UTF-8, p. ej. "François").
inline std::string rellenar(const std::string& texto, std::size_t ancho) {
    std::size_t visibles = 0;
    for (const unsigned char c : texto) if ((c & 0xC0) != 0x80) ++visibles;
    return visibles >= ancho ? texto + " " : texto + std::string(ancho - visibles, ' ');
}

template <typename Motor>
std::string nombre_de(const Motor& motor, const std::string& id) {
    const auto perfil = motor.buscar(id);
    return perfil ? perfil->alias : id;
}

template <typename Motor>
void imprimir_ranking(std::ostream& out, const Motor& motor, std::size_t k) {
    const auto top = motor.top_k(k);
    out << "\n===== Ranking (Top " << k << ") =====\n";
    if (top.empty()) {
        out << "Todavia no hay personajes registrados.\n";
        return;
    }
    out << std::left << std::setw(4) << "#" << std::setw(12) << "Personaje"
        << std::right << std::setw(7) << "Puntos" << std::setw(5) << "PJ"
        << std::setw(4) << "V" << std::setw(4) << "D" << std::setw(4) << "E" << "\n";
    for (const auto& fila : top) {
        const auto est = motor.estadisticas(fila.id);
        out << std::left << std::setw(4) << fila.posicion << rellenar(nombre_de(motor, fila.id), 12)
            << std::right << std::setw(7) << fila.puntos << std::setw(5) << (est ? est->combates : 0)
            << std::setw(4) << (est ? est->victorias : 0) << std::setw(4) << (est ? est->derrotas : 0)
            << std::setw(4) << (est ? est->empates : 0) << "\n";
    }
    out << "Puntos: victoria 3, empate 1, derrota 0. Desempate por id.\n";
}

template <typename Motor>
void imprimir_historial(std::ostream& out, const Motor& motor, std::size_t n) {
    const auto eventos = motor.ultimos(n);
    out << "\n===== Historial (ultimos " << n << " combates) =====\n";
    if (eventos.empty()) {
        out << "Todavia no hay combates registrados.\n";
        return;
    }
    for (const auto& e : eventos) {
        const auto& r = e.resultado;
        out << "Combate #" << e.id_combate << ": " << nombre_de(motor, r.id_a) << " vs "
            << nombre_de(motor, r.id_b) << " -> "
            << (r.id_ganador.empty() ? std::string("empate") : "gana " + nombre_de(motor, r.id_ganador))
            << " (" << r.turnos << " turnos)\n";
    }
}

template <typename Motor>
void imprimir_estadisticas(std::ostream& out, const Motor& motor, const std::string& id) {
    const auto est = motor.estadisticas(id);
    if (!est) {
        out << "Personaje no registrado.\n";
        return;
    }
    const auto pos = motor.posicion(id);
    out << "\n===== " << nombre_de(motor, id) << " =====\n"
        << "Posicion en el ranking: " << (pos ? std::to_string(*pos) : std::string("-")) << "\n"
        << "Combates: " << est->combates << " | Victorias: " << est->victorias
        << " | Derrotas: " << est->derrotas << " | Empates: " << est->empates << "\n"
        << "Puntos: " << est->puntos << " | Turnos jugados: " << est->turnos_totales << "\n";
}

}  // namespace combat::integracion
#endif
