// API del combate web. Las reglas (daño, Ki, defensa, turnos, ganador) las
// aplica el motor C++ original compilado a WebAssembly (api/_motor). Este
// archivo solo guarda la selección y la lista de acciones, arma la vista y los
// mensajes, y conserva las rutas que usa public/battle.js.
//
// El "impacto pendiente" es solo visual: la acción ya quedó aplicada por el
// motor; /combate/accion devuelve la vista anterior al golpe para que la web
// anime, y /combate/impacto devuelve la vista posterior. No se calcula daño aquí.
"use strict";

const motor = require("./_motor/motor.js");

const COOKIE_NAME = "proyecto_final_game";
const MAX_ACCIONES = 2000;
const ACCION_WEB_A_MOTOR = Object.freeze({
    normal: "normal",
    special: "especial",
    defend: "defender",
    charge: "cargar_ki",
});

let catalogoCache = null;
function catalogo() {
    if (!catalogoCache) {
        catalogoCache = Object.fromEntries(motor.catalogo().map((p) => [p.id, p]));
    }
    return catalogoCache;
}

function createInitialState() {
    return {
        selected: [],
        actions: [],
        revision: 0,
        pendingImpact: false,
        visual: { effect: "entrada", moveName: "", actor: 1, target: 2, messages: [] },
    };
}

function simular(state, acciones = state.actions) {
    return motor.simular(state.selected[0], state.selected[1], acciones);
}

// Daño que haría la acción, calculado por el motor sobre una copia de la partida.
function previsualizar(state, sim, accion) {
    const prueba = simular(state, [...state.actions, accion]);
    const turno = prueba.turnos.at(-1);
    if (!turno || turno.estado !== "ejecutado" || turno.especialSinKi) return null;
    return turno.hpObjetivoAntes - turno.hpObjetivoDespues;
}

function fighterView(state, sim, luchador) {
    const personaje = catalogo()[luchador.id];
    const activo = !sim.terminado && sim.siguienteActor === luchador.slot;
    const especial = activo ? previsualizar(state, sim, "especial") : null;
    return {
        slot: luchador.slot,
        id: luchador.id,
        name: personaje.nombre,
        image: `/assets/personajes/${luchador.id}.png`,
        imageSelect: `/assets/personajes/${luchador.id}.png`,
        imageBattleFront: `/assets/personajes/battle/${luchador.id}-front.png`,
        imageBattleBack: `/assets/personajes/battle/${luchador.id}-back.png`,
        hp: luchador.hp,
        hpMax: luchador.hpMax,
        ki: luchador.ki,
        kiMax: luchador.kiMax,
        // La defensa protege del siguiente golpe del rival; en su propio turno ya no aplica.
        defending: luchador.defiende && sim.siguienteActor !== luchador.slot,
        defeated: luchador.hp <= 0,
        normalAttack: personaje.ataqueNormal,
        normalDamage: activo ? previsualizar(state, sim, "normal") : null,
        specialAttack: personaje.ataqueEspecial,
        specialDamage: especial,
        specialCost: personaje.costoEspecial,
    };
}

function battleView(state, acciones = state.actions) {
    const sim = simular(state, acciones);
    const vista = { ...state, actions: acciones };
    return {
        status: sim.terminado ? "finished" : "battle",
        turn: sim.siguienteActor,
        winner: sim.terminado ? sim.ganador : null,
        chargeAmount: 25,
        revision: state.revision,
        pendingImpact: state.pendingImpact,
        effect: state.visual.effect,
        moveName: state.visual.moveName,
        actor: state.visual.actor,
        target: state.visual.target,
        messages: state.visual.messages,
        players: sim.luchadores.map((l) => fighterView(vista, sim, l)),
    };
}

function selectionView(state) {
    return {
        status: "selecting",
        player: state.selected.length + 1,
        unavailableId: state.selected[0] || null,
    };
}

function nombre(id) {
    return catalogo()[id].nombre;
}

function prepareBattle(state, rematch = false) {
    state.actions = [];
    state.pendingImpact = false;
    state.revision = rematch ? state.revision + 1 : 0;
    const [uno, dos] = state.selected.map(nombre);
    state.visual = {
        effect: "entrada",
        moveName: "",
        actor: 1,
        target: 2,
        messages: rematch
            ? [`¡Revancha: ${uno} contra ${dos}!`, "Vida, KI y estados restaurados.", `¿Qué hará ${uno}?`]
            : [`¡${uno} contra ${dos}!`, `¿Qué hará ${uno}?`],
    };
}

