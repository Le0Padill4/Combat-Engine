#include "motor_integrado.h"
#include <chrono>
#include <cstdint>
#include <iostream>
#include <stdexcept>
#include <streambuf>
#include <string>

using Clock = std::chrono::steady_clock;
struct NullBuffer : std::streambuf {
    int overflow(int c) override { return traits_type::not_eof(c); }
};
struct Measurement { long long ns; std::uint64_t checksum; };

template<class History>
Measurement workload(int n, bool cancellations) {
    using Motor = combat::integracion::MotorIntegrado<combat::i1::RegistroPersonajesHash,
                                                       combat::i3::RankingAVL, History>;
    const auto start = Clock::now();
    Motor motor(static_cast<std::size_t>(n));
    Personaje a("A", 10, 20, 15, 0), b("B", 10, 20, 2, 0);
    if (motor.registrar(combat::i1::perfil_desde_personaje("A", a)) !=
            combat::i1::ResultadoRegistro::registrado ||
        motor.registrar(combat::i1::perfil_desde_personaje("B", b)) !=
            combat::i1::ResultadoRegistro::registrado)
        throw std::runtime_error("registration failed");
    for (int i = 1; i <= n; ++i) {
        a.reiniciarCombate(); b.reiniciarCombate();
        if (motor.jugar("A", "B", a, b, static_cast<std::uint64_t>(i),
                        {AccionCombate::normal}).estado != combat::integracion::EstadoCombate::registrado)
            throw std::runtime_error("combat failed");
    }
    std::uint64_t checksum = 0;
    for (int i = 1; i <= n; ++i) {
        if (cancellations && i % 2 == 0) {
            const bool removed = motor.anular_resultado(static_cast<std::uint64_t>(i));
            if (!removed) throw std::runtime_error("cancellation failed");
            checksum = checksum * 131 + 1;
        } else {
            const auto events = motor.ultimos(1);
            checksum = checksum * 131 + (events.empty() ? 0 : events[0].id_combate);
        }
    }
    const auto elapsed = std::chrono::duration_cast<std::chrono::nanoseconds>(Clock::now() - start).count();
    if (!motor.verificar_invariantes()) throw std::runtime_error("invariants failed");
    checksum = checksum * 131 + motor.estadisticas("A")->victorias;
    checksum = checksum * 131 + motor.ultimos(static_cast<std::size_t>(n)).size();
    return {elapsed, checksum};
}

int main() {
    using Circular = combat::i3::HistorialCircular;
    using Lista = combat::i3::HistorialLista;
    std::cout << "escenario,candidato,n,repeticion,ns,checksum\n";
    NullBuffer null;
    for (int n : {32, 128, 512, 2048}) for (int scenario = 0; scenario < 2; ++scenario) {
        for (int rep = 0; rep < 3; ++rep) {
            for (int order = 0; order < 2; ++order) {
                const bool circular = (order + rep) % 2 == 0;
                auto* old = std::cout.rdbuf(&null);
                const auto m = circular ? workload<Circular>(n, scenario == 1)
                                        : workload<Lista>(n, scenario == 1);
                std::cout.rdbuf(old);
                std::cout << (scenario ? "mitad_anulaciones" : "solo_lecturas") << ','
                          << (circular ? "circular" : "lista") << ',' << n << ',' << rep << ','
                          << m.ns << ',' << m.checksum << '\n';
            }
        }
    }
}
