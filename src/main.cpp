#include "personaje.h"
#include "Sexitar.h"
#include "leo1.h"
#include "leo2.h"
#include "Francois.h"
#include "seleccion_personajes.h"
#include "combate.h"
#include "consola_resultados.h"
#include "i1/catalogo_juego.h"
#include "motor_integrado.h"
#include <iostream>
#include <limits>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

int leerOpcion(int minimo, int maximo) {
    int opcion;

    while (true) {
        std::cout << "Elige una opcion (" << minimo << "-" << maximo << "): ";
        if (std::cin >> opcion && opcion >= minimo && opcion <= maximo) {
            return opcion;
        }

        std::cout << "Opcion invalida. Intenta de nuevo." << std::endl;
        std::cin.clear();
        std::cin.ignore(std::numeric_limits<std::streamsize>::max(), '\n');
    }
}

void mostrarPersonajes(Personaje* personajes[], int cantidad) {
    std::cout << "===== Personajes =====" << std::endl;
    for (int i = 0; i < cantidad; i++) {
        std::cout << i + 1 << ". ";
        personajes[i]->mostrar();
        std::cout << "-------------------" << std::endl;
    }
}

void mostrarEstado(Personaje& jugador1, Personaje& jugador2) {
    std::cout << "\n===== Estado del combate =====" << std::endl;
    std::cout << jugador1.getNombre() << " | Vida: " << jugador1.getHp() << "/"
              << jugador1.getHpMax() << " | Ki: " << jugador1.getKi() << "/"
              << jugador1.getKiMax() << std::endl;
    std::cout << jugador2.getNombre() << " | Vida: " << jugador2.getHp() << "/"
              << jugador2.getHpMax() << " | Ki: " << jugador2.getKi() << "/"
              << jugador2.getKiMax() << std::endl;
}

// Pide la acción del turno. Las reglas se aplican con Combate/aplicarTurno
// (mismas reglas que tenía este archivo: normal +15 Ki, defender +10 Ki).
AccionCombate pedirAccion(const Personaje& atacante) {
    std::cout << "\nTurno de " << atacante.getNombre() << std::endl;
    std::cout << "1. Ataque normal: " << atacante.getNataque() << std::endl;
    std::cout << "2. Ataque especial: " << atacante.getNataqueEspecial()
              << " (" << atacante.getKiEspecial() << " Ki)" << std::endl;
    std::cout << "3. Defender" << std::endl;

    const int opcion = leerOpcion(1, 3);
    if (opcion == 1) return AccionCombate::normal;
    if (opcion == 2) return AccionCombate::especial;
    return AccionCombate::defender;
}

using Motor = combat::integracion::MotorIntegrado<>;

// Juega un combate interactivo y lo registra en el motor integrado (registro
// hash de I1, ranking AVL e historial circular de I3). El motor vuelve a jugar
// las mismas acciones sobre instancias nuevas del catálogo de I1, así el
// resultado registrado sale del mismo motor que prueban los tests.
void jugarCombate(Motor& motor, const combat::i1::CatalogoJuego& catalogo,
                  Personaje* equipo[], int indice1, int indice2, std::uint64_t clave) {
    Personaje* jugador1 = equipo[indice1];
    Personaje* jugador2 = equipo[indice2];
    jugador1->reiniciarCombate();
    jugador2->reiniciarCombate();

    std::cout << "\n===== Combate por turnos =====" << std::endl;
    std::cout << jugador1->getNombre() << " vs " << jugador2->getNombre() << std::endl;

    Combate combate(*jugador1, *jugador2);
    std::vector<AccionCombate> acciones;
    while (!combate.terminado()) {
        mostrarEstado(*jugador1, *jugador2);
        const std::string actor = combate.actorActual().getNombre();
        const AccionCombate accion = pedirAccion(combate.actorActual());
        const auto turno = combate.actuar(accion);
        if (turno.estado == EstadoTurno::ejecutado) acciones.push_back(accion);
        if (turno.estado == EstadoTurno::ejecutado && accion == AccionCombate::defender) {
            std::cout << actor << " se prepara para defenderse." << std::endl;
        }
    }

    mostrarEstado(*jugador1, *jugador2);
    const Personaje* ganador = combate.ganador();
    if (ganador) {
        std::cout << "\nGana " << ganador->getNombre() << "." << std::endl;
    } else {
        std::cout << "\nEmpate." << std::endl;
    }

    const auto ids = combat::i1::CatalogoJuego::ids();
    const std::string& id1 = ids[indice1];
    const std::string& id2 = ids[indice2];
    auto copia1 = catalogo.crear(id1);
    auto copia2 = catalogo.crear(id2);
    std::ostringstream silencio;
    auto* salida = std::cout.rdbuf(silencio.rdbuf());
    const auto respuesta = motor.jugar(id1, id2, *copia1, *copia2, clave, acciones);
    std::cout.rdbuf(salida);

    if (respuesta.estado == combat::integracion::EstadoCombate::registrado) {
        std::cout << "Resultado guardado como combate #" << respuesta.id_combate << "." << std::endl;
    } else {
        std::cout << "No se pudo guardar el resultado (codigo "
                  << static_cast<int>(respuesta.estado) << ")." << std::endl;
    }
}

