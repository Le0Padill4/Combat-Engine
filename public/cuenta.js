// Cuenta del jugador: sesión anónima de Supabase, nickname, menú, rankings,
// historial y perfil. Si el servidor no tiene Supabase configurado, el juego
// arranca en modo local (sin ranking), igual que antes.
"use strict";

(function () {
    const CLAVE_SESION = "combat.sesion.v1";
    const $ = (sel) => document.querySelector(sel);
    const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    // ------------------------------------------------------------ sesión

    const sesion = {
        config: null,
        datos: null,
        cargar() {
            try { this.datos = JSON.parse(localStorage.getItem(CLAVE_SESION)); } catch { this.datos = null; }
        },
        guardar(datos) {
            this.datos = { access_token: datos.access_token, refresh_token: datos.refresh_token,
                expires_at: datos.expires_at || Math.floor(Date.now() / 1000) + Number(datos.expires_in || 3600) };
            try { localStorage.setItem(CLAVE_SESION, JSON.stringify(this.datos)); } catch { /* sin almacenamiento */ }
        },
        olvidar() {
            this.datos = null;
            try { localStorage.removeItem(CLAVE_SESION); } catch { /* nada */ }
        },
        async auth(ruta, cuerpo, metodo = "POST", conToken = false) {
            const cabeceras = { apikey: this.config.supabaseAnonKey, "Content-Type": "application/json" };
            if (conToken) cabeceras.Authorization = `Bearer ${this.datos.access_token}`;
            const r = await fetch(`${this.config.supabaseUrl}/auth/v1/${ruta}`, { method: metodo, headers: cabeceras,
                body: cuerpo ? JSON.stringify(cuerpo) : undefined });
            const datos = await r.json().catch(() => ({}));
            if (!r.ok) throw new Error(datos.msg || datos.error_description || datos.message || "Error de autenticación");
            return datos;
        },
        async anonima() {
            this.guardar(await this.auth("signup", { data: {} }));
        },
        async token() {
            if (!this.datos) throw new Error("Sin sesión");
            if (this.datos.expires_at - Math.floor(Date.now() / 1000) < 60) {
                try {
                    this.guardar(await this.auth("token?grant_type=refresh_token", { refresh_token: this.datos.refresh_token }));
                } catch (e) {
                    this.olvidar();
                    throw e;
                }
            }
            return this.datos.access_token;
        },
        async pedir(url, opciones = {}) {
            const cabeceras = { ...(opciones.headers || {}) };
            if (this.datos) cabeceras.Authorization = `Bearer ${await this.token()}`;
            const r = await fetch(url, { cache: "no-store", ...opciones, headers: cabeceras });
            const datos = await r.json().catch(() => ({}));
            if (!r.ok) {
                const e = new Error(datos.error || datos.message || "No se pudo completar la solicitud");
                e.status = r.status;
                e.codigo = datos.codigo;
                throw e;
            }
            return datos;
        },
        // Enlace mágico de recuperación: Supabase redirige con los tokens en el fragmento.
        leerFragmento() {
            const f = new URLSearchParams(location.hash.slice(1));
            if (f.get("access_token") && f.get("refresh_token")) {
                this.guardar({ access_token: f.get("access_token"), refresh_token: f.get("refresh_token"),
                    expires_in: f.get("expires_in") || 3600 });
                history.replaceState(null, "", location.pathname);
            }
        },
    };

    // ------------------------------------------------------------ pantallas

    const pantallas = ["#welcome-screen", "#menu-screen", "#ranking-screen", "#history-screen", "#profile-screen",
        "#selection-screen", "#battle-screen"];
    function mostrar(id) {
        for (const p of pantallas) { const el = $(p); if (el) el.hidden = p !== id; }
        document.body.classList.toggle("is-battling", id === "#battle-screen");
        const foco = $(id)?.querySelector("[data-foco], input, button");
        foco?.focus({ preventScroll: true });
    }
    function cabecera(texto, chip) {
        $(".game-header__kicker").textContent = texto;
        $(".game-header__round").textContent = chip || "";
    }
    function estado(el, tipo, texto) {
        el.className = `cuenta-estado${tipo ? ` is-${tipo}` : ""}`;
        el.textContent = texto || "";
    }

    let perfil = null;

    // ------------------------------------------------------------ bienvenida

    async function entrar(evento) {
        evento.preventDefault();
        const input = $("#nickname-input");
        const aviso = $("#welcome-status");
        const boton = $("#welcome-submit");
        const nick = input.value.trim();
        if (!/^[A-Za-z0-9_]{3,20}$/.test(nick)) {
            estado(aviso, "error", "Usa de 3 a 20 letras, números o guion bajo (sin espacios ni tildes).");
            return;
        }
        boton.disabled = true;
        estado(aviso, "carga", "Creando tu perfil…");
        try {
            if (!sesion.datos) await sesion.anonima();
            await sesion.pedir("/api/v1/perfil", { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ nickname: nick }) });
            await irAlMenu();
        } catch (e) {
            estado(aviso, "error", e.codigo === "nickname_ocupado" ? "Ese nickname ya está en uso. Prueba otro." : e.message);
        } finally {
            boton.disabled = false;
        }
    }

    async function recuperar(evento) {
        evento.preventDefault();
        const correo = $("#recover-email").value.trim();
        const aviso = $("#recover-status");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) { estado(aviso, "error", "Escribe un correo válido."); return; }
        try {
            await sesion.auth("otp", { email: correo, create_user: false });
            estado(aviso, "ok", "Si ese correo está vinculado a una cuenta, te llegó un enlace para entrar.");
        } catch (e) {
            estado(aviso, "error", e.message);
        }
    }

    // ------------------------------------------------------------ menú y perfil

    function pintarPerfil(datos) {
        perfil = datos;
        const s = datos.estadisticas;
        $("#profile-chip").hidden = false;
        $("#profile-chip-name").textContent = datos.perfil.nickname;
        $("#menu-nickname").textContent = datos.perfil.nickname;
        $("#menu-stats").innerHTML = s
            ? `<div><dt>Posición</dt><dd>#${datos.posicion}</dd></div><div><dt>Puntos</dt><dd>${s.puntos}</dd></div>` +
              `<div><dt>V · D · E</dt><dd>${s.victorias} · ${s.derrotas} · ${s.empates}</dd></div>` +
              `<div><dt>Victorias</dt><dd>${s.porcentajeVictorias}%</dd></div>`
            : `<p class="cuenta-vacio">Todavía no tienes partidas terminadas. Gana para sumar 3 puntos.</p>`;
    }

    async function irAlMenu() {
        cabecera("Proyecto Final · Menú principal", "Clasificación global");
        mostrar("#menu-screen");
        const aviso = $("#menu-status");
        estado(aviso, "carga", "Cargando tu perfil…");
        try {
            const datos = await sesion.pedir("/api/v1/perfil");
            if (!datos.perfil) { mostrar("#welcome-screen"); estado(aviso, ""); return; }
            pintarPerfil(datos);
            estado(aviso, "");
        } catch (e) {
            if (e.status === 401) { sesion.olvidar(); mostrar("#welcome-screen"); return; }
            estado(aviso, "error", `No se pudo cargar el perfil: ${e.message}`);
        }
    }

    async function jugar() {
        window.GameApi.usarCuenta(sesion);
        cabecera("Proyecto Final · Partida con ranking", "Ronda de selección");
        mostrar("#selection-screen");
        await window.juego.characterSelection.sincronizar();
    }

    // ------------------------------------------------------------ rankings

    let tipoRanking = "jugadores";
    async function cargarRanking() {
        const k = $("#ranking-k").value;
        const cuerpo = $("#ranking-body");
        const aviso = $("#ranking-status");
        const cabeza = $("#ranking-head");
        document.querySelectorAll("[data-ranking]").forEach((b) =>
            b.setAttribute("aria-selected", String(b.dataset.ranking === tipoRanking)));
        estado(aviso, "carga", "Consultando el ranking…");
        cuerpo.innerHTML = "";
        try {
            const datos = await sesion.pedir(`/api/v1/ranking/${tipoRanking}?k=${encodeURIComponent(k)}`);
            if (tipoRanking === "jugadores") {
                cabeza.innerHTML = "<tr><th>#</th><th>Jugador</th><th>Pts</th><th>PJ</th><th>V</th><th>D</th><th>E</th><th>% V</th></tr>";
                cuerpo.innerHTML = datos.filas.map((f) => `<tr class="${f.esTuyo ? "is-tuyo" : ""}"><td>${f.posicion}</td>` +
                    `<td>${esc(f.nickname)}${f.esTuyo ? " <small>(tú)</small>" : ""}</td><td>${f.puntos}</td><td>${f.partidas}</td>` +
                    `<td>${f.victorias}</td><td>${f.derrotas}</td><td>${f.empates}</td><td>${f.porcentajeVictorias}%</td></tr>`).join("");
                $("#ranking-own").textContent = datos.tuPosicion ? `Tu posición: #${datos.tuPosicion}` : "Aún no estás en el ranking";
            } else {
                cabeza.innerHTML = "<tr><th>#</th><th>Personaje</th><th>Pts</th><th>PJ</th><th>V</th><th>D</th><th>E</th></tr>";
                cuerpo.innerHTML = datos.filas.map((f) => `<tr><td>${f.posicion}</td><td><span class="ranking-personaje">` +
                    `<img src="${esc(f.imagen)}" alt="">${esc(f.nombre)}</span></td><td>${f.puntos}</td><td>${f.partidas}</td>` +
                    `<td>${f.victorias}</td><td>${f.derrotas}</td><td>${f.empates}</td></tr>`).join("");
                $("#ranking-own").textContent = "";
            }
            estado(aviso, datos.filas.length ? "" : "vacio",
                datos.filas.length ? "" : "Todavía no hay partidas terminadas. ¡Sé el primero en el ranking!");
            $("#ranking-source").textContent = `Top-${datos.k} calculado por el AVL del motor C++.`;
        } catch (e) {
            estado(aviso, "error", `No se pudo cargar el ranking: ${e.message}`);
        }
    }

    async function verRanking(tipo) {
        tipoRanking = tipo || tipoRanking;
        cabecera("Proyecto Final · Ranking global", tipoRanking === "jugadores" ? "Jugadores" : "Personajes");
        mostrar("#ranking-screen");
        await cargarRanking();
    }

    // ------------------------------------------------------------ historial y perfil

    async function verHistorial() {
        cabecera("Proyecto Final · Historial", "Tus partidas");
        mostrar("#history-screen");
        const lista = $("#history-list");
        const aviso = $("#history-status");
        lista.innerHTML = "";
        estado(aviso, "carga", "Cargando tus partidas…");
        try {
            const { partidas } = await sesion.pedir("/api/v1/historial?n=20");
            lista.innerHTML = partidas.map((p) => `<li class="is-${p.resultado}"><strong>${p.resultado}</strong>` +
                `<span>${esc(p.tuPersonaje)} vs ${esc(p.rival)}</span><small>${p.turnos} turnos · ` +
                `${new Date(p.fecha).toLocaleString("es-EC", { dateStyle: "medium", timeStyle: "short" })}</small></li>`).join("");
            estado(aviso, partidas.length ? "" : "vacio", partidas.length ? "" : "Aún no terminaste ninguna partida.");
        } catch (e) {
            estado(aviso, "error", `No se pudo cargar el historial: ${e.message}`);
        }
    }

    async function verPerfil() {
        cabecera("Proyecto Final · Perfil", "Tu cuenta");
        mostrar("#profile-screen");
        if (perfil) $("#profile-nick").value = perfil.perfil.nickname;
        $("#profile-anon").textContent = perfil?.perfil.anonimo
            ? "Tu cuenta es anónima: vive en este navegador. Vincula un correo para recuperarla en otro dispositivo."
            : "Tu cuenta tiene un correo vinculado.";
    }

    async function cambiarNick(evento) {
        evento.preventDefault();
        const aviso = $("#profile-status");
        try {
            await sesion.pedir("/api/v1/perfil", { method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ nickname: $("#profile-nick").value.trim() }) });
            estado(aviso, "ok", "Nickname actualizado.");
            const datos = await sesion.pedir("/api/v1/perfil");
            pintarPerfil(datos);
        } catch (e) {
            estado(aviso, "error", e.codigo === "nickname_ocupado" ? "Ese nickname ya está en uso." : e.message);
        }
    }

    async function vincular(evento) {
        evento.preventDefault();
        const aviso = $("#profile-status");
        const correo = $("#profile-email").value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(correo)) { estado(aviso, "error", "Escribe un correo válido."); return; }
        try {
            await sesion.token();
            await sesion.auth("user", { email: correo }, "PUT", true);
            estado(aviso, "ok", "Te enviamos un correo de confirmación. Al confirmarlo, podrás recuperar tu cuenta.");
        } catch (e) {
            estado(aviso, "error", e.message);
        }
    }

    // ------------------------------------------------------------ arranque

    async function arrancar() {
        sesion.cargar();
        try {
            sesion.config = await fetch("/api/v1/config", { cache: "no-store" }).then((r) => (r.ok ? r.json() : {}));
        } catch {
            sesion.config = {};
        }
        if (!sesion.config.supabaseUrl || !sesion.config.supabaseAnonKey) {
            // Modo local: sin cuentas ni ranking global.
            window.GameApi.usarLocal();
            $("#local-banner").hidden = false;
            mostrar("#selection-screen");
            await window.juego.characterSelection.sincronizar();
            return;
        }
        sesion.leerFragmento();
        if (!sesion.datos) { mostrar("#welcome-screen"); return; }
        await irAlMenu();
    }

    function enlazar() {
        $("#welcome-form").addEventListener("submit", entrar);
        $("#recover-form").addEventListener("submit", recuperar);
        $("#menu-play").addEventListener("click", jugar);
        $("#menu-ranking").addEventListener("click", () => verRanking("jugadores"));
        $("#menu-characters").addEventListener("click", () => verRanking("personajes"));
        $("#menu-history").addEventListener("click", verHistorial);
        $("#menu-profile").addEventListener("click", verPerfil);
        $("#profile-chip").addEventListener("click", irAlMenu);
        document.querySelectorAll("[data-volver-menu]").forEach((b) => b.addEventListener("click", irAlMenu));
        document.querySelectorAll("[data-ranking]").forEach((b) => b.addEventListener("click", () => verRanking(b.dataset.ranking)));
        $("#ranking-k").addEventListener("change", cargarRanking);
        $("#ranking-refresh").addEventListener("click", cargarRanking);
        $("#profile-nick-form").addEventListener("submit", cambiarNick);
        $("#profile-email-form").addEventListener("submit", vincular);
        window.addEventListener("juego:menu", () => { window.juego.battleScreen.resetVisualState(); irAlMenu(); });
    }

    function iniciar() { enlazar(); arrancar(); }
    if (window.juego) iniciar(); else window.addEventListener("juego:listo", iniciar, { once: true });
})();
