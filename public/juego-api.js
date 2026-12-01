// Transporte del combate. Dos modos con la misma interfaz para app.js/battle.js:
//  - local: rutas /api/* con cookie (sin cuenta ni ranking), como antes;
//  - cuenta: /api/v1 con sesión; la partida se guarda y suma al ranking.
// En ambos modos las reglas las aplica el motor C++ en el servidor; aquí solo se
// arma la vista (mensajes, animación) a partir de lo que el servidor devuelve.
"use strict";

(function () {
    const IMAGENES = (id) => ({
        image: `/assets/personajes/${id}.png`,
        imageSelect: `/assets/personajes/${id}.png`,
        imageBattleFront: `/assets/personajes/battle/${id}-front.png`,
        imageBattleBack: `/assets/personajes/battle/${id}-back.png`,
    });
    const WEB_A_MOTOR = { normal: "normal", special: "especial", defend: "defender", charge: "cargar_ki" };

    async function pedir(url, opciones = {}) {
        const respuesta = await fetch(url, { cache: "no-store", ...opciones });
        const datos = await respuesta.json().catch(() => ({}));
        if (!respuesta.ok) {
            const error = new Error(datos.message || datos.error || "No se pudo completar la acción");
            error.status = respuesta.status;
            error.codigo = datos.codigo;
            throw error;
        }
        return datos;
    }

    const formulario = (campos) => ({
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams(campos).toString(),
    });

    const ApiLocal = {
        modo: "local",
        estado: () => pedir("/api/estado"),
        seleccionar: (id) => pedir("/api/seleccion", formulario({ characterId: id })),
        accion: (accion) => pedir("/api/combate/accion", formulario({ action: accion })),
        impacto: () => pedir("/api/combate/impacto", { method: "POST" }),
        reiniciar: () => pedir("/api/combate/reiniciar", { method: "POST" }),
        volverSeleccion: () => pedir("/api/seleccion/reiniciar", { method: "POST" }),
    };

    // ------------------------------------------------------------- modo cuenta

    function vistaBatalla(v, visual, revision, pendiente = false) {
        const terminada = v.terminada;
        const turno = terminada ? (v.ultimoTurno ? v.ultimoTurno.actor : 1) : v.siguienteActor;
        return {
            status: terminada ? "finished" : "battle",
            turn: turno,
            winner: terminada ? v.ganador : null,
            chargeAmount: 25,
            revision,
            pendingImpact: pendiente,
            effect: visual.effect,
            moveName: visual.moveName || "",
            actor: visual.actor,
            target: visual.target,
            messages: visual.messages,
            players: v.luchadores.map((l) => ({
                slot: l.slot,
                id: l.personaje,
                name: l.nombre,
                jugador: l.jugador,
                ...IMAGENES(l.personaje),
                hp: l.hp, hpMax: l.hpMax, ki: l.ki, kiMax: l.kiMax,
                defending: l.defiende,
                defeated: l.hp <= 0,
                normalAttack: l.ataqueNormal,
                normalDamage: l.danoNormal,
                specialAttack: l.ataqueEspecial,
                specialDamage: l.danoEspecial,
                specialCost: l.costoEspecial,
            })),
        };
    }

    function crearApiCuenta(sesion) {
        let vista = null;
        let posterior = null;
        let elegidos = [];
        let revision = 0;

        const api = (ruta, opciones = {}) => sesion.pedir(`/api/v1/${ruta}`, opciones);
        const json = (cuerpo) => ({ method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify(cuerpo) });
        const nombre = (slot) => vista.luchadores[slot - 1].nombre;
        const siguiente = (v) => (v.terminada ? null : v.luchadores[v.siguienteActor - 1].nombre);

        function intro(v, revancha) {
            const [a, b] = v.luchadores.map((l) => l.nombre);
            const mensajes = revancha
                ? [`¡Revancha: ${a} contra ${b}!`, "Vida, KI y estados restaurados.", `¿Qué hará ${siguiente(v)}?`]
                : [`¡${a} contra ${b}!`, `¿Qué hará ${siguiente(v)}?`];
            return vistaBatalla(v, { effect: "entrada", actor: 1, target: 2, messages: mensajes }, revision);
        }

        async function nuevaPartida(revancha = false) {
            const [p1, p2] = elegidos;
            vista = await api("partidas", json({ p1, p2, requestKey: crypto.randomUUID() }));
            revision += 1;
            return intro(vista, revancha);
        }

        async function enviar(cuerpo) {
            try {
                return await api(`partidas/${vista.id}/acciones`, json(cuerpo));
            } catch (error) {
                // Un fallo de red se reintenta una vez con la misma clave: no puede duplicarse.
                if (error.status) throw error;
                return api(`partidas/${vista.id}/acciones`, json(cuerpo));
            }
        }

        return {
            modo: "cuenta",
            async estado() {
                const r = await api("partidas/activa");
                if (!r.partida) return { status: "selecting", player: 1, unavailableId: null };
                vista = r.partida;
                elegidos = vista.luchadores.map((l) => l.personaje);
                revision += 1;
                return intro(vista, false);
            },
            async seleccionar(id) {
                if (elegidos.length >= 2) elegidos = [];
                if (elegidos.includes(id)) throw new Error("Selección no válida");
                elegidos.push(id);
                if (elegidos.length === 1) return { status: "next", nextPlayer: 2, unavailableId: id };
                return nuevaPartida(false);
            },
            async accion(accionWeb) {
                const accion = WEB_A_MOTOR[accionWeb];
                if (!accion || !vista) throw new Error("Acción no válida");
                const previa = vista;
                const actor = previa.siguienteActor;
                const objetivo = 3 - actor;
                const r = await enviar({ accion, turnoEsperado: previa.turnoEsperado, requestKey: crypto.randomUUID() });
                revision += 1;
                if (r.aviso === "ki_maximo") {
                    return vistaBatalla(previa, { effect: "ki-maximo", actor, target: actor,
                        messages: [`El KI de ${nombre(actor)} ya está al máximo.`, `¿Qué hará ${nombre(actor)}?`] }, revision);
                }
                vista = r.vista;
                const t = vista.ultimoTurno;
                const quien = previa.luchadores[actor - 1];
                if (t.accion === "normal" || (t.accion === "especial" && !t.especialSinKi)) {
                    const especial = t.accion === "especial";
                    const golpe = especial ? quien.ataqueEspecial : quien.ataqueNormal;
                    const dano = t.hpObjetivoAntes - t.hpObjetivoDespues;
                    const cierre = vista.terminada
                        ? (vista.ganador === "empate" ? "¡Empate!" : `¡${quien.nombre} ha ganado la batalla!`)
                        : `¿Qué hará ${siguiente(vista)}?`;
                    posterior = vistaBatalla(vista, { effect: especial ? "especial" : "normal", moveName: golpe,
                        actor, target: objetivo, messages: [
                            `${especial ? "¡Impacto especial! " : "¡Impacto! "}${nombre(objetivo)} recibió ${dano} puntos de daño.`,
                            cierre] }, revision);
                    posterior.cuentaResultado = r.resultado || null;
                    return vistaBatalla(previa, { effect: especial ? "especial" : "normal", moveName: golpe, actor,
                        target: objetivo, messages: [`${quien.nombre} utilizó ${golpe}.`] }, revision, true);
                }
                let visual;
                if (t.accion === "especial") {
                    visual = { effect: "sin-ki", actor, target: objetivo, messages: [
                        `No tienes suficiente KI para ${quien.ataqueEspecial}.`, `${quien.nombre} pierde el turno.`,
                        `¿Qué hará ${siguiente(vista)}?`] };
                } else if (t.accion === "defender") {
                    visual = { effect: "defensa", moveName: "Defender", actor, target: actor, messages: [
                        `${quien.nombre} se está defendiendo.`, `El próximo golpe contra ${quien.nombre} hará menos daño.`,
                        `¿Qué hará ${siguiente(vista)}?`] };
                } else {
                    visual = { effect: "carga-ki", moveName: "Cargar KI", actor, target: actor, messages: [
                        `${quien.nombre} concentró su energía.`,
                        `${quien.nombre} recuperó ${t.kiDespues - t.kiAntes} puntos de KI.`, `¿Qué hará ${siguiente(vista)}?`] };
                }
                const salida = vistaBatalla(vista, visual, revision);
                salida.cuentaResultado = r.resultado || null;
                return salida;
            },
            async impacto() {
                if (!posterior) throw new Error("No hay un impacto pendiente");
                const r = posterior;
                posterior = null;
                return r;
            },
            reiniciar: () => nuevaPartida(true),
            async volverSeleccion() {
                elegidos = [];
                vista = null;
                return { status: "selecting", player: 1, unavailableId: null };
            },
        };
    }

    window.GameApi = {
        actual: ApiLocal,
        local: ApiLocal,
        usarCuenta(sesion) { this.actual = crearApiCuenta(sesion); return this.actual; },
        usarLocal() { this.actual = ApiLocal; return this.actual; },
    };
})();
