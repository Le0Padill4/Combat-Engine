// Pruebas de aceptación de C3-C4 contra Postgres (PGlite) y el motor C++ (Wasm).
"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { crearEntorno, nuevoUsuario, llamar, uuid } = require("./entorno.js");
const handler = require("../../api/v1.js");
const ranking = require("../../api/_lib/ranking.js");

let pg;
test.before(async () => { pg = await crearEntorno(); });

async function conPerfil(nickname) {
    const u = await nuevoUsuario(pg);
    const r = await llamar(handler, "POST", "perfil", { token: u.token, body: { nickname } });
    assert.equal(r.status, 200, JSON.stringify(r.payload));
    return u;
}

// François (personaje-2) contra Leo1 (personaje-4) solo con ataques normales: gana François.
async function jugarHastaTerminar(u, p1 = "personaje-2", p2 = "personaje-4", accion = "normal") {
    let r = await llamar(handler, "POST", "partidas", { token: u.token, body: { p1, p2, requestKey: uuid() } });
    assert.equal(r.status, 200, JSON.stringify(r.payload));
    let vista = r.payload, ultimo;
    while (!vista.terminada) {
        ultimo = { accion, turnoEsperado: vista.turnoEsperado, requestKey: uuid() };
        r = await llamar(handler, "POST", `partidas/${vista.id}/acciones`, { token: u.token, body: ultimo });
        assert.equal(r.status, 200, JSON.stringify(r.payload));
        vista = r.payload.vista;
    }
    return { final: r.payload, ultimo, id: vista.id };
}

test("registro: nickname válido, único, y la sesión se conserva al recargar", async () => {
    const u = await nuevoUsuario(pg);
    assert.equal((await llamar(handler, "GET", "perfil")).status, 401);
    assert.equal((await llamar(handler, "GET", "perfil", { token: "x.y.z" })).status, 401);
    assert.deepEqual((await llamar(handler, "GET", "perfil", { token: u.token })).payload, { perfil: null });
    for (const malo of ["ab", "con espacio", "x".repeat(21), "admin", "ñandú"]) {
        assert.equal((await llamar(handler, "POST", "perfil", { token: u.token, body: { nickname: malo } })).status, 400, malo);
    }
    assert.equal((await llamar(handler, "POST", "perfil", { token: u.token, body: { nickname: "Dragon_77" } })).status, 200);
    const recarga = await llamar(handler, "GET", "perfil", { token: u.token });
    assert.equal(recarga.payload.perfil.nickname, "Dragon_77");
    const otro = await nuevoUsuario(pg);
    const choque = await llamar(handler, "POST", "perfil", { token: otro.token, body: { nickname: "dragon_77" } });
    assert.equal(choque.status, 409);
    assert.equal((await llamar(handler, "GET", "nickname", { token: otro.token, query: { n: "DRAGON_77" } })).payload.disponible, false);
});

test("escribir el nickname de otro no da acceso a su perfil ni a sus partidas", async () => {
    const duena = await conPerfil("Duena_1");
    const { id } = await jugarHastaTerminar(duena);
    const intruso = await nuevoUsuario(pg);
    await llamar(handler, "POST", "perfil", { token: intruso.token, body: { nickname: "Intruso" } });
    assert.equal((await llamar(handler, "GET", `partidas/${id}`, { token: intruso.token })).status, 404);
    const suyo = await llamar(handler, "GET", "perfil", { token: intruso.token });
    assert.equal(suyo.payload.perfil.nickname, "Intruso");
});

