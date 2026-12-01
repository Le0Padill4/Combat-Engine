// Carga el motor C++ (WebAssembly/WASI) y expone el protocolo de wasm/motor_api.cpp.
// Una instancia por proceso; si el motor se detiene (trap), se descarta y la
// siguiente llamada crea otra (el llamador reconstruye el estado desde la base).
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { WASI } = require("node:wasi");

const WASM_PATH = path.join(__dirname, "motor.wasm");
let modulo = null;
let instancia = null;

function crearInstancia() {
    if (!modulo) modulo = new WebAssembly.Module(fs.readFileSync(WASM_PATH));
    const wasi = new WASI({ version: "preview1", args: [], env: {}, returnOnExit: true });
    const inst = new WebAssembly.Instance(modulo, wasi.getImportObject());
    wasi.initialize(inst);
    return inst;
}

function llamarCruda(linea) {
    if (typeof linea !== "string" || linea.includes("\n")) throw new TypeError("petición inválida");
    if (!instancia) instancia = crearInstancia();
    const { motor_entrada, motor_llamar, motor_salida, memory } = instancia.exports;
    const bytes = Buffer.from(linea, "utf8");
    try {
        const ptr = motor_entrada(bytes.length);
        new Uint8Array(memory.buffer, ptr, bytes.length).set(bytes);
        const n = motor_llamar();
        const out = motor_salida();
        return Buffer.from(new Uint8Array(memory.buffer, out, n)).toString("utf8");
    } catch (error) {
        instancia = null; // el estado en memoria se perdió
        const e = new Error(`motor detenido: ${error.message}`);
        e.code = "MOTOR_TRAP";
        throw e;
    }
}

function filas(texto) {
    return texto.split("\n").filter(Boolean).map((l) => l.split("\t"));
}

function llamar(...campos) {
    const r = filas(llamarCruda(campos.join("\t")));
    if (!r.length || r[0][0] !== "ok") {
        const e = new Error(r[0]?.[1] || "respuesta_vacia");
        e.code = r[0]?.[1] || "respuesta_vacia";
        throw e;
    }
    return r;
}

const num = (v) => Number(v);
const stats = (f) => ({ posicion: num(f[1]), id: f[2], puntos: num(f[3]), combates: num(f[4]),
    victorias: num(f[5]), derrotas: num(f[6]), empates: num(f[7]), turnos: num(f[8]) });

const motor = {
    estaVivo: () => instancia !== null,
    reiniciar(capacidad = 50) { instancia = null; llamar("reiniciar", capacidad); },
    catalogo() {
        return llamar("catalogo").slice(1).map((f) => ({ id: f[1], nombre: f[2], hpMax: num(f[3]), kiMax: num(f[4]),
            ataque: num(f[5]), defensa: num(f[6]), ataqueNormal: f[7], ataqueEspecial: f[8], costoEspecial: num(f[9]) }));
    },
    simular(p1, p2, acciones) {
        const r = llamar("simular", p1, p2, acciones.length ? acciones.join(",") : "-");
        const turnos = r.filter((f) => f[0] === "turno").map((f) => ({ n: num(f[1]), actor: num(f[2]), accion: f[3],
            estado: f[4], hpObjetivoAntes: num(f[5]), hpObjetivoDespues: num(f[6]), kiAntes: num(f[7]),
            kiDespues: num(f[8]), especialSinKi: f[9] === "1" }));
        const luchadores = r.filter((f) => f[0] === "luchador").map((f) => ({ slot: num(f[1]), id: f[2], hp: num(f[3]),
            hpMax: num(f[4]), ki: num(f[5]), kiMax: num(f[6]), defiende: f[7] === "1" }));
        const fin = r.find((f) => f[0] === "fin");
        return { turnos, luchadores, terminado: fin[1] === "1",
            ganador: fin[2] === "-" ? null : fin[2] === "empate" ? "empate" : num(fin[2]),
            turnosEjecutados: num(fin[3]), siguienteActor: num(fin[4]) };
    },
    registrar({ clave, p1, p2, acciones, jugadorA = null, jugadorB = null }) {
        const r = llamar("registrar", clave, p1, p2, acciones.length ? acciones.join(",") : "-",
            jugadorA || "-", jugadorB || "-");
        const [, estado, idCombate, ganador, turnos] = r[0];
        return { estado, idCombate: num(idCombate), ganador: ganador === "empate" ? "empate" : num(ganador),
            turnos: num(turnos), jugadores: r.slice(1).map((f) => ({ id: f[1], estado: f[2] })) };
    },
    topPersonajes: (k) => llamar("top_personajes", k).slice(1).map(stats),
    topJugadores: (k) => llamar("top_jugadores", k).slice(1).map(stats),
    personaje(id) { try { return stats(llamar("personaje", id)[1]); } catch (e) { if (e.code === "no_encontrado") return null; throw e; } },
    jugador(id) { try { return stats(llamar("jugador", id)[1]); } catch (e) { if (e.code === "no_encontrado") return null; throw e; } },
    historial: (n) => llamar("historial", n).slice(1).map((f) => ({ idCombate: num(f[1]), a: f[2], b: f[3],
        ganador: f[4], turnos: num(f[5]), clave: f[6] })),
    verificar: () => llamar("verificar")[0][1] === "1",
    _llamarCruda: llamarCruda,
};

module.exports = motor;
