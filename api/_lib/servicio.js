// Casos de uso del modo online-local: perfiles, partidas, acciones y rankings.
// El servidor decide el resultado con el motor C++; el cliente solo envía la
// acción elegida, el turno que espera y una clave de idempotencia.
"use strict";

const { httpError } = require("./errores.js");
const ranking = require("./ranking.js");

const { motor } = ranking;
const NICK = /^[A-Za-z0-9_]{3,20}$/;
const RESERVADOS = new Set(["admin", "administrador", "invitado", "sistema", "root", "soporte", "moderador"]);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACCIONES = new Set(["normal", "especial", "defender", "cargar_ki"]);
const LIMITE_POR_MINUTO = 90;
const MAX_K = 100;

let catalogoCache = null;
function catalogo() {
    if (!catalogoCache) catalogoCache = Object.fromEntries(motor.catalogo().map((p) => [p.id, p]));
    return catalogoCache;
}

function validarNickname(nickname) {
    const n = String(nickname ?? "").trim();
    if (!NICK.test(n)) {
        throw httpError(400, "El nickname debe tener de 3 a 20 letras, números o guion bajo", "nickname_invalido");
    }
    if (RESERVADOS.has(n.toLowerCase())) throw httpError(400, "Ese nickname está reservado", "nickname_reservado");
    return n;
}

function validarUuid(valor, nombre) {
    if (!UUID.test(String(valor ?? ""))) throw httpError(400, `${nombre} inválido`, "clave_invalida");
    return String(valor).toLowerCase();
}

function validarK(k, porDefecto = 10) {
    const n = k === undefined || k === "" ? porDefecto : Number(k);
    if (!Number.isInteger(n) || n < 1 || n > MAX_K) throw httpError(400, `K debe estar entre 1 y ${MAX_K}`, "k_invalido");
    return n;
}

async function limitar(q, uid) {
    const r = await q(`insert into public.rate_limits (profile_id, bucket, hits)
                       values ($1, date_trunc('minute', now()), 1)
                       on conflict (profile_id, bucket) do update set hits = public.rate_limits.hits + 1
                       returning hits`, [uid]);
    if (r.rows[0].hits > LIMITE_POR_MINUTO) throw httpError(429, "Demasiadas solicitudes; espera un momento", "limite");
}

async function perfilDe(q, uid) {
    return (await q("select id::text as id, nickname, created_at from public.profiles where id = $1",
        [uid])).rows[0] || null;
}

async function exigirPerfil(q, uid) {
    const p = await perfilDe(q, uid);
    if (!p) throw httpError(403, "Primero elige tu nickname", "sin_perfil");
    return p;
}

function porcentaje(s) {
    return s && s.combates ? Math.round((s.victorias / s.combates) * 1000) / 10 : 0;
}

// ---------------------------------------------------------------- perfiles

async function nicknameDisponible(db, nickname) {
    const n = validarNickname(nickname);
    const r = await db.query("select 1 from public.profiles where lower(nickname) = lower($1)", [n]);
    return { nickname: n, disponible: r.rows.length === 0 };
}

async function guardarPerfil(db, usuario, nickname) {
    const n = validarNickname(nickname);
    return db.tx(async ({ query }) => {
        const usado = await query("select id::text as id from public.profiles where lower(nickname) = lower($1)", [n]);
        if (usado.rows.length && usado.rows[0].id !== usuario.id) {
            throw httpError(409, "Ese nickname ya está en uso", "nickname_ocupado");
        }
        await query(`insert into public.profiles (id, nickname) values ($1, $2)
                     on conflict (id) do update set nickname = excluded.nickname`, [usuario.id, n]);
        return perfilDe(query, usuario.id);
    });
}

async function miPerfil(db, usuario) {
    const perfil = await perfilDe((t, p) => db.query(t, p), usuario.id);
    if (!perfil) return { perfil: null };
    await ranking.sincronizar(db);
    const s = motor.jugador(usuario.id);
    return {
        perfil: { id: perfil.id, nickname: perfil.nickname, anonimo: usuario.anonimo, creado: perfil.created_at },
        estadisticas: s ? { puntos: s.puntos, partidas: s.combates, victorias: s.victorias, derrotas: s.derrotas,
            empates: s.empates, porcentajeVictorias: porcentaje(s) } : null,
        posicion: s ? s.posicion : null,
    };
}

// ---------------------------------------------------------------- partidas

async function cargarPartida(q, uid, id, bloquear = false) {
    if (!/^\d{1,18}$/.test(String(id))) throw httpError(404, "Partida no encontrada", "no_encontrada");
    const m = (await q(`select id::text as id, owner_id::text as owner, status, winner_slot, is_draw, turns
                        from public.matches where id = $1 ${bloquear ? "for update" : ""}`, [id])).rows[0];
    // Una partida ajena responde igual que una inexistente.
    if (!m || m.owner !== uid) throw httpError(404, "Partida no encontrada", "no_encontrada");
    const participantes = (await q(`select slot, character_id, profile_id::text as profile_id
                                    from public.match_participants where match_id = $1 order by slot`, [id])).rows;
    const acciones = (await q(`select action, request_key::text as request_key from public.match_actions
                               where match_id = $1 order by turn`, [id])).rows;
    return { ...m, participantes, acciones };
}