test("ganar suma 3 una sola vez, aunque se repita la solicitud", async () => {
    const u = await conPerfil("Ganador_1");
    const { final, ultimo, id } = await jugarHastaTerminar(u);
    assert.equal(final.vista.ganador, 1);
    assert.equal(final.resultado.puntosObtenidos, 3);
    assert.equal(final.resultado.puntosTotales, 3);
    assert.ok(final.resultado.posicion >= 1);
    const repetida = await llamar(handler, "POST", `partidas/${id}/acciones`, { token: u.token, body: ultimo });
    assert.equal(repetida.status, 200);
    assert.equal(repetida.payload.repetida, true);
    assert.equal(repetida.payload.resultado.puntosObtenidos, null);
    assert.equal(repetida.payload.resultado.puntosTotales, 3);
    const nueva = await llamar(handler, "POST", `partidas/${id}/acciones`,
        { token: u.token, body: { accion: "normal", turnoEsperado: ultimo.turnoEsperado + 1, requestKey: uuid() } });
    assert.equal(nueva.status, 409);
    const perfil = await llamar(handler, "GET", "perfil", { token: u.token });
    assert.equal(perfil.payload.estadisticas.puntos, 3);
    assert.equal(perfil.payload.estadisticas.victorias, 1);
});

test("perder suma 0 y una partida incompleta no genera puntos", async () => {
    const u = await conPerfil("Perdedor_1");
    const { final } = await jugarHastaTerminar(u, "personaje-4", "personaje-2");
    assert.equal(final.vista.ganador, 2);
    assert.equal(final.resultado.puntosObtenidos, 0);
    const v = await conPerfil("Incompleto");
    const r = await llamar(handler, "POST", "partidas", { token: v.token, body: { p1: "personaje-1", p2: "personaje-3", requestKey: uuid() } });
    await llamar(handler, "POST", `partidas/${r.payload.id}/acciones`,
        { token: v.token, body: { accion: "normal", turnoEsperado: 1, requestKey: uuid() } });
    const perfil = await llamar(handler, "GET", "perfil", { token: v.token });
    assert.equal(perfil.payload.estadisticas, null);
    assert.equal(perfil.payload.posicion, null);
});

test("turno desfasado y acciones inválidas se rechazan", async () => {
    const u = await conPerfil("Prudente");
    const r = await llamar(handler, "POST", "partidas", { token: u.token, body: { p1: "personaje-1", p2: "personaje-2", requestKey: uuid() } });
    const id = r.payload.id;
    assert.equal((await llamar(handler, "POST", `partidas/${id}/acciones`, { token: u.token,
        body: { accion: "normal", turnoEsperado: 5, requestKey: uuid() } })).status, 409);
    assert.equal((await llamar(handler, "POST", `partidas/${id}/acciones`, { token: u.token,
        body: { accion: "volar", turnoEsperado: 1, requestKey: uuid() } })).status, 400);
    assert.equal((await llamar(handler, "POST", "partidas", { token: u.token,
        body: { p1: "personaje-1", p2: "personaje-1", requestKey: uuid() } })).status, 400);
});

test("dos usuarios ven el mismo ranking global y Top-K sale del motor", async () => {
    const a = await conPerfil("Alfa_1");
    const b = await conPerfil("Beta_1");
    await jugarHastaTerminar(a);
    await jugarHastaTerminar(b);
    await jugarHastaTerminar(b);
    const original = ranking.motor.topJugadores;
    let llamadas = 0;
    ranking.motor.topJugadores = (k) => { llamadas += 1; return original(k); };
    try {
        const vistaA = await llamar(handler, "GET", "ranking/jugadores", { token: a.token, query: { k: "50" } });
        const vistaB = await llamar(handler, "GET", "ranking/jugadores", { token: b.token, query: { k: "50" } });
        const anonimo = await llamar(handler, "GET", "ranking/jugadores", { query: { k: "50" } });
        const sinMarca = (p) => p.filas.map(({ esTuyo, ...f }) => f);
        assert.deepEqual(sinMarca(vistaA.payload), sinMarca(vistaB.payload));
        assert.deepEqual(sinMarca(vistaA.payload), sinMarca(anonimo.payload));
        assert.equal(llamadas, 3);
        const beta = vistaA.payload.filas.find((f) => f.nickname === "Beta_1");
        assert.equal(beta.puntos, 6);
        assert.equal(beta.porcentajeVictorias, 100);
        assert.ok(vistaB.payload.tuPosicion < vistaA.payload.tuPosicion);
        assert.equal((await llamar(handler, "GET", "ranking/jugadores", { query: { k: "0" } })).status, 400);
    } finally {
        ranking.motor.topJugadores = original;
    }
    const fuente = ["api/_lib/servicio.js", "api/_lib/ranking.js"]
        .map((f) => fs.readFileSync(path.join(__dirname, "../..", f), "utf8")).join("\n");
    assert.doesNotMatch(fuente, /order by\s+\w*\.?points/i);
    const personajes = await llamar(handler, "GET", "ranking/personajes", { query: { k: "4" } });
    assert.equal(personajes.payload.filas[0].personaje, "personaje-2");
});

