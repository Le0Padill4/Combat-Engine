#ifndef COMBAT_TURNO_H
#define COMBAT_TURNO_H

#include "personaje.h"

// cargar_ki es una extensión posterior a la entrega (acción "Cargar KI" de la
// web): +kCargaKi de Ki, consume turno, quita la defensa. Valor explícito 10
// para no reutilizar el 3, que las pruebas originales usan como acción inválida.
enum class AccionCombate { normal, especial, defender, cargar_ki = 10 };
enum class EstadoTurno { ejecutado, combate_terminado, accion_invalida, mismo_personaje, ki_maximo };

constexpr int kCargaKi = 25;

struct ResultadoTurno {
    EstadoTurno estado;
    int hp_objetivo_antes;
    int hp_objetivo_despues;
    int ki_actor_antes;
    int ki_actor_despues;
    bool especial_sin_ki;
};

// No controla alternancia: el llamador decide quién actúa.
ResultadoTurno aplicarTurno(Personaje& actor, Personaje& objetivo, AccionCombate accion);

#endif