function error(status, message, state) {
    return { status, payload: { status: "error", message }, state };
}

function applySelection(state, characterId) {
    if (!catalogo()[characterId] || state.selected.length >= 2 || state.selected.includes(characterId)) {
        return error(400, "Selección no válida", state);
    }
    state.selected.push(characterId);
    if (state.selected.length === 1) {
        return { status: 200, payload: { status: "next", nextPlayer: 2, unavailableId: characterId }, state };
    }
    prepareBattle(state);
    return { status: 200, payload: battleView(state), state };
}

function applyAction(state, action) {
    if (state.selected.length !== 2) return error(409, "Completa primero la selección", state);
    if (state.pendingImpact) return error(409, "Hay un impacto pendiente", state);
    const accion = ACCION_WEB_A_MOTOR[action];
    if (!accion) return error(400, "Acción no válida", state);
    const antes = simular(state);
    if (antes.terminado) return error(409, "La batalla ya terminó", state);
    if (state.actions.length >= MAX_ACCIONES) return error(409, "La batalla es demasiado larga", state);

    const actorSlot = antes.siguienteActor;
    const actorId = state.selected[actorSlot - 1];
    const objetivoSlot = 3 - actorSlot;
    const personaje = catalogo()[actorId];
    const despues = simular(state, [...state.actions, accion]);
    const turno = despues.turnos.at(-1);

    if (turno.estado === "ki_maximo") {
        state.visual = { effect: "ki-maximo", moveName: "", actor: actorSlot, target: actorSlot,
            messages: [`El KI de ${personaje.nombre} ya está al máximo.`, `¿Qué hará ${personaje.nombre}?`] };
        state.revision += 1;
        return { status: 200, payload: battleView(state), state };
    }
    if (turno.estado !== "ejecutado") return error(409, "Acción rechazada por el motor", state);

    const accionesPrevias = state.actions;
    state.actions = [...state.actions, accion];
    state.revision += 1;
    const siguiente = nombre(state.selected[despues.siguienteActor - 1]);

    if (accion === "normal" || (accion === "especial" && !turno.especialSinKi)) {
        const especial = accion === "especial";
        const golpe = especial ? personaje.ataqueEspecial : personaje.ataqueNormal;
        state.pendingImpact = true;
        state.visual = { effect: especial ? "especial" : "normal", moveName: golpe, actor: actorSlot,
            target: objetivoSlot, messages: [`${personaje.nombre} utilizó ${golpe}.`] };
        // Vista anterior al golpe: la web anima y luego pide /combate/impacto.
        return { status: 200, payload: battleView(state, accionesPrevias), state };
    }
    if (accion === "especial") {
        state.visual = { effect: "sin-ki", moveName: "", actor: actorSlot, target: objetivoSlot, messages: [
            `No tienes suficiente KI para ${personaje.ataqueEspecial}.`,
            `${personaje.nombre} pierde el turno.`, `¿Qué hará ${siguiente}?`] };
    } else if (accion === "defender") {
        state.visual = { effect: "defensa", moveName: "Defender", actor: actorSlot, target: actorSlot, messages: [
            `${personaje.nombre} se está defendiendo.`,
            `El próximo golpe contra ${personaje.nombre} hará menos daño.`, `¿Qué hará ${siguiente}?`] };
    } else {
        const recuperado = turno.kiDespues - turno.kiAntes;
        state.visual = { effect: "carga-ki", moveName: "Cargar KI", actor: actorSlot, target: actorSlot, messages: [
            `${personaje.nombre} concentró su energía.`,
            `${personaje.nombre} recuperó ${recuperado} puntos de KI.`, `¿Qué hará ${siguiente}?`] };
    }
    return { status: 200, payload: battleView(state), state };
}

