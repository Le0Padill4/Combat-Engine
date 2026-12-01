-- Combat-Engine: jugadores, partidas y proyecciones de estadísticas (etapas C3-C4).
-- La fuente de verdad del ranking son las partidas terminadas: el servidor las
-- vuelve a registrar en el motor C++ (AVL) al arrancar. player_stats y
-- character_stats son proyecciones escritas por el servidor con los valores del
-- motor; el orden del ranking nunca sale de un ORDER BY sobre ellas.
--
-- Escritura: solo el servidor (conexión con privilegios, DATABASE_URL).
-- Lectura desde el cliente: RLS, cada usuario ve sus partidas; rankings públicos.

create table public.profiles (
    id uuid primary key references auth.users (id) on delete cascade,
    nickname text not null
        constraint nickname_formato check (nickname ~ '^[A-Za-z0-9_]{3,20}$'),
    created_at timestamptz not null default now()
);

-- Único sin distinguir mayúsculas: "Dragon" y "dragon" son el mismo nickname.
create unique index profiles_nickname_unico on public.profiles (lower(nickname));

create table public.characters (
    id text primary key constraint personaje_id check (id ~ '^personaje-[1-4]$'),
    name text not null,
    image text not null
);

insert into public.characters (id, name, image) values
    ('personaje-1', 'Sexitar', '/assets/personajes/personaje-1.png'),
    ('personaje-2', 'François', '/assets/personajes/personaje-2.png'),
    ('personaje-3', 'Leo2', '/assets/personajes/personaje-3.png'),
    ('personaje-4', 'Leo1', '/assets/personajes/personaje-4.png');

create sequence public.matches_finished_seq;

create table public.matches (
    id bigint generated always as identity primary key,
    owner_id uuid not null references public.profiles (id) on delete cascade,
    request_key uuid not null,
    mode text not null default 'local' constraint modo_local check (mode = 'local'),
    status text not null default 'active'
        constraint estado_valido check (status in ('active', 'finished', 'abandoned')),
    winner_slot smallint constraint ganador_slot check (winner_slot in (1, 2)),
    is_draw boolean not null default false,
    turns integer not null default 0 constraint turnos_no_negativos check (turns >= 0),
    created_at timestamptz not null default now(),
    finished_at timestamptz,
    finished_seq bigint unique,
    unique (owner_id, request_key),
    constraint terminada_coherente check (
        (status = 'finished') = (finished_at is not null and finished_seq is not null)),
    constraint resultado_coherente check (
        status <> 'finished' or (is_draw and winner_slot is null) or (not is_draw and winner_slot is not null))
);

create index matches_owner_idx on public.matches (owner_id, created_at desc);
create index matches_finished_idx on public.matches (finished_seq) where status = 'finished';

create table public.match_participants (
    match_id bigint not null references public.matches (id) on delete cascade,
    slot smallint not null constraint slot_valido check (slot in (1, 2)),
    profile_id uuid references public.profiles (id) on delete set null,  -- null = invitado local
    character_id text not null references public.characters (id),
    primary key (match_id, slot),
    unique (match_id, character_id)
);

create table public.match_actions (
    match_id bigint not null references public.matches (id) on delete cascade,
    turn integer not null constraint turno_positivo check (turn >= 1),
    action text not null constraint accion_valida check (action in ('normal', 'especial', 'defender', 'cargar_ki')),
    request_key uuid not null,
    created_at timestamptz not null default now(),
    primary key (match_id, turn),
    unique (match_id, request_key)
);

create table public.player_stats (
    profile_id uuid primary key references public.profiles (id) on delete cascade,
    played integer not null default 0,
    wins integer not null default 0,
    losses integer not null default 0,
    draws integer not null default 0,
    points bigint not null default 0,
    updated_at timestamptz not null default now(),
    constraint jugadas_coherentes check (played = wins + losses + draws)
);

create table public.character_stats (
    character_id text primary key references public.characters (id),
    played integer not null default 0,
    wins integer not null default 0,
    losses integer not null default 0,
    draws integer not null default 0,
    points bigint not null default 0,
    updated_at timestamptz not null default now(),
    constraint jugadas_coherentes check (played = wins + losses + draws)
);

create table public.rate_limits (
    profile_id uuid not null references public.profiles (id) on delete cascade,
    bucket timestamptz not null,
    hits integer not null default 0,
    primary key (profile_id, bucket)
);

-- RLS: lectura mínima desde el cliente; ninguna escritura desde el cliente.
alter table public.profiles enable row level security;
alter table public.characters enable row level security;
alter table public.matches enable row level security;
alter table public.match_participants enable row level security;
alter table public.match_actions enable row level security;
alter table public.player_stats enable row level security;
alter table public.character_stats enable row level security;
alter table public.rate_limits enable row level security;

create policy perfiles_publicos on public.profiles for select to anon, authenticated using (true);
create policy personajes_publicos on public.characters for select to anon, authenticated using (true);
create policy partidas_propias on public.matches for select to authenticated using (owner_id = auth.uid());
create policy participantes_propios on public.match_participants for select to authenticated
    using (exists (select 1 from public.matches m where m.id = match_id and m.owner_id = auth.uid()));
create policy acciones_propias on public.match_actions for select to authenticated
    using (exists (select 1 from public.matches m where m.id = match_id and m.owner_id = auth.uid()));
create policy stats_jugadores_publicas on public.player_stats for select to anon, authenticated using (true);
create policy stats_personajes_publicas on public.character_stats for select to anon, authenticated using (true);

revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;
revoke usage, select, update on all sequences in schema public from anon, authenticated;
