# API v1 de Combat-Engine (jugadores, partidas, rankings)

Base: `/api/v1`. Autenticación: `Authorization: Bearer <JWT de Supabase>` (sesión
anónima o vinculada). El nickname no es credencial: la identidad es el `sub` del token.

| Método | Ruta | Sesión | Respuesta |
| --- | --- | --- | --- |
| GET | `/config` | no | `supabaseUrl`, `supabaseAnonKey` (públicas) |
| GET | `/personajes` | no | Catálogo del motor (I1) |
| GET | `/ranking/jugadores?k=` | opcional | Top-K del AVL (motor C++); `tuPosicion` si hay sesión |
| GET | `/ranking/personajes?k=` | no | Top-K de personajes del motor |
| GET | `/perfil` | sí | Perfil, estadísticas y posición (o `perfil: null`) |
| POST | `/perfil` | sí | `{nickname}`: 3–20 `[A-Za-z0-9_]`, único sin distinguir mayúsculas |
| GET | `/nickname?n=` | sí | `{disponible}` |
| POST | `/partidas` | sí | `{p1, p2, requestKey}`: crea la partida local (P1 = tú, P2 = invitado) |
| GET | `/partidas/activa` | sí | Partida activa o `null` |
| GET | `/partidas/:id` | sí | Estado calculado por el motor (solo la dueña; si no, 404) |
| POST | `/partidas/:id/acciones` | sí | `{accion, turnoEsperado, requestKey}`; al terminar: `resultado` con puntos obtenidos, totales y posición |
| POST | `/partidas/:id/abandonar` | sí | Marca la partida como abandonada (no suma) |
| GET | `/historial?n=` | sí | Tus partidas terminadas |

Acciones: `normal`, `especial`, `defender`, `cargar_ki`.

## Reglas de integridad

- El servidor rejuega las acciones guardadas en el motor C++ y aplica la nueva;
  el cliente nunca envía daño, puntos ni ganador.
- `turnoEsperado` evita jugar dos veces el mismo turno (409 si cambió).
- `requestKey` (UUID) hace idempotente cada acción y la creación de partidas: un
  reintento devuelve el mismo estado y no suma puntos.
- Partida terminada → `status = finished` y `finished_seq` en la misma
  transacción. Después se sincroniza el motor (idempotente por id de partida) y
  se escriben las proyecciones `player_stats`/`character_stats` con sus valores.
- Reinicio del backend: el motor se reconstruye con las partidas terminadas.
  Si el número registrado no coincide con la base, se reconstruye completo.
- Partidas locales: P2 es "Invitado local" y no suma al ranking de jugadores;
  el ranking de personajes cuenta todas. No garantiza integridad competitiva.
- Límite: 90 solicitudes por minuto y usuario en creación de partidas y acciones.
- RLS: lectura pública de nicknames, personajes y estadísticas; cada usuario lee
  solo sus partidas; ninguna escritura desde el cliente.

## Puesta en marcha con Supabase

1. Crea un proyecto Supabase Free y activa **Anonymous sign-ins**
   (Authentication → Sign In / Providers). Opcional: vinculación manual de
   identidades para recuperar la cuenta con correo.
2. Ejecuta `supabase/migrations/*.sql` en orden (SQL Editor o `supabase db push`).
3. En Vercel define `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `DATABASE_URL` (pooler,
   modo transacción). Ver `.env.example`.

## Pruebas

`npm test` (con `MOTOR_CLI` para el diferencial): `tests/servidor/aceptacion.test.js`
usa Postgres real en proceso (PGlite) con un esquema `auth` que imita a Supabase.
