"""Flujo completo en el navegador contra tests/e2e/servidor-local.js.

Dos navegadores independientes (contextos sin datos compartidos):
1. Cada uno elige nickname y juega una partida hasta terminar.
2. Ambos ven el mismo ranking global (Top-K del motor).
3. Recargar conserva la sesión y el perfil.
Uso: node tests/e2e/servidor-local.js 8767 &  python3 tests/e2e/flujo_cuenta.py [carpeta_capturas]
"""
import asyncio
import sys
from playwright.async_api import async_playwright

URL = "http://localhost:8767/"
import random
NICK_A = f"Alfa_{random.randint(1000, 9999)}"
NICK_B = f"Beta_{random.randint(1000, 9999)}"
SALIDA = sys.argv[1] if len(sys.argv) > 1 else "/tmp"


async def accion(pg, nombre):
    boton = pg.locator(f'[data-action="{nombre}"]:visible').first
    await boton.wait_for(timeout=20000)
    for _ in range(100):
        if await boton.is_enabled():
            break
        if await pg.locator(".battle-result:visible").count():
            return
        await pg.wait_for_timeout(120)
    else:
        return
    await boton.click()
    if nombre in ("attack", "special"):
        await pg.locator(".attack-menu__move:visible").first.click()
    await pg.wait_for_timeout(1800)


async def jugador(navegador, nick, p1, p2, capturas, movil=False):
    ctx = await navegador.new_context(viewport={"width": 390, "height": 844} if movil else {"width": 1280, "height": 860})
    pg = await ctx.new_page()
    errores = []
    pg.on("pageerror", lambda e: errores.append(str(e)))
    await pg.goto(URL)
    await pg.locator("#welcome-screen").wait_for(state="visible")
    if capturas:
        await pg.screenshot(path=f"{SALIDA}/1-bienvenida.png")
    await pg.fill("#nickname-input", "a b")
    await pg.click("#welcome-submit")
    assert "letras" in await pg.inner_text("#welcome-status")
    await pg.fill("#nickname-input", nick)
    await pg.click("#welcome-submit")
    await pg.locator("#menu-screen").wait_for(state="visible")
    if capturas:
        await pg.screenshot(path=f"{SALIDA}/2-menu.png")
    await pg.click("#menu-play")
    await pg.locator(f"[data-character-id='{p1}']").click()
    await pg.click("#confirm-button")
    await pg.wait_for_timeout(300)
    await pg.locator(f"[data-character-id='{p2}']").click()
    await pg.click("#confirm-button")
    await pg.locator("#battle-screen").wait_for(state="visible")
    await pg.wait_for_timeout(1500)
    if capturas:
        await pg.screenshot(path=f"{SALIDA}/3-combate.png")
    for _ in range(60):
        if await pg.locator(".battle-result:visible").count():
            break
        await accion(pg, "attack")
    await pg.locator(".battle-result:visible").wait_for(timeout=20000)
    puntaje = await pg.inner_text(".battle-result__score")
    if capturas:
        await pg.screenshot(path=f"{SALIDA}/4-resultado.png")
    return ctx, pg, puntaje, errores


async def main():
    async with async_playwright() as p:
        nav = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        # François (personaje-2) contra Leo1 (personaje-4): P1 gana solo con ataques normales.
        ctx_a, a, puntaje_a, err_a = await jugador(nav, NICK_A, "personaje-2", "personaje-4", True)
        ctx_b, b, puntaje_b, err_b = await jugador(nav, NICK_B, "personaje-4", "personaje-2", False, movil=True)
        print("resultado A:", puntaje_a.replace("\n", " | "))
        print("resultado B:", puntaje_b.replace("\n", " | "))
        assert "+3 puntos" in puntaje_a and "+0 puntos" in puntaje_b

        tablas = []
        for pg, nombre in ((a, "5-ranking.png"), (b, "6-ranking-movil.png")):
            await pg.click('[data-result-action="menu"]')
            await pg.locator("#menu-screen").wait_for(state="visible")
            await pg.click("#menu-ranking")
            await pg.locator("#ranking-body tr").first.wait_for()
            filas = await pg.locator("#ranking-body tr").all_inner_texts()
            tablas.append([f.replace(" (tú)", "") for f in filas])
            await pg.screenshot(path=f"{SALIDA}/{nombre}", full_page=True)
        print("ranking A:", tablas[0])
        print("ranking B:", tablas[1])
        assert tablas[0] == tablas[1], "los dos navegadores deben ver el mismo ranking"
        fila_a = next(f.split("\t") for f in tablas[0] if f.split("\t")[1] == NICK_A)
        assert fila_a[2] == "3", fila_a

        await a.reload()
        await a.locator("#menu-screen").wait_for(state="visible")
        await a.wait_for_function(f"document.querySelector('#menu-nickname').textContent === '{NICK_A}'", timeout=15000)
        print("recarga conserva:", (await a.inner_text("#menu-stats")).replace("\n", " "))
        await a.click("#menu-characters")
        await a.locator("#ranking-body tr").first.wait_for()
        await a.screenshot(path=f"{SALIDA}/7-personajes.png", full_page=True)
        await a.click("[data-volver-menu]:visible")
        await a.click("#menu-history")
        await a.locator("#history-list li").first.wait_for()
        await a.screenshot(path=f"{SALIDA}/8-historial.png", full_page=True)
        print("errores de consola:", err_a + err_b)
        assert not (err_a + err_b)
        await nav.close()

asyncio.run(main())
