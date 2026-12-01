# Interfaz web con cuenta (C5)

## Pantallas

| Pantalla | Qué muestra |
|---|---|
| Bienvenida | Elegir nickname (3–20 caracteres, letras, números, `_` o `-`); disponibilidad validada por `GET /api/v1/nickname?n=...`. Enlace para recuperar la cuenta con correo. |
| Menú | Nickname, puntos, posición, victorias/derrotas/empates y accesos a Jugar, Ranking, Historial y Perfil. |
| Selección / Batalla | Las mismas pantallas de la entrega. En modo cuenta la partida vive en el servidor (`/api/v1/partidas`) y cada turno lo calcula el motor C++ compilado a WebAssembly. |
| Resultado | Ganador o empate, puntos obtenidos, total y posición actual. Botón "Menú principal". |
| Ranking | Pestañas Jugadores / Personajes, selector Top-K (5, 10, 25, 50, 100). Tu fila resaltada; si no entras en el Top-K se muestra "Tu posición". |
| Historial | Últimas partidas del jugador (rival, personajes, resultado, puntos). |
| Perfil | Cambiar nickname y vincular un correo para recuperar la cuenta (no se piden contraseñas). |

## Modos

- **Cuenta:** si la página recibe `SUPABASE_URL` y `SUPABASE_ANON_KEY` desde `/api/v1/config`, se crea una sesión anónima de Supabase y se guarda en `localStorage` (`combat.sesion.v1`).
- **Local:** sin configuración de Supabase aparece un aviso y el juego usa las rutas de la entrega (`/api/game/*`, estado en cookie). Este modo no se guarda en el ranking.

## Archivos

- `public/juego-api.js`: capa `GameApi` con dos implementaciones (local y cuenta). `app.js` y `battle.js` solo hablan con ella.
- `public/cuenta.js` y `public/cuenta.css`: sesión, pantallas nuevas y chip de perfil.
- `api/_lib/servicio.js`: la vista de partida incluye `danoNormal` y `danoEspecial` previstos por el motor para los textos de los botones.

## Prueba de extremo a extremo

```bash
node tests/e2e/servidor-local.js 8767 &        # sitio + API v1 con PGlite y auth simulada
python3 tests/e2e/flujo_cuenta.py /tmp/capturas  # requiere playwright para Python
```

Comprueba con dos navegadores independientes:
- la validación del nickname;
- una partida completa (+3 al ganador, +0 al perdedor);
- el mismo ranking en ambos navegadores;
- que recargar conserva el perfil;
- la vista móvil (390×844);
- que no aparecen errores de consola.

El servidor local no usa Supabase real: simula `/auth/v1/signup` y `/auth/v1/token` y firma los JWT con un secreto de prueba.