// Daño que haría la acción del jugador activo, calculado por el motor sobre una copia.
function danoPrevisto(a, b, acciones, accion) {
    const t = motor.simular(a, b, [...acciones, accion]).turnos.at(-1);
    return t && t.estado === "ejecutado" && !t.especialSinKi ? t.hpObjetivoAntes - t.hpObjetivoDespues : null;
}

function vistaPartida(p, nickname) {
    const [a, b] = p.participantes;
    const lista = p.acciones.map((x) => x.action);
    const sim = motor.simular(a.character_id, b.character_id, lista);
    const cat = catalogo();
    const activo = (slot) => !sim.terminado && sim.siguienteActor === slot;
    return {
        id: p.id,
        estado: p.status,
        turnoEsperado: p.acciones.length + 1,
        siguienteActor: sim.terminado ? null : sim.siguienteActor,
        terminada: sim.terminado,
        ganador: sim.ganador,
        ultimoTurno: sim.turnos.at(-1) || null,
        luchadores: sim.luchadores.map((l) => ({
            slot: l.slot,
            personaje: l.id,
            nombre: cat[l.id].nombre,
            jugador: l.slot === 1 ? nickname : "Invitado local",
            hp: l.hp, hpMax: l.hpMax, ki: l.ki, kiMax: l.kiMax,
            defiende: l.defiende && sim.siguienteActor !== l.slot,
            ataqueNormal: cat[l.id].ataqueNormal,
            ataqueEspecial: cat[l.id].ataqueEspecial,
            costoEspecial: cat[l.id].costoEspecial,
            danoNormal: activo(l.slot) ? danoPrevisto(a.character_id, b.character_id, lista, "normal") : null,
            danoEspecial: activo(l.slot) ? danoPrevisto(a.character_id, b.character_id, lista, "especial") : null,
        })),
    };
}

async function crearPartida(db, usuario, { p1, p2, requestKey }) {
    const cat = catalogo();
    if (!cat[p1] || !cat[p2] || p1 === p2) throw httpError(400, "Elige dos personajes distintos", "personajes_invalidos");
    const clave = validarUuid(requestKey, "requestKey");
    return db.tx(async ({ query }) => {
        const perfil = await exigirPerfil(query, usuario.id);
        await limitar(query, usuario.id);
        const previa = (await query("select id::text as id from public.matches where owner_id = $1 and request_key = $2",
            [usuario.id, clave])).rows[0];
        let id = previa?.id;
        if (!id) {
            await query("update public.matches set status = 'abandoned' where owner_id = $1 and status = 'active'",
                [usuario.id]);
            id = (await query("insert into public.matches (owner_id, request_key) values ($1, $2) returning id::text as id",
                [usuario.id, clave])).rows[0].id;
            await query(`insert into public.match_participants (match_id, slot, profile_id, character_id)
                         values ($1, 1, $2, $3), ($1, 2, null, $4)`, [id, usuario.id, p1, p2]);
        }
        return vistaPartida(await cargarPartida(query, usuario.id, id), perfil.nickname);
    });
}

async function partidaActiva(db, usuario) {
    const perfil = await exigirPerfil((t, p) => db.query(t, p), usuario.id);
    const r = await db.query(`select id::text as id from public.matches where owner_id = $1 and status = 'active'
                              order by created_at desc limit 1`, [usuario.id]);
    if (!r.rows.length) return { partida: null };
    return { partida: vistaPartida(await cargarPartida((t, p) => db.query(t, p), usuario.id, r.rows[0].id), perfil.nickname) };
}

async function verPartida(db, usuario, id) {
    const perfil = await exigirPerfil((t, p) => db.query(t, p), usuario.id);
    return vistaPartida(await cargarPartida((t, p) => db.query(t, p), usuario.id, id), perfil.nickname);
}

