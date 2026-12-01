// Servidor de desarrollo que imita el despliegue: archivos de public/, la API
// de cookie (api/game.js), la API v1 con Postgres en proceso (PGlite) y un
// Supabase Auth mínimo (registro anónimo y renovación) que firma JWT HS256.
// Uso: node tests/e2e/servidor-local.js [puerto]
"use strict";
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { SignJWT } = require("jose");
const { crearEntorno } = require("../servidor/entorno.js");

const raiz = path.join(__dirname, "../..");
const puerto = Number(process.argv[2] || 8767);
const juego = require(path.join(raiz, "api/game.js"));
const v1 = require(path.join(raiz, "api/v1.js"));
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const rutasJuego = ["estado", "combate/estado", "seleccion", "combate/accion", "combate/impacto", "combate/reiniciar", "seleccion/reiniciar"];

(async () => {
    const pg = await crearEntorno();
    process.env.SUPABASE_URL = `http://localhost:${puerto}/fake-supabase`;
    process.env.SUPABASE_ANON_KEY = "clave-publica-de-pruebas";
    const refrescos = new Map();
    async function emitir(id) {
        const token = await new SignJWT({ is_anonymous: true, role: "authenticated" }).setProtectedHeader({ alg: "HS256" })
            .setSubject(id).setAudience("authenticated").setIssuedAt().setExpirationTime("1h")
            .sign(new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET));
        const refresh = crypto.randomUUID();
        refrescos.set(refresh, id);
        return { access_token: token, refresh_token: refresh, expires_in: 3600, token_type: "bearer", user: { id } };
    }
    const leer = (req) => new Promise((ok) => { let b = ""; req.on("data", (c) => { b += c; }); req.on("end", () => ok(b)); });
    function responder(res) {
        const out = { status(c) { res.statusCode = c; return out; }, json(p) { res.setHeader("Content-Type", "application/json"); res.end(JSON.stringify(p)); },
            setHeader: (k, v) => res.setHeader(k, String(v).replace("; Secure", "")) };
        return out;
    }
    http.createServer(async (req, res) => {
        const u = new URL(req.url, "http://x");
        try {
            if (u.pathname.startsWith("/fake-supabase/auth/v1/")) {
                const cuerpo = JSON.parse((await leer(req)) || "{}");
                res.setHeader("Content-Type", "application/json");
                if (u.pathname.endsWith("/signup")) {
                    const id = crypto.randomUUID();
                    await pg.query("insert into auth.users (id) values ($1)", [id]);
                    return res.end(JSON.stringify(await emitir(id)));
                }
                if (u.pathname.endsWith("/token") && refrescos.has(cuerpo.refresh_token)) {
                    return res.end(JSON.stringify(await emitir(refrescos.get(cuerpo.refresh_token))));
                }
                res.statusCode = 400;
                return res.end(JSON.stringify({ msg: "no soportado en el simulador" }));
            }
            if (u.pathname.startsWith("/api/v1/")) {
                const texto = await leer(req);
                const query = Object.fromEntries(u.searchParams);
                query.path = u.pathname.slice("/api/v1/".length);
                return v1({ method: req.method, query, headers: req.headers, body: texto ? JSON.parse(texto) : {} }, responder(res));
            }
            const r = u.pathname.replace(/^\/api\//, "");
            if (u.pathname.startsWith("/api/") && rutasJuego.includes(r)) {
                const texto = await leer(req);
                return juego({ method: req.method, query: { route: r }, headers: req.headers,
                    body: Object.fromEntries(new URLSearchParams(texto)) }, responder(res));
            }
            const archivo = path.join(raiz, "public", u.pathname === "/" ? "index.html" : u.pathname);
            if (!archivo.startsWith(path.join(raiz, "public"))) { res.statusCode = 403; return res.end(); }
            fs.readFile(archivo, (e, d) => {
                if (e) { res.statusCode = 404; return res.end("no encontrado"); }
                res.setHeader("Content-Type", tipos[path.extname(archivo)] || "application/octet-stream");
                res.end(d);
            });
        } catch (e) {
            console.error(e);
            res.statusCode = 500;
            res.end("error");
        }
    }).listen(puerto, () => console.log(`listo en http://localhost:${puerto}`));
})();
