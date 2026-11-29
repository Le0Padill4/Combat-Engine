#include "turno.h"
#include "Francois.h"
#include "Sexitar.h"
#include "leo1.h"
#include "leo2.h"
#include <cassert>
#include <climits>
#include <iostream>
#include <sstream>
#include <string>

void comprobarEspecial(Personaje& actor, const std::string& textoDerivado) {
    Personaje objetivo("sintetico", 200, 0, 1, 8);
    Personaje& polimorfico = actor;
    actor.setKi(actor.getKiEspecial() - 1);
    auto sinKi = aplicarTurno(polimorfico, objetivo, AccionCombate::especial);
    assert(sinKi.especial_sin_ki && objetivo.getHp() == 200);
    actor.setKi(actor.getKiEspecial());
    std::ostringstream salida;
    auto* anterior = std::cout.rdbuf(salida.rdbuf());
    auto r = aplicarTurno(polimorfico, objetivo, AccionCombate::especial);
    std::cout.rdbuf(anterior);
    assert(r.estado == EstadoTurno::ejecutado && !r.especial_sin_ki);
    assert(actor.getKi() == 0 && objetivo.getHp() == 200 - (actor.getAtaque() * 2 - 8));
    assert(salida.str().find(textoDerivado) != std::string::npos);
}

int main() {
    Leo1 leo1("sintetico"); Leo2 leo2("sintetico");
    Sexitar sexitar("sintetico"); François francois("sintetico");
    comprobarEspecial(leo1, "se mueve a toda velocidad");
    comprobarEspecial(leo2, "libera");
    comprobarEspecial(sexitar, "desata");
    comprobarEspecial(francois, "imparte");
    Personaje objetivo("sintetico", 200, 0, 1, 8);
    std::ostringstream salida;
    auto* anterior = std::cout.rdbuf(salida.rdbuf());
    Personaje& polimorfico = francois;
    aplicarTurno(polimorfico, objetivo, AccionCombate::normal);
    std::cout.rdbuf(anterior);
    assert(salida.str().find("marca un error") != std::string::npos);
    assert(objetivo.getHp() == 182);

    Personaje limite("limite", 10, INT_MAX, 1, 0);
    Personaje rival("rival", 10, 0, 1, 0);
    limite.setKi(INT_MAX - 1);
    aplicarTurno(limite, rival, AccionCombate::defender);
    assert(limite.getKi() == INT_MAX);
    aplicarTurno(limite, rival, AccionCombate::normal);
    assert(limite.getKi() == INT_MAX);
}