async function jugarAccion(db, usuario, id, { accion, turnoEsperado, requestKey }) {
    if (!ACCIONES.has(accion)) throw httpError(400, "Acción no válida", "accion_invalida");
    const clave = validarUuid(requestKey, "requestKey");
    await ranking.sincronizar(db);
    const antesJugador = motor.jugador(usuario.id);
    const resultado = await db.tx(async ({ query }) => {
        const perfil = await exigirPerfil(query, usuario.id);
        await limitar(query, usuario.id);
        const p = await cargarPartida(query, usuario.id, id, true);
        // Reintento de la misma solicitud: se devuelve el estado sin aplicar nada.
        if (p.acciones.some((a) => a.request_key === clave)) {
            return { vista: vistaPartida(p, perfil.nickname), repetida: true };
        }
        if (p.status !== "active") throw httpError(409, "La partida ya terminó", "partida_cerrada");
        if (Number(turnoEsperado) !== p.acciones.length + 1) {
            throw httpError(409, "El turno cambió; recarga la partida", "turno_desfasado",
                { turnoEsperado: p.acciones.length + 1 });
        }
        const [a, b] = p.participantes;
        const sim = motor.simular(a.character_id, b.character_id, [...p.acciones.map((x) => x.action), accion]);
        const turno = sim.turnos.at(-1);
        if (turno.estado === "ki_maximo") {
            return { vista: vistaPartida(p, perfil.nickname), aviso: "ki_maximo" };
        }
        if (turno.estado !== "ejecutado") throw httpError(409, "El motor rechazó la acción", turno.estado);
        await query("insert into public.match_actions (match_id, turn, action, request_key) values ($1, $2, $3, $4)",
            [id, p.acciones.length + 1, accion, clave]);
        if (sim.terminado) {
            await query(`update public.matches set status = 'finished', finished_at = now(),
                           finished_seq = nextval('public.matches_finished_seq'),
                           winner_slot = $2, is_draw = $3, turns = $4 where id = $1`,
            [id, sim.ganador === "empate" ? null : sim.ganador, sim.ganador === "empate", sim.turnosEjecutados]);
        } else {
            await query("update public.matches set turns = $2 where id = $1", [id, sim.turnosEjecutados]);
        }
        return { vista: vistaPartida(await cargarPartida(query, usuario.id, id), perfil.nickname) };
    });
    if (resultado.vista.terminada) {
        await ranking.sincronizar(db);
        const s = motor.jugador(usuario.id);
        resultado.resultado = {
            // En un reintento el resultado ya estaba registrado: no se informa una suma nueva.
            puntosObtenidos: resultado.repetida ? null : (s?.puntos ?? 0) - (antesJugador?.puntos ?? 0),
            puntosTotales: s?.puntos ?? 0,
            posicion: s?.posicion ?? null,
        };
    }
    return resultado;
}

async function abandonar(db, usuario, id) {
    return db.tx(async ({ query }) => {
        const p = await cargarPartida(query, usuario.id, id, true);
        if (p.status === "active") await query("update public.matches set status = 'abandoned' where id = $1", [id]);
        return { id: p.id, estado: p.status === "active" ? "abandoned" : p.status };
    });
}

// ---------------------------------------------------------------- rankings

async function rankingJugadores(db, usuario, k) {
    const n = validarK(k);
    await ranking.sincronizar(db);
    const filas = motor.topJugadores(n);  // Top-K del AVL (motor C++), no ORDER BY
    const nombres = filas.length ? (await db.query(
        "select id::text as id, nickname from public.profiles where id = any($1::uuid[])",
        [filas.map((f) => f.id)])).rows : [];
    const porId = Object.fromEntries(nombres.map((r) => [r.id, r.nickname]));
    const propio = usuario ? motor.jugador(usuario.id) : null;
    return {
        k: n,
        filas: filas.filter((f) => porId[f.id]).map((f) => ({
            posicion: f.posicion, nickname: porId[f.id], puntos: f.puntos, partidas: f.combates,
            victorias: f.victorias, derrotas: f.derrotas, empates: f.empates, porcentajeVictorias: porcentaje(f),
            esTuyo: usuario ? f.id === usuario.id : false,
        })),
        tuPosicion: propio ? propio.posicion : null,
    };
}

async function rankingPersonajes(db, k) {
    const n = validarK(k, 4);
    await ranking.sincronizar(db);
    const cat = catalogo();
    return {
        k: n,
        filas: motor.topPersonajes(n).map((f) => ({
            posicion: f.posicion, personaje: f.id, nombre: cat[f.id].nombre,
            imagen: `/assets/personajes/${f.id}.png`, puntos: f.puntos, partidas: f.combates,
            victorias: f.victorias, derrotas: f.derrotas, empates: f.empates,
        })),
    };
}

async function historial(db, usuario, n) {
    const lim = validarK(n, 10);
    const r = await db.query(`select m.id::text as id, m.status, m.winner_slot, m.is_draw, m.turns, m.finished_at,
                                     p1.character_id as c1, p2.character_id as c2
                              from public.matches m
                              join public.match_participants p1 on p1.match_id = m.id and p1.slot = 1
                              join public.match_participants p2 on p2.match_id = m.id and p2.slot = 2
                              where m.owner_id = $1 and m.status = 'finished'
                              order by m.finished_at desc limit $2`, [usuario.id, lim]);
    const cat = catalogo();
    return {
        partidas: r.rows.map((m) => ({
            id: m.id, tuPersonaje: cat[m.c1].nombre, rival: cat[m.c2].nombre, turnos: m.turns, fecha: m.finished_at,
            resultado: m.is_draw ? "empate" : m.winner_slot === 1 ? "victoria" : "derrota",
        })),
    };
}

module.exports = {
    nicknameDisponible, guardarPerfil, miPerfil, crearPartida, partidaActiva, verPartida, jugarAccion, abandonar,
    rankingJugadores, rankingPersonajes, historial, catalogo,
};
