// C2: la API web delega todas las reglas en el motor C++ (Wasm).
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const { createInitialState, handleGameRequest } = require("../api/game");

function ok(method, route, state, body) {
    const r = handleGameRequest(method, route, state, body);
    assert.equal(r.status, 200, r.payload.message);
    return r;
}

function partida(p1, p2) {
    let s = ok("POST", "seleccion", createInitialState(), { characterId: p1 }).state;
    return ok("POST", "seleccion", s, { characterId: p2 });
}

test("api/game.js no contiene fórmulas de daño ni de Ki", () => {
    const fuente = fs.readFileSync(path.join(__dirname, "../api/game.js"), "utf8");
    assert.doesNotMatch(fuente, /attack \* 2|defense \/ 2|Math\.trunc|clamp\(/);
    assert.doesNotMatch(fuente, /hpMax:\s*\d|attack:\s*\d/);
});

test("un especial sin KI consume el turno (regla C++)", () => {
    let { state, payload } = partida("personaje-1", "personaje-2");
    assert.equal(payload.players[0].ki, 0);
    ({ state, payload } = ok("POST", "combate/accion", state, { action: "special" }));
    assert.equal(payload.effect, "sin-ki");
    assert.equal(payload.pendingImpact, false);
    assert.equal(payload.turn, 2);
    assert.equal(payload.players[1].hp, 150);
});

test("cargar KI con el KI al máximo no consume turno", () => {
    let { state } = partida("personaje-4", "personaje-3");
    // Leo1 (kiMax 110) carga hasta el máximo; Leo2 se defiende entre medio.
    for (let i = 0; i < 5; i++) {
        state = ok("POST", "combate/accion", state, { action: "charge" }).state;
        state = ok("POST", "combate/accion", state, { action: "defend" }).state;
    }
    const r = ok("POST", "combate/accion", state, { action: "charge" });
    assert.equal(r.payload.effect, "ki-maximo");
    assert.equal(r.payload.turn, 1);
    assert.equal(r.state.actions.length, state.actions.length);
});

test("la vista previa de daño coincide con el golpe real", () => {
    let { state, payload } = partida("personaje-2", "personaje-3");
    const previsto = payload.players[0].normalDamage;
    let r = ok("POST", "combate/accion", state, { action: "normal" });
    assert.equal(r.payload.players[1].hp, 95);       // antes del impacto (solo visual)
    r = ok("POST", "combate/impacto", r.state);
    assert.equal(95 - r.payload.players[1].hp, previsto);
    assert.equal(payload.players[1].normalDamage, null); // solo el jugador activo tiene vista previa
});

test("la partida jugada por la API termina igual que el motor nativo", { skip: !process.env.MOTOR_CLI && "define MOTOR_CLI" }, () => {
    const acciones = ["normal", "special", "defend", "charge"];
    let semilla = 7;
    const azar = () => { semilla = (semilla * 1103515245 + 12345) % 2 ** 31; return semilla / 2 ** 31; };
    for (let juego = 0; juego < 40; juego++) {
        const ids = ["personaje-1", "personaje-2", "personaje-3", "personaje-4"];
        const p1 = ids[juego % 4], p2 = ids[(juego + 1 + (juego >> 2) % 3) % 4];
        let { state, payload } = partida(p1, p2);
        let guardas = 0;
        while (payload.status === "battle" && guardas++ < 500) {
            const r = handleGameRequest("POST", "combate/accion", state, { action: acciones[Math.floor(azar() * 4)] });
            if (r.status !== 200) continue;
            ({ state, payload } = r);
            if (payload.pendingImpact) ({ state, payload } = ok("POST", "combate/impacto", state));
        }
        const linea = ["simular", p1, p2, state.actions.length ? state.actions.join(",") : "-"].join("\t");
        const nativo = spawnSync(process.env.MOTOR_CLI, { input: linea + "\n", encoding: "utf8" }).stdout;
        const luchadores = nativo.split("\n").filter((l) => l.startsWith("luchador")).map((l) => l.split("\t"));
        for (let i = 0; i < 2; i++) {
            assert.equal(payload.players[i].hp, Number(luchadores[i][3]), `juego ${juego} hp ${i}`);
            assert.equal(payload.players[i].ki, Number(luchadores[i][5]), `juego ${juego} ki ${i}`);
        }
    }
});
