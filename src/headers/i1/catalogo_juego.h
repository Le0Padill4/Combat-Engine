#ifndef COMBAT_I1_CATALOGO_JUEGO_H
#define COMBAT_I1_CATALOGO_JUEGO_H

#include "registro_personajes.h"
#include "Sexitar.h"
#include "leo1.h"
#include "leo2.h"
#if __has_include("Francois.h")
#include "Francois.h"
#else
#include "François.h"
#endif
#include <array>
#include <memory>
#include <stdexcept>

namespace combat::i1 {
// The existing CLI/selection mapping is the source of these four identities.
// Each call returns an owned concrete instance; no base-class reconstruction.
class CatalogoJuego {
    RegistroPersonajesHash registro_;
    static std::unique_ptr<Personaje> construir(const std::string& id) {
        if (id=="personaje-1") return std::make_unique<Sexitar>("Sexitar");
        if (id=="personaje-2") return std::make_unique<François>("François");
        if (id=="personaje-3") return std::make_unique<Leo2>("Leo2");
        if (id=="personaje-4") return std::make_unique<Leo1>("Leo1");
        throw std::invalid_argument("ID not present in the existing game catalog");
    }
public:
    static std::array<std::string,4> ids() {
        return {{"personaje-1","personaje-2","personaje-3","personaje-4"}};
    }
    CatalogoJuego() {
        for (const auto& id:ids()) {
            auto p=construir(id);
            if (registro_.registrar_personaje(perfil_desde_personaje(id,*p))!=ResultadoRegistro::registrado)
                throw std::logic_error("Inconsistent built-in catalog");
        }
    }
    const RegistroPersonajesHash& registro() const { return registro_; }
    std::unique_ptr<Personaje> crear(const std::string& id) const {
        const auto expected=registro_.buscar_personaje(id);
        if (!expected) throw std::invalid_argument("Unknown game character ID");
        auto p=construir(id);
        if (perfil_desde_personaje(id,*p)!=*expected)
            throw std::logic_error("Factory and registered definition disagree");
        return p;
    }
};
}  // namespace combat::i1
#endif
