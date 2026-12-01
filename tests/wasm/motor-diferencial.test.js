// Diferencial: el motor compilado a WebAssembly responde exactamente igual que
// el mismo código C++ compilado nativo (wasm/motor_api.cpp con -DMOTOR_CLI).
// Requiere MOTOR_CLI=<ruta al binario nativo>. Las secuencias son sintéticas.
"use strict";
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const test = require("node:test");
const motor = require("../../api/_motor/motor.js");

const IDS = ["personaje-1", "personaje-2", "personaje-3", "personaje-4"];
const ACCIONES = ["normal", "especial", "defender", "cargar_ki"];

function generador(semilla) {
    let s = semilla >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

function peticiones(n, semilla) {
    const r = generador(semilla);
    const out = ["reiniciar\t20", "catalogo"];
    for (let i = 0; i < n; i++) {
        const a = IDS[Math.floor(r() * 4)];
        let b = IDS[Math.floor(r() * 4)];
        if (b === a) b = IDS[(IDS.indexOf(a) + 1) % 4];
        const largo = Math.floor(r() * 60);
        const acciones = Array.from({ length: largo }, () => ACCIONES[Math.floor(r() * 4)]);
        const lista = acciones.length ? acciones.join(",") : "-";
        out.push(["simular", a, b, lista].join("\t"));
        const jugadorA = r() < 0.7 ? `jugador-${Math.floor(r() * 6)}` : "-";
        const jugadorB = r() < 0.3 ? `jugador-${Math.floor(r() * 6)}` : "-";
        const clave = r() < 0.1 && i > 0 ? i : i + 1; // algunas claves repetidas
        out.push(["registrar", clave, a, b, lista, jugadorA, jugadorB].join("\t"));
        if (i % 10 === 0) {
            out.push("top_personajes\t4", "top_jugadores\t5", "historial\t10", "jugador\tjugador-1",
                "personaje\tpersonaje-2", "verificar");
        }
    }
    out.push("registrar\t0\tpersonaje-1\tpersonaje-2\tnormal\t-\t-", "simular\tpersonaje-1\tpersonaje-1\t-",
        "simular\tpersonaje-1\tpersonaje-2\tvolar", "nada", "top_personajes\tx");
    return out;
}

test("Wasm y nativo dan las mismas respuestas", { skip: !process.env.MOTOR_CLI && "define MOTOR_CLI" }, () => {
    const lineas = peticiones(400, 20261201);
    const nativo = spawnSync(process.env.MOTOR_CLI, { input: lineas.join("\n") + "\n", encoding: "utf8",
        maxBuffer: 64 * 1024 * 1024 });
    assert.equal(nativo.status, 0);
    const respuestasNativas = nativo.stdout.split(".\n");
    for (let i = 0; i < lineas.length; i++) {
        assert.equal(motor._llamarCruda(lineas[i]), respuestasNativas[i], `petición ${i}: ${lineas[i]}`);
    }
});

test("un combate terminado suma 3 una sola vez y Top-K sale del AVL", () => {
    motor.reiniciar(10);
    // Sexitar (personaje-1) contra Leo2 (personaje-3) solo con ataques normales hasta terminar.
    const acciones = [];
    let s = motor.simular("personaje-1", "personaje-3", acciones);
    while (!s.terminado) { acciones.push("normal"); s = motor.simular("personaje-1", "personaje-3", acciones); }
    const r1 = motor.registrar({ clave: 7, p1: "personaje-1", p2: "personaje-3", acciones, jugadorA: "uuid-a" });
    assert.equal(r1.estado, "registrado");
    const r2 = motor.registrar({ clave: 7, p1: "personaje-1", p2: "personaje-3", acciones, jugadorA: "uuid-a" });
    assert.equal(r2.estado, "clave_duplicada");
    assert.equal(r2.jugadores[0].estado, "duplicada");
    const ganador = r1.ganador === 1 ? "personaje-1" : "personaje-3";
    assert.equal(motor.topPersonajes(1)[0].id, ganador);
    assert.equal(motor.topPersonajes(4).find((f) => f.id === ganador).puntos, 3);
    const jugador = motor.jugador("uuid-a");
    assert.equal(jugador.puntos, r1.ganador === 1 ? 3 : 0);
    assert.equal(jugador.combates, 1);
    assert.ok(motor.verificar());
});

test("una partida incompleta no suma puntos", () => {
    motor.reiniciar(10);
    assert.throws(() => motor.registrar({ clave: 1, p1: "personaje-1", p2: "personaje-2", acciones: ["normal"],
        jugadorA: "uuid-b" }), (e) => e.code === "incompleto");
    assert.equal(motor.jugador("uuid-b"), null);
    assert.ok(motor.topPersonajes(4).every((f) => f.puntos === 0));
});

test("reconstruir desde la lista de combates da el mismo ranking", () => {
    motor.reiniciar(10);
    const combates = [];
    for (let i = 1; i <= 6; i++) {
        const p1 = IDS[i % 4], p2 = IDS[(i + 1) % 4];
        const acciones = [];
        let s = motor.simular(p1, p2, acciones);
        while (!s.terminado) { acciones.push(acciones.length % 3 === 2 && i % 2 ? "especial" : "normal"); s = motor.simular(p1, p2, acciones); }
        combates.push({ clave: i, p1, p2, acciones, jugadorA: `u${i % 3}` });
        motor.registrar(combates.at(-1));
    }
    const antes = { p: motor.topPersonajes(4), j: motor.topJugadores(5) };
    motor.reiniciar(10); // simula un reinicio del backend
    for (const c of combates) motor.registrar(c);
    assert.deepEqual({ p: motor.topPersonajes(4), j: motor.topJugadores(5) }, antes);
});

test("peticiones inválidas no detienen el motor", () => {
    assert.equal(motor._llamarCruda("registrar\t0\tpersonaje-1\tpersonaje-2\t-\t-\t-"), "error\tclave_invalida\n");
    assert.equal(motor._llamarCruda("nada"), "error\tpeticion_invalida\n");
    assert.throws(() => motor._llamarCruda("a\nb"));
    assert.ok(motor.estaVivo());
});
