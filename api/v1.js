// API v1 de Combat-Engine (jugadores, partidas y rankings). Una sola función de
// Vercel con enrutamiento interno, para no superar el límite de funciones.
"use strict";

const { db } = require("./_lib/db.js");
const { usuario } = require("./_lib/auth.js");
const { HttpError } = require("./_lib/errores.js");
const s = require("./_lib/servicio.js");

function cuerpo(req) {
    if (req.body && typeof req.body === "object") return req.body;
    try { return JSON.parse(typeof req.body === "string" ? req.body : "{}"); } catch { return {}; }
}

async function usuarioOpcional(req) {
    if (!req.headers?.authorization) return null;
    return usuario(req);
}

async function atender(req) {
    const ruta = String(req.query?.path || "").replace(/^\/+|\/+$/g, "");
    const partes = ruta.split("/");
    const m = req.method;
    const q = req.query || {};
    const base = db();

    if (m === "GET" && ruta === "config") {
        return { supabaseUrl: process.env.SUPABASE_URL || null, supabaseAnonKey: process.env.SUPABASE_ANON_KEY || null };
    }
    if (m === "GET" && ruta === "ranking/jugadores") return s.rankingJugadores(base, await usuarioOpcional(req), q.k);
    if (m === "GET" && ruta === "ranking/personajes") return s.rankingPersonajes(base, q.k);
    if (m === "GET" && ruta === "personajes") return { personajes: Object.values(s.catalogo()) };

    const u = await usuario(req);
    if (m === "GET" && ruta === "perfil") return s.miPerfil(base, u);
    if (m === "POST" && ruta === "perfil") return { perfil: await s.guardarPerfil(base, u, cuerpo(req).nickname) };
    if (m === "GET" && ruta === "nickname") return s.nicknameDisponible(base, q.n);
    if (m === "GET" && ruta === "historial") return s.historial(base, u, q.n);
    if (m === "POST" && ruta === "partidas") return s.crearPartida(base, u, cuerpo(req));
    if (m === "GET" && ruta === "partidas/activa") return s.partidaActiva(base, u);
    if (partes[0] === "partidas" && partes.length === 2 && m === "GET") return s.verPartida(base, u, partes[1]);
    if (partes[0] === "partidas" && partes.length === 3 && partes[2] === "acciones" && m === "POST") {
        return s.jugarAccion(base, u, partes[1], cuerpo(req));
    }
    if (partes[0] === "partidas" && partes.length === 3 && partes[2] === "abandonar" && m === "POST") {
        return s.abandonar(base, u, partes[1]);
    }
    throw new HttpError(404, "Ruta no encontrada", "ruta");
}

module.exports = async function handler(req, res) {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    try {
        res.status(200).json(await atender(req));
    } catch (e) {
        if (e instanceof HttpError) {
            res.status(e.status).json({ error: e.message, codigo: e.codigo, ...(e.extra || {}) });
        } else if (e && e.code === "23505") {
            res.status(409).json({ error: "Conflicto con otra solicitud; vuelve a intentar", codigo: "conflicto" });
        } else {
            console.error(e);
            res.status(500).json({ error: "Error interno", codigo: "interno" });
        }
    }
};
module.exports.atender = atender;
