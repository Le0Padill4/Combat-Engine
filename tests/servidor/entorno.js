// Entorno de pruebas: Postgres real (PGlite) con un esquema `auth` mínimo que
// imita a Supabase (roles anon/authenticated y auth.uid()), y las migraciones.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { PGlite } = require("@electric-sql/pglite");
const { SignJWT } = require("jose");
const { usarDb, desdePglite } = require("../../api/_lib/db.js");

const SECRETO = "secreto-de-pruebas-que-no-es-real-0123456789";
process.env.SUPABASE_JWT_SECRET = SECRETO;

async function crearEntorno() {
    const pg = new PGlite();
    await pg.exec(`
        create role anon nologin; create role authenticated nologin;
        create schema auth;
        create table auth.users (id uuid primary key);
        create function auth.uid() returns uuid language sql stable as
          $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
        grant usage on schema auth to anon, authenticated;
        grant execute on function auth.uid() to anon, authenticated;
    `);
    const dir = path.join(__dirname, "../../supabase/migrations");
    for (const f of fs.readdirSync(dir).sort()) await pg.exec(fs.readFileSync(path.join(dir, f), "utf8"));
    // Supabase concede SELECT por defecto; RLS decide qué filas.
    await pg.exec(`grant usage on schema public to anon, authenticated;
                   grant select on all tables in schema public to anon, authenticated;`);
    usarDb(desdePglite(pg));
    return pg;
}

async function nuevoUsuario(pg, { anonimo = true } = {}) {
    const id = crypto.randomUUID();
    await pg.query("insert into auth.users (id) values ($1)", [id]);
    const token = await new SignJWT({ is_anonymous: anonimo, role: "authenticated" })
        .setProtectedHeader({ alg: "HS256" }).setSubject(id).setAudience("authenticated")
        .setIssuedAt().setExpirationTime("1h").sign(new TextEncoder().encode(SECRETO));
    return { id, token };
}

function peticion(metodo, ruta, { token, body, query = {} } = {}) {
    return { method: metodo, query: { ...query, path: ruta }, headers: token ? { authorization: `Bearer ${token}` } : {},
        body: body || {} };
}

async function llamar(handler, metodo, ruta, opciones) {
    let status = 0, payload;
    const res = { setHeader() {}, status(c) { status = c; return res; }, json(p) { payload = p; } };
    await handler(peticion(metodo, ruta, opciones), res);
    return { status, payload };
}

module.exports = { crearEntorno, nuevoUsuario, llamar, uuid: () => crypto.randomUUID() };
