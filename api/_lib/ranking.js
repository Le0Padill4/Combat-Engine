// Sincroniza el motor C++ (en memoria) con las partidas terminadas en Postgres.
// La base es la fuente de verdad; el AVL se reconstruye al arrancar, tras un
// fallo del motor o si el número de partidas registradas no coincide.
// motor.registrar es idempotente (clave = id de la partida), así que releer
// partidas ya registradas no suma dos veces.
"use strict";

const motor = require("../_motor/motor.js");

const VENTANA = 500;
const memoria = { listo: false, registrados: new Set(), ultimoSeq: 0, reconstrucciones: 0 };

const SQL_TERMINADAS = `
    select m.id::text as id, m.finished_seq::text as seq,
           p1.character_id as c1, p2.character_id as c2,
           p1.profile_id::text as j1, p2.profile_id::text as j2,
           coalesce((select string_agg(a.action, ',' order by a.turn) from public.match_actions a
                     where a.match_id = m.id), '') as acciones
    from public.matches m
    join public.match_participants p1 on p1.match_id = m.id and p1.slot = 1
    join public.match_participants p2 on p2.match_id = m.id and p2.slot = 2
    where m.status = 'finished' and m.finished_seq > $1
    order by m.finished_seq`;

function reiniciarMemoria() {
    motor.reiniciar(50);
    memoria.registrados = new Set();
    memoria.ultimoSeq = 0;
    memoria.listo = true;
    memoria.reconstrucciones += 1;
}

function registrarFila(f, tocados) {
    motor.registrar({ clave: f.id, p1: f.c1, p2: f.c2, acciones: f.acciones ? f.acciones.split(",") : [],
        jugadorA: f.j1, jugadorB: f.j2 });
    memoria.registrados.add(f.id);
    memoria.ultimoSeq = Math.max(memoria.ultimoSeq, Number(f.seq));
    tocados.personajes.add(f.c1).add(f.c2);
    if (f.j1) tocados.jugadores.add(f.j1);
    if (f.j2) tocados.jugadores.add(f.j2);
}

async function escribirProyecciones(q, tocados) {
    for (const id of tocados.personajes) {
        const s = motor.personaje(id);
        if (!s) continue;
        await q(`insert into public.character_stats (character_id, played, wins, losses, draws, points, updated_at)
                 values ($1, $2, $3, $4, $5, $6, now())
                 on conflict (character_id) do update set played = excluded.played, wins = excluded.wins,
                   losses = excluded.losses, draws = excluded.draws, points = excluded.points, updated_at = now()`,
        [id, s.combates, s.victorias, s.derrotas, s.empates, s.puntos]);
    }
    for (const id of tocados.jugadores) {
        const s = motor.jugador(id);
        if (!s) continue;
        await q(`insert into public.player_stats (profile_id, played, wins, losses, draws, points, updated_at)
                 values ($1, $2, $3, $4, $5, $6, now())
                 on conflict (profile_id) do update set played = excluded.played, wins = excluded.wins,
                   losses = excluded.losses, draws = excluded.draws, points = excluded.points, updated_at = now()`,
        [id, s.combates, s.victorias, s.derrotas, s.empates, s.puntos]);
    }
}

async function sincronizar(db) {
    if (!memoria.listo || !motor.estaVivo()) reiniciarMemoria();
    const tocados = { personajes: new Set(), jugadores: new Set() };
    const filas = (await db.query(SQL_TERMINADAS, [Math.max(0, memoria.ultimoSeq - VENTANA)])).rows;
    for (const f of filas) if (!memoria.registrados.has(f.id)) registrarFila(f, tocados);
    const total = (await db.query("select count(*)::int as n from public.matches where status = 'finished'")).rows[0].n;
    if (total !== memoria.registrados.size) {
        reiniciarMemoria();
        for (const f of (await db.query(SQL_TERMINADAS, [0])).rows) registrarFila(f, tocados);
    }
    if (tocados.personajes.size || tocados.jugadores.size) await escribirProyecciones((t, p) => db.query(t, p), tocados);
    return { registrados: memoria.registrados.size };
}

module.exports = {
    sincronizar,
    motor,
    // Solo para pruebas: simula un reinicio del backend (memoria perdida).
    _olvidar() { memoria.listo = false; memoria.registrados = new Set(); memoria.ultimoSeq = 0; },
    _memoria: memoria,
};
