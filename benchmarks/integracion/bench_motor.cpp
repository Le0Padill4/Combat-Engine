#include "motor_integrado.h"
#include <chrono>
#include <cstdint>
#include <iostream>
#include <streambuf>
#include <string>

using Clock = std::chrono::steady_clock;
using combat::integracion::MotorIntegrado;
struct NullBuffer : std::streambuf { int overflow(int c) override { return traits_type::not_eof(c); } };

std::string id(int i) { return "SYN-" + std::to_string(i); }
Personaje make_person(int i) { return Personaje(id(i), 10, 30, 15, 0); }

struct Measurement { std::uint64_t checksum; long long ns; };

template<class Registro, class Ranking>
Measurement workload(int n, int queries, bool ranking) {
    const auto start = Clock::now();
    MotorIntegrado<Registro, Ranking> motor(64);
    for (int i = 0; i < n; ++i) {
        auto p = make_person(i);
        if (motor.registrar(combat::i1::perfil_desde_personaje(id(i), p)) != combat::i1::ResultadoRegistro::registrado)
            throw std::runtime_error("registration failed");
    }
    std::uint64_t checksum = 0;
    if (ranking) {
        for (int i = 0; i < n; ++i) {
            const int a = i, b = (i + 1) % n;
            auto pa = make_person(a), pb = make_person(b);
            const auto result = motor.jugar(id(a), id(b), pa, pb, static_cast<std::uint64_t>(i + 1), {AccionCombate::normal});
            if (result.estado != combat::integracion::EstadoCombate::registrado)
                throw std::runtime_error("combat failed");
        }
        for (int j = 0; j < queries; ++j)
            for (const auto& row : motor.top_k(10))
                checksum = checksum * 131 + static_cast<unsigned char>(row.id.back()) + static_cast<std::uint64_t>(row.puntos);
    } else {
        for (int j = 0; j < queries; ++j) {
            const auto found = motor.buscar(id((j * 37) % n));
            if (!found) throw std::runtime_error("lookup failed");
            checksum = checksum * 131 + static_cast<unsigned char>(found->id.back());
        }
    }
    const auto elapsed = std::chrono::duration_cast<std::chrono::nanoseconds>(Clock::now() - start).count();
    if (!motor.verificar_invariantes()) throw std::runtime_error("invariants failed");
    return {checksum, elapsed};
}

template<class Registro, class Ranking>
void measure(const char* operation, const char* scenario, const char* candidate, int n, int q, int rep, bool ranking) {
    const auto result = workload<Registro, Ranking>(n, q, ranking);
    std::cout << operation << ',' << scenario << ',' << candidate << ',' << n << ',' << q << ',' << rep << ',' << result.ns << ',' << result.checksum << '\n';
}

int main() {
    using H = combat::i1::RegistroPersonajesHash;
    using A = combat::i1::RegistroPersonajesOrdenado;
    using R = combat::i3::RankingAVL;
    using V = combat::i3::RankingArreglo;
    std::cout << "operacion,escenario,candidato,n,consultas,repeticion,ns,checksum\n";
    for (int n : {32, 128, 512, 2048}) for (int scenario = 0; scenario < 2; ++scenario) for (int rep = 0; rep < 3; ++rep) {
        const char* s = scenario == 0 ? "pocas_consultas" : "muchas_consultas";
        const int q = scenario == 0 ? n / 8 : n * 4;
        measure<H, R>("buscar", s, "hash", n, q, rep, false);
        measure<A, R>("buscar", s, "arreglo_ordenado", n, q, rep, false);
        NullBuffer null;
        auto* old = std::cout.rdbuf(&null);
        // Suppress fight narration, but retain benchmark rows via a temporary stream swap.
        auto run = [&](auto tag, const char* candidate) {
            Measurement value;
            if constexpr (decltype(tag)::value) value = workload<H, R>(n, q, true);
            else value = workload<H, V>(n, q, true);
            std::cout.rdbuf(old);
            std::cout << "ranking," << s << ',' << candidate << ',' << n << ',' << q << ',' << rep << ',' << value.ns << ',' << value.checksum << '\n';
            std::cout.rdbuf(&null);
        };
        run(std::true_type{}, "avl"); run(std::false_type{}, "arreglo_ordenado");
        std::cout.rdbuf(old);
    }
}