test("reiniciar el backend reconstruye el mismo ranking desde la base", async () => {
    const antes = {
        j: (await llamar(handler, "GET", "ranking/jugadores", { query: { k: "100" } })).payload.filas,
        p: (await llamar(handler, "GET", "ranking/personajes", { query: { k: "4" } })).payload.filas,
    };
    ranking.motor.reiniciar(50);  // la memoria del motor se pierde
    ranking._olvidar();
    const despues = {
        j: (await llamar(handler, "GET", "ranking/jugadores", { query: { k: "100" } })).payload.filas,
        p: (await llamar(handler, "GET", "ranking/personajes", { query: { k: "4" } })).payload.filas,
    };
    assert.deepEqual(despues, antes);
    // Las proyecciones coinciden con el motor.
    const stats = (await pg.query("select character_id, points::int as points from public.character_stats")).rows;
    for (const fila of despues.p.filter((f) => f.partidas > 0)) assert.equal(stats.find((s) => s.character_id === fila.personaje).points, fila.puntos);
});

test("un usuario no puede escribir estadísticas ni ver partidas ajenas desde la base", async () => {
    const u = await conPerfil("Tramposo");
    await jugarHastaTerminar(u);
    await pg.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${u.id}', false);`);
    try {
        await assert.rejects(pg.query("update public.player_stats set points = 999 where profile_id = $1", [u.id]),
            /permission denied/);
        await assert.rejects(pg.query("insert into public.matches (owner_id, request_key) values ($1, gen_random_uuid())",
            [u.id]), /permission denied/);
        const propias = (await pg.query("select count(*)::int as n from public.matches")).rows[0].n;
        const todas = 1;
        assert.ok(propias >= todas);
        const ajenas = (await pg.query("select count(*)::int as n from public.matches where owner_id <> $1", [u.id])).rows[0].n;
        assert.equal(ajenas, 0);
    } finally {
        await pg.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
    }
});

test("límite de solicitudes por minuto", async () => {
    const u = await conPerfil("Rafaga");
    let ultimo = 0;
    for (let i = 0; i < 95; i++) {
        ultimo = (await llamar(handler, "POST", "partidas", { token: u.token,
            body: { p1: "personaje-1", p2: "personaje-2", requestKey: uuid() } })).status;
        if (ultimo === 429) break;
    }
    assert.equal(ultimo, 429);
});

test("historial personal y partida activa", async () => {
    const u = await conPerfil("Historia");
    await jugarHastaTerminar(u);
    const h = await llamar(handler, "GET", "historial", { token: u.token });
    assert.equal(h.payload.partidas.length, 1);
    assert.equal(h.payload.partidas[0].resultado, "victoria");
    const r = await llamar(handler, "POST", "partidas", { token: u.token, body: { p1: "personaje-3", p2: "personaje-1", requestKey: uuid() } });
    const activa = await llamar(handler, "GET", "partidas/activa", { token: u.token });
    assert.equal(activa.payload.partida.id, r.payload.id);
});
