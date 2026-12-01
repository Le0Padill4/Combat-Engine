// Verifica el JWT de Supabase Auth (usuario anónimo o vinculado). El nickname
// nunca es una credencial: la identidad es el `sub` (UUID) del token.
"use strict";

const { httpError } = require("./errores.js");

let jwks = null;

async function usuario(req) {
    const cabecera = String(req.headers?.authorization || "");
    const m = cabecera.match(/^Bearer ([A-Za-z0-9\-_.]+)$/);
    if (!m) throw httpError(401, "Inicia sesión para continuar", "sin_sesion");
    const jose = require("jose");
    let payload;
    try {
        if (process.env.SUPABASE_JWT_SECRET) {
            ({ payload } = await jose.jwtVerify(m[1], new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET),
                { audience: "authenticated" }));
        } else {
            if (!process.env.SUPABASE_URL) throw new Error("Falta SUPABASE_URL");
            jwks ||= jose.createRemoteJWKSet(new URL(`${process.env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`));
            ({ payload } = await jose.jwtVerify(m[1], jwks, { audience: "authenticated" }));
        }
    } catch {
        throw httpError(401, "La sesión no es válida o expiró", "sesion_invalida");
    }
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(payload.sub))) {
        throw httpError(401, "La sesión no es válida", "sesion_invalida");
    }
    return { id: payload.sub.toLowerCase(), anonimo: payload.is_anonymous === true };
}

module.exports = { usuario };