function applyImpact(state) {
    if (state.selected.length !== 2 || !state.pendingImpact || !state.actions.length) {
        return error(409, "No hay un impacto válido pendiente", state);
    }
    const sim = simular(state);
    const turno = sim.turnos.at(-1);
    const actorId = state.selected[turno.actor - 1];
    const objetivoId = state.selected[2 - turno.actor];
    const dano = turno.hpObjetivoAntes - turno.hpObjetivoDespues;
    const especial = turno.accion === "especial";
    state.pendingImpact = false;
    state.revision += 1;
    state.visual.messages = [
        `${especial ? "¡Impacto especial! " : "¡Impacto! "}${nombre(objetivoId)} recibió ${dano} puntos de daño.`,
    ];
    if (sim.terminado) {
        state.visual.messages.push(sim.ganador === "empate" ? "¡Empate!" : `¡${nombre(actorId)} ha ganado la batalla!`);
    } else {
        state.visual.messages.push(`¿Qué hará ${nombre(state.selected[sim.siguienteActor - 1])}?`);
    }
    return { status: 200, payload: battleView(state), state };
}

function handleGameRequest(method, route, state, body = {}) {
    if (method === "GET" && (route === "estado" || route === "combate/estado")) {
        const payload = state.selected.length < 2 ? selectionView(state)
            : state.pendingImpact ? battleView(state, state.actions.slice(0, -1)) : battleView(state);
        return { status: 200, payload, state };
    }
    if (method === "POST" && route === "seleccion") return applySelection(state, body.characterId);
    if (method === "POST" && route === "combate/accion") return applyAction(state, body.action);
    if (method === "POST" && route === "combate/impacto") return applyImpact(state);
    if (method === "POST" && route === "combate/reiniciar") {
        if (state.selected.length !== 2) return error(409, "No hay una batalla para reiniciar", state);
        prepareBattle(state, true);
        return { status: 200, payload: battleView(state), state };
    }
    if (method === "POST" && route === "seleccion/reiniciar") {
        const resetState = createInitialState();
        return { status: 200, payload: selectionView(resetState), state: resetState };
    }
    return error(404, "Ruta no encontrada", state);
}

function encodeState(state) {
    return Buffer.from(JSON.stringify(state), "utf8").toString("base64url");
}

function estadoValido(state) {
    const ids = Object.keys(catalogo());
    return state && Array.isArray(state.selected) && state.selected.length <= 2 &&
        state.selected.every((id) => ids.includes(id)) && new Set(state.selected).size === state.selected.length &&
        Array.isArray(state.actions) && state.actions.length <= MAX_ACCIONES &&
        state.actions.every((a) => Object.values(ACCION_WEB_A_MOTOR).includes(a)) &&
        (state.selected.length === 2 || state.actions.length === 0) &&
        Number.isInteger(state.revision) && typeof state.pendingImpact === "boolean" &&
        state.visual && typeof state.visual === "object" && Array.isArray(state.visual.messages);
}

function decodeState(cookieHeader = "") {
    const cookies = Object.fromEntries(cookieHeader.split(";").map((entry) => {
        const separator = entry.indexOf("=");
        if (separator < 0) return [entry.trim(), ""];
        return [entry.slice(0, separator).trim(), entry.slice(separator + 1)];
    }));
    if (!cookies[COOKIE_NAME]) return createInitialState();
    try {
        const state = JSON.parse(Buffer.from(cookies[COOKIE_NAME], "base64url").toString("utf8"));
        return estadoValido(state) ? state : createInitialState();
    } catch {
        return createInitialState();
    }
}

function requestBody(req) {
    if (req.body && typeof req.body === "object") return req.body;
    return Object.fromEntries(new URLSearchParams(typeof req.body === "string" ? req.body : ""));
}

module.exports = function handler(req, res) {
    const route = String(req.query?.route || "").replace(/^\/+|\/+$/g, "");
    const state = decodeState(req.headers.cookie);
    let result;
    try {
        result = handleGameRequest(req.method, route, state, requestBody(req));
    } catch (e) {
        result = error(500, "El motor no pudo procesar la solicitud", state);
        console.error(e);
    }
    const cookie = `${COOKIE_NAME}=${encodeState(result.state)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400; Secure`;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Set-Cookie", cookie);
    res.status(result.status).json(result.payload);
};

module.exports.createInitialState = createInitialState;
module.exports.handleGameRequest = handleGameRequest;
module.exports.encodeState = encodeState;
module.exports.decodeState = decodeState;
