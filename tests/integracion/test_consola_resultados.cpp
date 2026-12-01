// Vistas de consola del ranking, historial y estadísticas (I3) sobre el motor
// integrado. Personajes sintéticos; no se usan datos reales.
#include "consola_resultados.h"
#include "motor_integrado.h"
#include <cassert>
#include <iostream>
#include <sstream>
#include <string>

using namespace combat;

static bool contiene(const std::string& texto, const std::string& parte) {
    return texto.find(parte) != std::string::npos;
}

int main() {
    std::ostringstream silencio;
    auto* anterior = std::cout.rdbuf(silencio.rdbuf());

    integracion::MotorIntegrado motor(3);
    {
        std::ostringstream vacio;
        integracion::imprimir_ranking(vacio, motor, 3);
        assert(contiene(vacio.str(), "Todavia no hay personajes"));
        integracion::imprimir_historial(vacio, motor, 3);
        assert(contiene(vacio.str(), "Todavia no hay combates"));
    }

    Personaje fuerte("Fuerte", 10, 20, 15, 0), debil("Débil", 10, 20, 2, 0);
    assert(motor.registrar(i1::perfil_desde_personaje("p1", fuerte)) == i1::ResultadoRegistro::registrado);
    assert(motor.registrar(i1::perfil_desde_personaje("p2", debil)) == i1::ResultadoRegistro::registrado);
    const auto r1 = motor.jugar("p1", "p2", fuerte, debil, 1, {AccionCombate::normal});
    assert(r1.estado == integracion::EstadoCombate::registrado && r1.id_combate == 1);

    std::ostringstream ranking;
    integracion::imprimir_ranking(ranking, motor, 2);
    const auto texto = ranking.str();
    assert(contiene(texto, "Ranking (Top 2)"));
    assert(contiene(texto, "1   Fuerte"));
    assert(contiene(texto, "2   Débil       "));  // relleno por caracteres visibles
    assert(texto.find("Fuerte") < texto.find("Débil"));

    std::ostringstream historial;
    integracion::imprimir_historial(historial, motor, 3);
    assert(contiene(historial.str(), "Combate #1: Fuerte vs Débil -> gana Fuerte (1 turnos)"));

    std::ostringstream stats;
    integracion::imprimir_estadisticas(stats, motor, "p1");
    assert(contiene(stats.str(), "Posicion en el ranking: 1"));
    assert(contiene(stats.str(), "Victorias: 1"));
    std::ostringstream ausente;
    integracion::imprimir_estadisticas(ausente, motor, "nadie");
    assert(contiene(ausente.str(), "no registrado"));

    // Anular revierte lo que muestran las vistas.
    assert(motor.anular_resultado(1));
    std::ostringstream despues;
    integracion::imprimir_historial(despues, motor, 3);
    assert(contiene(despues.str(), "Todavia no hay combates"));
    std::ostringstream stats2;
    integracion::imprimir_estadisticas(stats2, motor, "p1");
    assert(contiene(stats2.str(), "Combates: 0"));
    assert(motor.verificar_invariantes());

    std::cout.rdbuf(anterior);
    std::cout << "test_consola_resultados OK\n";
    return 0;
}
