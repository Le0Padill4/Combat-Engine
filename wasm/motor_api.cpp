// Adaptador del motor C++ original para la web (WebAssembly) y para pruebas
// nativas. No reimplementa reglas: llama a Combate/aplicarTurno (I2),
// CatalogoJuego y la HashTable (I1), MotorIntegrado y RankingAVL (I3).
//
// Protocolo de texto, una petición por línea, campos separados por TAB:
//   catalogo
//   simular      <p1> <p2> <acciones>
//   registrar    <clave> <p1> <p2> <acciones> <jugador_a|-> <jugador_b|->
//   top_personajes <k>      top_jugadores <k>
//   personaje <id>          jugador <uuid>
//   historial <n>           verificar           reiniciar <capacidad>
// <acciones> = lista separada por comas (normal, especial, defender, cargar_ki) o "-".
// La respuesta son líneas TAB; la primera es "ok" o "error\t<motivo>".

#include "combate.h"
#include "i1/catalogo_juego.h"
#include "motor_integrado.h"
#include "ranking_jugadores.h"

#include <cstdint>
#include <iostream>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

namespace {

using combat::i1::CatalogoJuego;
using Motor = combat::integracion::MotorIntegrado<>;
using combat::integracion::RankingJugadores;

constexpr std::size_t kCapacidadPorDefecto = 50;
constexpr std::size_t kMaxAcciones = 2000;

struct Estado {
    CatalogoJuego catalogo;
    std::unique_ptr<Motor> personajes;
    RankingJugadores jugadores;
    explicit Estado(std::size_t capacidad) : personajes(std::make_unique<Motor>(capacidad)) {
        for (const auto& id : CatalogoJuego::ids())
            personajes->registrar(combat::i1::perfil_desde_personaje(id, *catalogo.crear(id)));
    }
};

std::unique_ptr<Estado>& estado() {
    static std::unique_ptr<Estado> e;
    if (!e) e = std::make_unique<Estado>(kCapacidadPorDefecto);
    return e;
}

std::vector<std::string> dividir(const std::string& s, char sep) {
    std::vector<std::string> out;
    std::string actual;
    for (char c : s) {
        if (c == sep) { out.push_back(actual); actual.clear(); }
        else actual.push_back(c);
    }
    out.push_back(actual);
    return out;
}

bool id_personaje_valido(const std::string& id) {
    for (const auto& c : CatalogoJuego::ids()) if (c == id) return true;
    return false;
}

const char* nombre_accion(AccionCombate a) {
    switch (a) {
        case AccionCombate::normal: return "normal";
        case AccionCombate::especial: return "especial";
        case AccionCombate::defender: return "defender";
        case AccionCombate::cargar_ki: return "cargar_ki";
    }
    return "?";
}

bool leer_acciones(const std::string& texto, std::vector<AccionCombate>& out, std::string& error) {
    out.clear();
    if (texto == "-" || texto.empty()) return true;
    for (const auto& t : dividir(texto, ',')) {
        if (t == "normal") out.push_back(AccionCombate::normal);
        else if (t == "especial") out.push_back(AccionCombate::especial);
        else if (t == "defender") out.push_back(AccionCombate::defender);
        else if (t == "cargar_ki") out.push_back(AccionCombate::cargar_ki);
        else { error = "accion_desconocida"; return false; }
        if (out.size() > kMaxAcciones) { error = "demasiadas_acciones"; return false; }
    }
    return true;
}

bool leer_entero(const std::string& s, std::uint64_t& v) {
    if (s.empty() || s.size() > 19) return false;
    v = 0;
    for (char c : s) {
        if (c < '0' || c > '9') return false;
        v = v * 10 + static_cast<std::uint64_t>(c - '0');
    }
    return true;
}

const char* nombre_estado_turno(EstadoTurno e) {
    switch (e) {
        case EstadoTurno::ejecutado: return "ejecutado";
        case EstadoTurno::combate_terminado: return "combate_terminado";
        case EstadoTurno::accion_invalida: return "accion_invalida";
        case EstadoTurno::mismo_personaje: return "mismo_personaje";
        case EstadoTurno::ki_maximo: return "ki_maximo";
    }
    return "?";
}

const char* nombre_estado_combate(combat::integracion::EstadoCombate e) {
    using E = combat::integracion::EstadoCombate;
    switch (e) {
        case E::registrado: return "registrado";
        case E::id_invalido: return "id_invalido";
        case E::id_desconocido: return "id_desconocido";
        case E::perfil_distinto: return "perfil_distinto";
        case E::clave_invalida: return "clave_invalida";
        case E::clave_duplicada: return "clave_duplicada";
        case E::accion_invalida: return "accion_invalida";
        case E::combatiente_invalido: return "combatiente_invalido";
        case E::atributos_fuera_de_rango: return "atributos_fuera_de_rango";
        case E::incompleto: return "incompleto";
        case E::resultado_rechazado: return "resultado_rechazado";
    }
    return "?";
}

void fila_stats(std::ostream& out, const char* tipo, std::size_t pos, const std::string& id,
                const combat::i3::Estadisticas& s) {
    out << tipo << '\t' << pos << '\t' << id << '\t' << s.puntos << '\t' << s.combates << '\t'
        << s.victorias << '\t' << s.derrotas << '\t' << s.empates << '\t' << s.turnos_totales << '\n';
}

// Juega las acciones sobre instancias nuevas del catálogo y describe cada turno.
void simular(const std::vector<std::string>& c, std::ostream& out) {
    if (c.size() != 4 || !id_personaje_valido(c[1]) || !id_personaje_valido(c[2]) || c[1] == c[2]) {
        out << "error\tpersonajes_invalidos\n";
        return;
    }
    std::vector<AccionCombate> acciones;
    std::string error;
    if (!leer_acciones(c[3], acciones, error)) { out << "error\t" << error << '\n'; return; }
    auto& e = *estado();
    auto a = e.catalogo.crear(c[1]);
    auto b = e.catalogo.crear(c[2]);
    Combate combate(*a, *b);
    out << "ok\n";
    std::size_t i = 0;
    for (const auto accion : acciones) {
        const int actor = &combate.actorActual() == a.get() ? 1 : 2;
        const auto r = combate.actuar(accion);
        out << "turno\t" << ++i << '\t' << actor << '\t' << nombre_accion(accion) << '\t'
            << nombre_estado_turno(r.estado) << '\t' << r.hp_objetivo_antes << '\t'
            << r.hp_objetivo_despues << '\t' << r.ki_actor_antes << '\t' << r.ki_actor_despues << '\t'
            << (r.especial_sin_ki ? 1 : 0) << '\n';
    }
    const Personaje* luchadores[2] = {a.get(), b.get()};
    for (int s = 0; s < 2; ++s) {
        const Personaje& p = *luchadores[s];
        out << "luchador\t" << (s + 1) << '\t' << c[1 + s] << '\t' << p.getHp() << '\t' << p.getHpMax()
            << '\t' << p.getKi() << '\t' << p.getKiMax() << '\t' << (p.getDefiende() ? 1 : 0) << '\n';
    }
    const Personaje* g = combate.ganador();
    out << "fin\t" << (combate.terminado() ? 1 : 0) << '\t'
        << (g == nullptr ? (combate.terminado() ? "empate" : "-") : (g == a.get() ? "1" : "2")) << '\t'
        << combate.turnosEjecutados() << '\t' << (&combate.actorActual() == a.get() ? 1 : 2) << '\n';
}

void registrar(const std::vector<std::string>& c, std::ostream& out) {
    std::uint64_t clave = 0;
    if (c.size() != 7 || !leer_entero(c[1], clave) || clave == 0) { out << "error\tclave_invalida\n"; return; }
    if (!id_personaje_valido(c[2]) || !id_personaje_valido(c[3]) || c[2] == c[3]) {
        out << "error\tpersonajes_invalidos\n";
        return;
    }
    std::vector<AccionCombate> acciones;
    std::string error;
    if (!leer_acciones(c[4], acciones, error)) { out << "error\t" << error << '\n'; return; }
    const std::string& ja = c[5];
    const std::string& jb = c[6];
    if (ja != "-" && ja == jb) { out << "error\tjugadores_iguales\n"; return; }
    auto& e = *estado();
    auto a = e.catalogo.crear(c[2]);
    auto b = e.catalogo.crear(c[3]);
    const auto r = e.personajes->jugar(c[2], c[3], *a, *b, clave, acciones);
    if (r.estado != combat::integracion::EstadoCombate::registrado &&
        r.estado != combat::integracion::EstadoCombate::clave_duplicada) {
        out << "error\t" << nombre_estado_combate(r.estado) << '\n';
        return;
    }
    // Ganador según el combate rejugado por el motor (no según el cliente).
    std::string ganador = "empate";
    if (a->vive() && !b->vive()) ganador = "1";
    else if (b->vive() && !a->vive()) ganador = "2";
    unsigned long turnos = 0;
    {
        auto a2 = e.catalogo.crear(c[2]);
        auto b2 = e.catalogo.crear(c[3]);
        Combate combate(*a2, *b2);
        for (const auto accion : acciones) { if (combate.terminado()) break; combate.actuar(accion); }
        turnos = combate.turnosEjecutados();
        if (r.estado == combat::integracion::EstadoCombate::clave_duplicada) {
            const Personaje* g = combate.ganador();
            ganador = g == nullptr ? "empate" : (g == a2.get() ? "1" : "2");
        }
    }
    out << "ok\t" << nombre_estado_combate(r.estado) << '\t' << r.id_combate << '\t' << ganador << '\t'
        << turnos << '\n';
    const std::string* jugadores[2] = {&ja, &jb};
    for (int s = 0; s < 2; ++s) {
        if (*jugadores[s] == "-") continue;
        using combat::integracion::Papel;
        const Papel papel = ganador == "empate" ? Papel::empate
                            : (ganador == std::to_string(s + 1) ? Papel::victoria : Papel::derrota);
        const auto estado_j = e.jugadores.registrar(*jugadores[s], papel, turnos, clave);
        out << "jugador\t" << *jugadores[s] << '\t'
            << (estado_j == combat::integracion::EstadoParticipacion::registrada ? "registrada"
                : estado_j == combat::integracion::EstadoParticipacion::duplicada ? "duplicada"
                                                                                   : "rechazada")
            << '\n';
    }
}

void atender(const std::string& linea, std::ostream& out) {
    const auto c = dividir(linea, '\t');
    const std::string& op = c[0];
    auto& e = *estado();
    std::uint64_t n = 0;
    if (op == "catalogo") {
        out << "ok\n";
        for (const auto& id : CatalogoJuego::ids()) {
            const auto p = e.personajes->buscar(id);
            out << "personaje\t" << p->id << '\t' << p->alias << '\t' << p->atributos.hp_max << '\t'
                << p->atributos.ki_max << '\t' << p->atributos.ataque << '\t' << p->atributos.defensa << '\t'
                << p->habilidades.normal << '\t' << p->habilidades.especial << '\t'
                << p->habilidades.costo_ki_especial << '\n';
        }
    } else if (op == "simular") {
        simular(c, out);
    } else if (op == "registrar") {
        registrar(c, out);
    } else if ((op == "top_personajes" || op == "top_jugadores") && c.size() == 2 && leer_entero(c[1], n)) {
        out << "ok\n";
        const bool personajes = op == "top_personajes";
        const auto filas = personajes ? e.personajes->top_k(n) : e.jugadores.top_k(n);
        for (const auto& f : filas) {
            const auto s = personajes ? e.personajes->estadisticas(f.id) : e.jugadores.estadisticas(f.id);
            fila_stats(out, "fila", f.posicion, f.id, *s);
        }
    } else if ((op == "personaje" || op == "jugador") && c.size() == 2) {
        const bool personaje = op == "personaje";
        const auto s = personaje ? e.personajes->estadisticas(c[1]) : e.jugadores.estadisticas(c[1]);
        const auto p = personaje ? e.personajes->posicion(c[1]) : e.jugadores.posicion(c[1]);
        if (!s || !p) { out << "error\tno_encontrado\n"; return; }
        out << "ok\n";
        fila_stats(out, "fila", *p, c[1], *s);
    } else if (op == "historial" && c.size() == 2 && leer_entero(c[1], n)) {
        out << "ok\n";
        for (const auto& ev : e.personajes->ultimos(n)) {
            const auto& r = ev.resultado;
            out << "combate\t" << ev.id_combate << '\t' << r.id_a << '\t' << r.id_b << '\t'
                << (r.id_ganador.empty() ? "empate" : r.id_ganador) << '\t' << r.turnos << '\t'
                << r.id_externo << '\n';
        }
    } else if (op == "verificar") {
        out << "ok\t" << ((e.personajes->verificar_invariantes() && e.jugadores.verificar_invariantes()) ? 1 : 0)
            << '\n';
    } else if (op == "reiniciar" && c.size() == 2 && leer_entero(c[1], n) && n > 0 && n <= 100000) {
        estado() = std::make_unique<Estado>(n);
        out << "ok\n";
    } else {
        out << "error\tpeticion_invalida\n";
    }
}

std::string& entrada() { static std::string s; return s; }
std::string& salida() { static std::string s; return s; }

std::string procesar(const std::string& linea) {
    std::ostringstream respuesta;
    std::ostringstream silencio;  // los personajes imprimen mensajes de consola
    auto* anterior = std::cout.rdbuf(silencio.rdbuf());
    atender(linea, respuesta);
    std::cout.rdbuf(anterior);
    return respuesta.str();
}

}  // namespace

#ifdef __wasm__
#define EXPORTAR(nombre) __attribute__((export_name(nombre)))
#else
#define EXPORTAR(nombre)
#endif

extern "C" {
EXPORTAR("motor_entrada") char* motor_entrada(std::uint32_t n) {
    entrada().assign(n, '\0');
    return entrada().data();
}
EXPORTAR("motor_llamar") std::uint32_t motor_llamar() {
    salida() = procesar(entrada());
    return static_cast<std::uint32_t>(salida().size());
}
EXPORTAR("motor_salida") const char* motor_salida() { return salida().data(); }
}

#ifdef MOTOR_CLI
// Versión nativa para pruebas diferenciales: una petición por línea en stdin;
// cada respuesta termina con una línea ".".
int main() {
    std::string linea;
    while (std::getline(std::cin, linea)) {
        const std::string r = procesar(linea);
        std::cout << r << ".\n" << std::flush;
    }
    return 0;
}
#endif
