// Acceso a Postgres. En producción: pg con DATABASE_URL (rol con privilegios,
// solo en variables de entorno del servidor). En pruebas: PGlite inyectado.
"use strict";

let adaptador = null;

function desdePool(pool) {
    return {
        query: (texto, params) => pool.query(texto, params),
        async tx(fn) {
            const cliente = await pool.connect();
            try {
                await cliente.query("begin");
                const r = await fn({ query: (t, p) => cliente.query(t, p) });
                await cliente.query("commit");
                return r;
            } catch (e) {
                await cliente.query("rollback").catch(() => {});
                throw e;
            } finally {
                cliente.release();
            }
        },
    };
}

function desdePglite(db) {
    return {
        query: (t, p) => db.query(t, p),
        tx: (fn) => db.transaction((tx) => fn({ query: (t, p) => tx.query(t, p) })),
    };
}

function db() {
    if (!adaptador) {
        if (!process.env.DATABASE_URL) throw new Error("Falta DATABASE_URL");
        const { Pool } = require("pg");
        adaptador = desdePool(new Pool({ connectionString: process.env.DATABASE_URL, max: 3 }));
    }
    return adaptador;
}

module.exports = { db, usarDb: (a) => { adaptador = a; }, desdePglite, desdePool };