void elegirEnConsola(Personaje* equipo[], int& indice1, int& indice2) {
    mostrarPersonajes(equipo, 4);
    std::cout << "Jugador 1, selecciona tu personaje." << std::endl;
    indice1 = leerOpcion(1, 4) - 1;
    std::cout << "Jugador 2, selecciona tu personaje." << std::endl;
    indice2 = leerOpcion(1, 4) - 1;
    while (indice2 == indice1) {
        std::cout << "Ese personaje ya fue elegido. Selecciona otro." << std::endl;
        indice2 = leerOpcion(1, 4) - 1;
    }
}

void anularCombate(Motor& motor) {
    combat::integracion::imprimir_historial(std::cout, motor, 10);
    if (motor.ultimos(1).empty()) return;
    std::cout << "Numero de combate a anular (0 para cancelar): ";
    unsigned long long id = 0;
    if (!(std::cin >> id)) {
        std::cin.clear();
        std::cin.ignore(std::numeric_limits<std::streamsize>::max(), '\n');
        return;
    }
    if (id == 0) return;
    if (motor.anular_resultado(id)) {
        std::cout << "Combate #" << id << " anulado: se revirtieron estadisticas y ranking." << std::endl;
    } else {
        std::cout << "El combate #" << id << " no esta en el historial." << std::endl;
    }
}

int main(int argc, char* argv[]) {
    Sexitar   pSexitar("Sexitar");
    Leo1    pLeo1("Leo1");
    Leo2    pLeo2("Leo2");
    François   pFrançois("François");

    // Mismo orden que el catálogo de I1: personaje-1..personaje-4.
    Personaje* equipo[4];
    equipo[0] = &pSexitar;
    equipo[1] = &pFrançois;
    equipo[2] = &pLeo2;
    equipo[3] = &pLeo1;

    const combat::i1::CatalogoJuego catalogo;
    constexpr std::size_t kCapacidadHistorial = 10;
    Motor motor(kCapacidadHistorial);
    for (const auto& id : combat::i1::CatalogoJuego::ids()) {
        motor.registrar(combat::i1::perfil_desde_personaje(id, *catalogo.crear(id)));
    }

    // Esta selección visual fue desarrollada con apoyo de IA y conserva
    // la selección por consola como alternativa si la interfaz no puede abrirse.
    const SeleccionJugadores seleccion = seleccionarPersonajesWeb(
        equipo,
        4,
        argc > 0 ? argv[0] : ""
    );

    int indice1 = 0;
    int indice2 = 1;
    if (seleccion.completada) {
        indice1 = seleccion.jugador1;
        indice2 = seleccion.jugador2;
        std::cout << "Seleccion confirmada desde la interfaz." << std::endl;
    } else {
        elegirEnConsola(equipo, indice1, indice2);
    }

    std::uint64_t clave = 1;
    jugarCombate(motor, catalogo, equipo, indice1, indice2, clave++);

    while (true) {
        std::cout << "\n===== Menu =====" << std::endl;
        std::cout << "1. Jugar otro combate" << std::endl;
        std::cout << "2. Ver ranking (Top-K)" << std::endl;
        std::cout << "3. Ver historial de combates" << std::endl;
        std::cout << "4. Ver estadisticas de un personaje" << std::endl;
        std::cout << "5. Anular un combate del historial" << std::endl;
        std::cout << "6. Salir" << std::endl;
        const int opcion = leerOpcion(1, 6);
        if (opcion == 1) {
            elegirEnConsola(equipo, indice1, indice2);
            jugarCombate(motor, catalogo, equipo, indice1, indice2, clave++);
        } else if (opcion == 2) {
            std::cout << "Cuantos puestos mostrar? ";
            const int k = leerOpcion(1, 4);
            combat::integracion::imprimir_ranking(std::cout, motor, static_cast<std::size_t>(k));
        } else if (opcion == 3) {
            combat::integracion::imprimir_historial(std::cout, motor, kCapacidadHistorial);
        } else if (opcion == 4) {
            mostrarPersonajes(equipo, 4);
            const int i = leerOpcion(1, 4) - 1;
            combat::integracion::imprimir_estadisticas(std::cout, motor,
                                                       combat::i1::CatalogoJuego::ids()[i]);
        } else if (opcion == 5) {
            anularCombate(motor);
        } else {
            break;
        }
    }
    return 0;
}
